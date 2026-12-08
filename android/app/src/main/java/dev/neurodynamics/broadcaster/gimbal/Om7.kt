package dev.neurodynamics.broadcaster.gimbal

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.SystemClock
import androidx.core.content.ContextCompat
import dev.neurodynamics.broadcaster.core.Logs
import kotlinx.serialization.Serializable
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

/** Um tipo de quadro recebido (set/id), agrupado. */
@Serializable
data class FrameGroup(val key: String, val count: Long, val sender: String, val lastPayload: String, val perSecond: Float)

/** Uma escrita marcada e o que voltou para ela. */
@Serializable
data class WriteRecord(
    val seq: Int,
    val key: String,
    val hex: String,
    val atMs: Long,
    val gattStatus: Int? = null,
    /** a resposta com a mesma sequência e o mesmo comando (tipo 0x80), se veio */
    val response: String? = null,
    val responseMs: Long? = null,
    val label: String,
)

@Serializable
data class Om7State(
    /** desligado, buscando, conectando, conectado, pronto, erro */
    val state: String = "desligado",
    val name: String? = null,
    val found: List<String> = emptyList(),
    val services: List<String> = emptyList(),
    val notifying: Boolean = false,
    val received: Long = 0,
    val badCrc: Long = 0,
    val battery: Int? = null,
    val charging: Boolean = false,
    val groups: List<FrameGroup> = emptyList(),
    val writes: List<WriteRecord> = emptyList(),
    val error: String? = null,
    val moving: Boolean = false,
)

/**
 * O DJI Osmo Mobile 7 por BLE, em modo laboratório (fase 3 do plano):
 * acha o gimbal ("OM7-…") quando ele está procurando o celular, conecta,
 * liga as notificações de FFF4, decodifica e agrupa os quadros DUML, mede a
 * bateria (05/06), manda escritas marcadas por FFF5 e procura a resposta
 * com a mesma sequência. O teste de movimento é curto, lento e sempre
 * termina com velocidade zero. Nada aqui mexe em firmware.
 */
@SuppressLint("MissingPermission")
class Om7(private val context: Context) {
    private val bt = context.getSystemService(BluetoothManager::class.java)
    private val thread = HandlerThread("om7").apply { start() }
    private val handler = Handler(thread.looper)
    private var gatt: BluetoothGatt? = null
    private var fff5: BluetoothGattCharacteristic? = null
    private var mtu = 23
    private val parser = Duml.Parser()
    private var seq = (1000..9000).random()
    private val groups = ConcurrentHashMap<String, Group>()
    private val writes = ArrayDeque<WriteRecord>()
    private val found = linkedMapOf<String, BluetoothDevice>()
    private var startMs = 0L

    private class Group(var count: Long, var sender: Int, var last: ByteArray)

    @Volatile var state = Om7State()
        private set
    var onChange: (() -> Unit)? = null
    var onLog: ((String) -> Unit)? = null
    /** o gimbal de sempre (pelo nome anunciado): conecta nele quando aparecer e tenta voltar se a conexão cair */
    @Volatile var preferred: String? = null
    /** avisa o nome do gimbal que ficou pronto (para lembrar dele) */
    var onReady: ((String) -> Unit)? = null
    private var retries = 0

    fun hasPermission(): Boolean =
        if (Build.VERSION.SDK_INT >= 31) listOf(Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT).all { ContextCompat.checkSelfPermission(context, it) == PackageManager.PERMISSION_GRANTED }
        else ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED

    private fun update(f: (Om7State) -> Om7State) { state = f(state); onChange?.invoke() }
    private fun log(s: String) { Logs.i("OM7: $s"); onLog?.invoke(s) }

    /* ---------------- busca e conexão ---------------- */

    private val scanCb = object : ScanCallback() {
        override fun onScanResult(type: Int, r: ScanResult) {
            val name = r.scanRecord?.deviceName ?: r.device.name ?: return
            if (!name.startsWith("OM")) return
            handler.post {
                if (found.put(name, r.device) == null) {
                    log("Achou $name (${r.rssi} dBm)")
                    update { it.copy(found = found.keys.toList()) }
                    // conecta sozinho no gimbal de sempre, ou no primeiro OM7 que aparecer
                    val p = preferred
                    if (state.state == "buscando" && (name == p || (p == null && name.startsWith("OM7")))) connect(name)
                }
            }
        }
        override fun onScanFailed(code: Int) { update { it.copy(state = "erro", error = "A busca BLE falhou ($code)") } }
    }

    /** Procura o gimbal. Deixe-o ligado e procurando o celular (luz piscando). */
    fun scan(): Boolean = handler.post {
        if (!hasPermission()) { update { it.copy(state = "sem_permissao", error = "Falta a permissão de Bluetooth: permita na tela do celular") }; return@post }
        val adapter = bt?.adapter
        if (adapter == null || !adapter.isEnabled) { update { it.copy(state = "erro", error = "Ligue o Bluetooth do celular") }; return@post }
        closeGatt()
        found.clear()
        update { Om7State(state = "buscando") }
        val settings = ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build()
        adapter.bluetoothLeScanner?.startScan(null, settings, scanCb)
        handler.postDelayed({ stopScan(); if (state.state == "buscando") update { it.copy(state = "desligado", error = "Nenhum OM7 apareceu em 20 s") } }, 20_000)
    }

    private fun stopScan() { try { bt?.adapter?.bluetoothLeScanner?.stopScan(scanCb) } catch (_: Exception) {} }

    fun connect(name: String) = handler.post {
        val d = found[name] ?: return@post
        stopScan()
        closeGatt()
        update { it.copy(state = "conectando", name = name, error = null) }
        log("Conectando a $name")
        gatt = d.connectGatt(context, false, gattCb, BluetoothDevice.TRANSPORT_LE, BluetoothDevice.PHY_LE_1M_MASK, handler)
    }

    fun disconnect() = handler.post { retries = 99; stopMotion(); closeGatt(); update { Om7State(found = found.keys.toList()) }; handler.postDelayed({ retries = 0 }, 1000) }

    private fun closeGatt() {
        try { gatt?.disconnect() } catch (_: Exception) {}
        try { gatt?.close() } catch (_: Exception) {}
        gatt = null; fff5 = null; mtu = 23
        groups.clear(); writes.clear()
    }

    private val gattCb = object : BluetoothGattCallback() {
        override fun onConnectionStateChange(g: BluetoothGatt, status: Int, newState: Int) {
            if (newState == BluetoothProfile.STATE_CONNECTED) {
                log("Conectado (status $status); pedindo MTU")
                update { it.copy(state = "conectado") }
                if (!g.requestMtu(247)) g.discoverServices()
            } else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                log("Desconectado (status $status)")
                update { it.copy(state = "desligado", notifying = false, moving = false, error = if (status != 0) "Conexão caiu ($status)" else null) }
                try { g.close() } catch (_: Exception) {}
                if (gatt == g) { gatt = null; fff5 = null }
                // caiu sem ninguém pedir: procura de novo, algumas vezes
                if (status != 0 && preferred != null && retries < 5) { retries++; handler.postDelayed({ if (state.state == "desligado") scan() }, 3000L * retries) }
            }
        }

        override fun onMtuChanged(g: BluetoothGatt, m: Int, status: Int) {
            mtu = if (status == BluetoothGatt.GATT_SUCCESS) m else 23
            log("MTU $mtu")
            g.discoverServices()
        }

        override fun onServicesDiscovered(g: BluetoothGatt, status: Int) {
            val list = g.services.map { s -> s.uuid.short() + ": " + s.characteristics.joinToString(", ") { c -> c.uuid.short() + props(c.properties) } }
            log("Serviços (status $status): ${g.services.size}")
            update { it.copy(services = list) }
            val svc = g.getService(FFF0)
            val notify = svc?.getCharacteristic(FFF4)
            fff5 = svc?.getCharacteristic(FFF5)
            if (notify == null || fff5 == null) { update { it.copy(state = "erro", error = "Perfil FFF0/FFF4/FFF5 não encontrado") }; return }
            g.setCharacteristicNotification(notify, true)
            val cccd = notify.getDescriptor(CCCD)
            if (cccd != null) writeDescriptor(g, cccd, BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE)
        }

        override fun onDescriptorWrite(g: BluetoothGatt, d: BluetoothGattDescriptor, status: Int) {
            if (d.characteristic.uuid == FFF4) {
                log("Notificações de FFF4: status $status")
                startMs = SystemClock.elapsedRealtime()
                update { it.copy(state = if (status == 0) "pronto" else "erro", notifying = status == 0, error = if (status != 0) "CCCD recusado ($status)" else null) }
                if (status == 0) { retries = 0; state.name?.let { n -> onReady?.invoke(n) } }
                // a bateria pelo serviço padrão, enquanto o DUML não diz
                g.getService(BATTERY)?.getCharacteristic(BATTERY_LEVEL)?.let { g.readCharacteristic(it) }
            }
        }

        @Deprecated("API < 33")
        override fun onCharacteristicRead(g: BluetoothGatt, c: BluetoothGattCharacteristic, status: Int) {
            @Suppress("DEPRECATION") val v = c.value
            if (c.uuid == BATTERY_LEVEL && status == 0 && v != null && v.isNotEmpty()) update { it.copy(battery = v[0].toInt() and 0xff) }
        }

        override fun onCharacteristicRead(g: BluetoothGatt, c: BluetoothGattCharacteristic, value: ByteArray, status: Int) {
            if (c.uuid == BATTERY_LEVEL && status == 0 && value.isNotEmpty()) update { it.copy(battery = value[0].toInt() and 0xff) }
        }

        @Deprecated("API < 33")
        override fun onCharacteristicChanged(g: BluetoothGatt, c: BluetoothGattCharacteristic) {
            @Suppress("DEPRECATION") c.value?.let { onNotify(c.uuid, it) }
        }

        override fun onCharacteristicChanged(g: BluetoothGatt, c: BluetoothGattCharacteristic, value: ByteArray) = onNotify(c.uuid, value)

        override fun onCharacteristicWrite(g: BluetoothGatt, c: BluetoothGattCharacteristic, status: Int) {
            // marca o status GATT na última escrita sem status
            val i = writes.indexOfLast { it.gattStatus == null }
            if (i >= 0) writes[i] = writes[i].copy(gattStatus = status)
            pending = false
            drain()
            publish()
        }
    }

    private fun writeDescriptor(g: BluetoothGatt, d: BluetoothGattDescriptor, v: ByteArray) {
        if (Build.VERSION.SDK_INT >= 33) g.writeDescriptor(d, v)
        else { @Suppress("DEPRECATION") run { d.value = v; g.writeDescriptor(d) } }
    }

    /* ---------------- recepção ---------------- */

    private var lastPublish = 0L

    private fun onNotify(uuid: UUID, data: ByteArray) {
        if (uuid != FFF4) return
        val now = SystemClock.elapsedRealtime()
        for (p in parser.feed(data)) {
            val g = groups.getOrPut(p.key) { Group(0, p.sender, p.payload) }
            g.count++; g.sender = p.sender; g.last = p.payload
            // bateria no DUML (om-research: set 0x05, id 0x06)
            if (p.set == 0x05 && p.id == 0x06 && p.payload.isNotEmpty()) {
                state = state.copy(battery = p.payload[0].toInt() and 0xff, charging = p.payload.last().toInt() == 1)
            }
            if (p.isResponse) correlate(p, now)
        }
        state = state.copy(received = state.received + 1, badCrc = parser.badCrc)
        // a tela não precisa de mais que 4 atualizações por segundo
        if (now - lastPublish > 250) publish()
    }

    private fun correlate(p: Duml.Packet, now: Long) {
        val i = writes.indexOfFirst { it.seq == p.seq && it.key == p.key && it.response == null }
        if (i < 0) return
        writes[i] = writes[i].copy(response = Duml.hex(p.payload).ifBlank { "(vazia)" }, responseMs = now - writes[i].atMs)
        log("Resposta a seq ${p.seq} (${p.key}) em ${now - writes[i].atMs} ms: ${Duml.hex(p.payload)}")
    }

    private fun publish() {
        lastPublish = SystemClock.elapsedRealtime()
        val secs = maxOf(1f, (lastPublish - startMs) / 1000f)
        val gl = groups.entries.sortedByDescending { it.value.count }.take(40).map { (k, g) ->
            FrameGroup(k, g.count, "%02x".format(g.sender), Duml.hex(g.last).take(96), g.count / secs)
        }
        update { it.copy(groups = gl, writes = writes.toList().takeLast(20)) }
    }

    /** O relatório para colar no docs/om7.md: os grupos e as escritas. */
    fun report(): String = buildString {
        val s = state
        appendLine("OM7 ${s.name ?: "?"}: ${s.received} notificações, ${s.badCrc} com CRC errado, bateria ${s.battery ?: "?"}%")
        appendLine("Grupos (set/id, remetente, quantidade, por segundo, últimos dados):")
        s.groups.forEach { appendLine("  ${it.key}  de ${it.sender}  ${it.count}  ${"%.1f".format(it.perSecond)}/s  ${it.lastPayload}") }
        appendLine("Escritas:")
        s.writes.forEach { appendLine("  [${it.label}] seq=${it.seq} ${it.key} gatt=${it.gattStatus} resposta=${it.response ?: "—"} ${it.responseMs?.let { "($it ms)" } ?: ""}") }
    }

    /* ---------------- escrita ---------------- */

    private val queue = ArrayDeque<ByteArray>()
    private var pending = false

    private fun send(frame: ByteArray, label: String, p: Duml.Packet?) {
        val c = fff5 ?: run { update { it.copy(error = "Sem FFF5: conecte primeiro") }; return }
        if (gatt == null) return
        val key = p?.key ?: "%02x/%02x".format(frame[9].toInt() and 0xff, frame[10].toInt() and 0xff)
        val s = (frame[6].toInt() and 0xff) or ((frame[7].toInt() and 0xff) shl 8)
        writes.addLast(WriteRecord(s, key, Duml.hex(frame), SystemClock.elapsedRealtime(), label = label))
        while (writes.size > 50) writes.removeFirst()
        // em pedaços do tamanho da MTU
        val chunk = maxOf(20, mtu - 3)
        var i = 0
        while (i < frame.size) { queue.addLast(frame.copyOfRange(i, minOf(frame.size, i + chunk))); i += chunk }
        c.writeType = BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT
        drain()
        publish()
    }

    private fun drain() {
        if (pending) return
        val g = gatt ?: return
        val c = fff5 ?: return
        val next = queue.removeFirstOrNull() ?: return
        pending = true
        val ok = if (Build.VERSION.SDK_INT >= 33) g.writeCharacteristic(c, next, BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT) == BluetoothGatt.GATT_SUCCESS
        else { @Suppress("DEPRECATION") run { c.value = next; g.writeCharacteristic(c) } }
        if (!ok) { pending = false; log("Escrita recusada pelo Android"); handler.postDelayed({ drain() }, 30) }
    }

    private fun nextSeq(): Int { seq = (seq + 1) and 0xffff; return seq }

    /** A trama neutra (giro em velocidade zero), marcada; [ack] pede confirmação (tipo 0x40) para achar a resposta. */
    fun neutral(ack: Boolean = true) = handler.post {
        val f = Duml.rotate(nextSeq(), 0, 0, 0, 10, Duml.Mode.SPEED, if (ack) 0x40 else 0x00)
        send(f, if (ack) "neutra com confirmação" else "neutra", null)
    }

    /**
     * O teste de movimento pequeno: gira o yaw devagar ([speed], no máximo
     * 600) por [tenths] décimos de segundo (no máximo 10), espera, volta ao
     * contrário pelo mesmo tempo e termina mandando velocidade zero.
     */
    fun motionTest(speed: Int = 300, tenths: Int = 3) = handler.post {
        if (state.state != "pronto") { update { it.copy(error = "Conecte e ligue as notificações antes") }; return@post }
        val v = speed.coerceIn(-600, 600); val t = tenths.coerceIn(1, 10)
        update { it.copy(moving = true) }
        log("Teste de movimento: yaw $v por ${t / 10f} s, ida e volta")
        send(Duml.rotate(nextSeq(), v, 0, 0, t, Duml.Mode.SPEED, 0x40), "movimento ida", null)
        handler.postDelayed({ send(Duml.rotate(nextSeq(), 0, 0, 0, 1, Duml.Mode.SPEED, 0x40), "parar", null) }, t * 100L + 150)
        handler.postDelayed({ send(Duml.rotate(nextSeq(), -v, 0, 0, t, Duml.Mode.SPEED, 0x40), "movimento volta", null) }, t * 100L + 900)
        handler.postDelayed({ stopMotion() }, 2 * t * 100L + 1100)
    }

    /** Velocidade zero, já. */
    fun stopMotion() = handler.post {
        if (fff5 != null && gatt != null) send(Duml.rotate(nextSeq(), 0, 0, 0, 1, Duml.Mode.SPEED, 0x00), "parar", null)
        update { it.copy(moving = false) }
    }

    /** Um giro em velocidade (para o controle remoto mover o gimbal como um joystick). */
    fun speed(yaw: Int, pitch: Int, tenths: Int = 3) = handler.post {
        if (state.state != "pronto") return@post
        send(Duml.rotate(nextSeq(), yaw.coerceIn(-1500, 1500), pitch.coerceIn(-1500, 1500), 0, tenths.coerceIn(1, 10), Duml.Mode.SPEED), "joystick", null)
    }

    fun release() { handler.post { stopScan(); closeGatt() }; thread.quitSafely() }

    private fun UUID.short(): String {
        val s = toString()
        return if (s.endsWith("-0000-1000-8000-00805f9b34fb")) s.substring(4, 8).uppercase() else s.uppercase()
    }

    private fun props(p: Int) = buildString {
        append(" (")
        val l = mutableListOf<String>()
        if (p and BluetoothGattCharacteristic.PROPERTY_READ != 0) l += "leitura"
        if (p and BluetoothGattCharacteristic.PROPERTY_WRITE != 0) l += "escrita"
        if (p and BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE != 0) l += "escrita s/ resp."
        if (p and BluetoothGattCharacteristic.PROPERTY_NOTIFY != 0) l += "notificação"
        if (p and BluetoothGattCharacteristic.PROPERTY_INDICATE != 0) l += "indicação"
        append(l.joinToString("/")); append(")")
    }

    companion object {
        private fun uuid16(s: String) = UUID.fromString("0000$s-0000-1000-8000-00805f9b34fb")
        val FFF0: UUID = uuid16("fff0")
        val FFF4: UUID = uuid16("fff4")
        val FFF5: UUID = uuid16("fff5")
        val CCCD: UUID = uuid16("2902")
        val BATTERY: UUID = uuid16("180f")
        val BATTERY_LEVEL: UUID = uuid16("2a19")
    }
}
