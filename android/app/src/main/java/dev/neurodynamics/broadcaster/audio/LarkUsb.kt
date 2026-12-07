package dev.neurodynamics.broadcaster.audio

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.usb.UsbConstants
import android.hardware.usb.UsbDevice
import android.hardware.usb.UsbDeviceConnection
import android.hardware.usb.UsbEndpoint
import android.hardware.usb.UsbInterface
import android.hardware.usb.UsbManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import androidx.core.content.ContextCompat
import dev.neurodynamics.broadcaster.core.Logs

/**
 * O receptor do Lark A1 ligado no USB-C do celular: configura sozinho
 * (Estéreo, luzes de identificação e o perfil escolhido), lê o status a
 * cada 20 s (bateria, mudo, conectado) e avisa o que precisa de atenção.
 * As mesmas funções do Aurora, sem o computador.
 *
 * Quando o celular está no cabo do computador, o receptor fica no PC e
 * quem fala com ele é o app do desktop (WebHID, o código do Aurora).
 */
class LarkUsb(private val context: Context) {
    private val usb = context.getSystemService(Context.USB_SERVICE) as UsbManager
    private val thread = HandlerThread("lark").apply { start() }
    private val handler = Handler(thread.looper)
    private var device: UsbDevice? = null
    private var conn: UsbDeviceConnection? = null
    private var iface: UsbInterface? = null
    private var epOut: UsbEndpoint? = null
    private var epIn: UsbEndpoint? = null
    @Volatile private var reading = false
    private var reader: Thread? = null

    @Volatile var connected = false
        private set
    @Volatile var status: LarkStatus? = null
        private set
    @Volatile var profile = LarkProfile()
    @Volatile var needsPermission = false
        private set

    var onChange: (() -> Unit)? = null
    var onWarning: ((String) -> Unit)? = null

    private val lowWarned = mutableSetOf<Int>()
    private val muteWarned = mutableSetOf<Int>()

    private val receiver = object : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) {
            when (i.action) {
                UsbManager.ACTION_USB_DEVICE_ATTACHED -> handler.postDelayed({ scan() }, 600)
                UsbManager.ACTION_USB_DEVICE_DETACHED -> handler.post {
                    val d = deviceOf(i)
                    if (d == null || d.deviceId == device?.deviceId) close("desconectado")
                }
                ACTION_PERMISSION -> handler.post {
                    if (i.getBooleanExtra(UsbManager.EXTRA_PERMISSION_GRANTED, false)) scan() else Logs.w("Sem permissão para o receptor do Lark")
                }
            }
        }
    }

    private fun deviceOf(i: Intent): UsbDevice? =
        if (Build.VERSION.SDK_INT >= 33) i.getParcelableExtra(UsbManager.EXTRA_DEVICE, UsbDevice::class.java)
        else @Suppress("DEPRECATION") i.getParcelableExtra(UsbManager.EXTRA_DEVICE)

    private val poll = object : Runnable {
        override fun run() {
            if (connected) { send(Lark.status()); handler.postDelayed(this, 20_000) }
        }
    }

    fun start() {
        val f = IntentFilter().apply {
            addAction(UsbManager.ACTION_USB_DEVICE_ATTACHED)
            addAction(UsbManager.ACTION_USB_DEVICE_DETACHED)
            addAction(ACTION_PERMISSION)
        }
        ContextCompat.registerReceiver(context, receiver, f, ContextCompat.RECEIVER_NOT_EXPORTED)
        handler.post { scan() }
    }

    fun stop() {
        try { context.unregisterReceiver(receiver) } catch (_: Exception) {}
        handler.post { close(null) }
        thread.quitSafely()
    }

    /** Procura o receptor; pede permissão se precisar. */
    fun scan() = handler.post {
        if (connected) return@post
        val d = usb.deviceList.values.firstOrNull { it.vendorId == Lark.VENDOR_ID } ?: run { needsPermission = false; return@post }
        if (!usb.hasPermission(d)) {
            needsPermission = true
            onChange?.invoke()
            val pi = PendingIntent.getBroadcast(context, 0, Intent(ACTION_PERMISSION).setPackage(context.packageName), PendingIntent.FLAG_MUTABLE)
            usb.requestPermission(d, pi)
            return@post
        }
        needsPermission = false
        open(d)
    }

    private fun open(d: UsbDevice) {
        // A interface HID (classe 3); a de áudio fica com o sistema
        var hid: UsbInterface? = null
        for (k in 0 until d.interfaceCount) { val i = d.getInterface(k); if (i.interfaceClass == UsbConstants.USB_CLASS_HID) { hid = i; break } }
        if (hid == null) { Logs.w("Receptor do Lark sem interface de controle"); return }
        val c = usb.openDevice(d) ?: run { Logs.w("Não abriu o receptor do Lark"); return }
        if (!c.claimInterface(hid, true)) { c.close(); Logs.w("Não assumiu o controle do receptor"); return }
        var o: UsbEndpoint? = null; var inp: UsbEndpoint? = null
        for (k in 0 until hid.endpointCount) {
            val e = hid.getEndpoint(k)
            if (e.type != UsbConstants.USB_ENDPOINT_XFER_INT) continue
            if (e.direction == UsbConstants.USB_DIR_OUT) o = e else inp = e
        }
        device = d; conn = c; iface = hid; epOut = o; epIn = inp
        connected = true
        lowWarned.clear(); muteWarned.clear()
        Logs.i("Receptor do Lark conectado (${d.productName ?: "A1"}, PID ${"%04x".format(d.productId)})")
        startReader()
        applyAll()
        handler.removeCallbacks(poll)
        handler.postDelayed(poll, 1500)
        onChange?.invoke()
    }

    private fun close(reason: String?) {
        if (!connected && conn == null) return
        connected = false
        reading = false
        handler.removeCallbacks(poll)
        try { iface?.let { conn?.releaseInterface(it) } } catch (_: Exception) {}
        try { conn?.close() } catch (_: Exception) {}
        reader?.join(500); reader = null
        conn = null; iface = null; epOut = null; epIn = null; device = null
        status = null
        if (reason != null) Logs.i("Receptor do Lark $reason")
        onChange?.invoke()
    }

    private fun startReader() {
        val c = conn ?: return
        val e = epIn ?: return
        reading = true
        reader = Thread({
            val buf = ByteArray(maxOf(64, e.maxPacketSize))
            while (reading) {
                val n = try { c.bulkTransfer(e, buf, buf.size, 400) } catch (_: Exception) { -1 }
                if (n > 0) handler.post { onReport(buf.copyOf(n), n) }
            }
        }, "lark-in").apply { isDaemon = true; start() }
    }

    private fun send(packet: ByteArray): Boolean {
        val c = conn ?: return false
        val out = epOut
        val n = if (out != null) {
            c.bulkTransfer(out, packet, packet.size, 500)
        } else {
            // sem endpoint de saída: SET_REPORT (saída e, se recusar, recurso)
            val i = iface?.id ?: 0
            val r = c.controlTransfer(0x21, 0x09, (0x02 shl 8) or Lark.REPORT_ID, i, packet, packet.size, 500)
            if (r >= 0) r else c.controlTransfer(0x21, 0x09, (0x03 shl 8) or Lark.REPORT_ID, i, packet, packet.size, 500)
        }
        if (n < 0) Logs.w("Lark: comando não foi (${Lark.hex(packet, 12)})")
        return n >= 0
    }

    private fun onReport(b: ByteArray, n: Int) {
        val r = Lark.parseResponse(b, n) ?: return
        if (r.cmd == Lark.Cmd.STATUS) {
            val s = Lark.parseStatus(r.payload) ?: return
            status = s
            check(s)
            onChange?.invoke()
        } else if (!r.ok) {
            Logs.w("Lark recusou o comando 0x${"%02x".format(r.cmd)}")
        }
    }

    /** Estéreo e luzes sempre ligados; avisos de bateria e mudo. */
    private fun check(s: LarkStatus) {
        if (!s.stereo) send(Lark.channelMode(true))
        if (!s.lights) send(Lark.identify(true))
        s.mics.forEachIndexed { i, m ->
            if (m.muted && muteWarned.add(i)) onWarning?.invoke("Mic ${i + 1} está no mudo: aperte 2 vezes o botão do Mic ${i + 1} para voltar")
            else if (!m.muted) muteWarned.remove(i)
            val b = m.battery ?: return@forEachIndexed
            if (b <= 15 && lowWarned.add(i)) onWarning?.invoke("Bateria do Mic ${i + 1} em $b%: hora de carregar")
            else if (b > 25) lowWarned.remove(i)
        }
    }

    private fun applyAll() {
        val p = profile
        send(Lark.channelMode(true)); pause()
        send(Lark.identify(true)); pause()
        send(Lark.gain(p.gain)); pause()
        send(Lark.noise(p.noise >= 0, maxOf(0, p.noise))); pause()
        send(Lark.eq(p.eq)); pause()
        send(Lark.reverb(p.reverb >= 0, maxOf(0, p.reverb))); pause()
        send(Lark.status())
    }

    private fun pause() = Thread.sleep(60)

    /** Aplica um perfil novo (só o que mudou). */
    fun setProfile(p: LarkProfile) = handler.post {
        val old = profile
        profile = p
        if (!connected) return@post
        if (p.gain != old.gain) send(Lark.gain(p.gain))
        if (p.noise != old.noise) send(Lark.noise(p.noise >= 0, maxOf(0, p.noise)))
        if (p.eq != old.eq) send(Lark.eq(p.eq))
        if (p.reverb != old.reverb) send(Lark.reverb(p.reverb >= 0, maxOf(0, p.reverb)))
        handler.postDelayed({ send(Lark.status()) }, 300)
    }

    fun identify(on: Boolean) = handler.post { send(Lark.identify(on)) }
    fun refresh() = handler.post { if (connected) send(Lark.status()) else scan() }

    companion object {
        const val ACTION_PERMISSION = "dev.neurodynamics.broadcaster.USB_PERMISSION"
    }
}
