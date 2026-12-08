package dev.neurodynamics.broadcaster.gimbal

import kotlinx.serialization.Serializable

/**
 * O DUML, o protocolo de mensagens da DJI, como o Osmo Mobile fala por BLE
 * (serviço FFF0: notificações em FFF4, escrita em FFF5):
 *
 *   55 | LL VV | CRC8 | SND RCV | SEQ (LE) | TIPO | SET | ID | dados… | CRC16 (LE)
 *
 * LL VV: comprimento total (10 bits) e versão (6 bits), little-endian.
 * CRC8 do cabeçalho (bytes 0–2) e CRC16 do pacote inteiro, com os
 * parâmetros do alkersan/om-research (conferidos nos testes com os
 * cabeçalhos públicos: o CRC16 com início 0x3692 sobre "55 15 04 a9" dá
 * o 0xdf0c que o om-research usa a partir do byte 4).
 * TIPO: 0x00 pedido sem confirmação, 0x40 pedido com confirmação, 0x80 resposta.
 */
object Duml {
    const val APP = 0x02
    const val GIMBAL = 0x04

    @Serializable
    data class Packet(
        val sender: Int,
        val receiver: Int,
        val seq: Int,
        val type: Int,
        val set: Int,
        val id: Int,
        val payload: ByteArray,
        val raw: ByteArray,
    ) {
        val key: String get() = "%02x/%02x".format(set, id)
        val isResponse: Boolean get() = type and 0x80 != 0
        override fun equals(other: Any?) = other is Packet && raw.contentEquals(other.raw)
        override fun hashCode() = raw.contentHashCode()
        override fun toString() = "${"%02x".format(sender)}→${"%02x".format(receiver)} seq=$seq tipo=${"%02x".format(type)} $key | ${hex(payload)}"
    }

    fun build(seq: Int, set: Int, id: Int, payload: ByteArray, type: Int = 0x00, sender: Int = APP, receiver: Int = GIMBAL): ByteArray {
        val len = 11 + payload.size + 2
        require(len < 1024) { "Pacote grande demais" }
        val p = ByteArray(len)
        p[0] = 0x55
        val lv = len or (1 shl 10)
        p[1] = (lv and 0xff).toByte(); p[2] = (lv shr 8).toByte()
        p[3] = crc8(p, 0, 3).toByte()
        p[4] = sender.toByte(); p[5] = receiver.toByte()
        p[6] = (seq and 0xff).toByte(); p[7] = ((seq shr 8) and 0xff).toByte()
        p[8] = type.toByte(); p[9] = set.toByte(); p[10] = id.toByte()
        payload.copyInto(p, 11)
        val c = crc16(p, 0, len - 2)
        p[len - 2] = (c and 0xff).toByte(); p[len - 1] = (c shr 8).toByte()
        return p
    }

    /** O modo de giro do om-research. SPEED: velocidade por [time] décimos de segundo. */
    enum class Mode(val code: Int) { RELATIVE(0x04), ABSOLUTE(0x05), SPEED(0x80) }

    /** O comando de giro (set 0x04, id 0x0c em velocidade ou 0x14 em posição), como no om-research. */
    fun rotate(seq: Int, yaw: Int, pitch: Int, roll: Int, time: Int, mode: Mode, type: Int = 0x00): ByteArray {
        val pl = ByteArray(8)
        fun s16(i: Int, v: Int) { val c = v.coerceIn(-32768, 32767); pl[i] = (c and 0xff).toByte(); pl[i + 1] = ((c shr 8) and 0xff).toByte() }
        s16(0, yaw); s16(2, roll); s16(4, pitch)
        pl[6] = mode.code.toByte(); pl[7] = time.coerceIn(0, 255).toByte()
        return build(seq, 0x04, if (mode == Mode.SPEED) 0x0c else 0x14, pl, type)
    }

    /** Junta os pedaços das notificações e devolve os pacotes inteiros e válidos. */
    class Parser {
        private var buf = ByteArray(0)
        var badCrc = 0L
            private set
        var skipped = 0L
            private set

        fun feed(data: ByteArray): List<Packet> {
            buf += data
            val out = mutableListOf<Packet>()
            var i = 0
            while (true) {
                while (i < buf.size && buf[i] != 0x55.toByte()) { i++; skipped++ }
                if (buf.size - i < 4) break
                if (crc8(buf, i, 3) != (buf[i + 3].toInt() and 0xff)) { i++; skipped++; continue }
                val len = ((buf[i + 1].toInt() and 0xff) or ((buf[i + 2].toInt() and 0xff) shl 8)) and 0x3ff
                if (len < 13) { i++; skipped++; continue }
                if (buf.size - i < len) break
                val raw = buf.copyOfRange(i, i + len)
                val c = crc16(raw, 0, len - 2)
                val got = (raw[len - 2].toInt() and 0xff) or ((raw[len - 1].toInt() and 0xff) shl 8)
                if (c != got) { badCrc++; i++; continue }
                out += Packet(
                    sender = raw[4].toInt() and 0xff, receiver = raw[5].toInt() and 0xff,
                    seq = (raw[6].toInt() and 0xff) or ((raw[7].toInt() and 0xff) shl 8),
                    type = raw[8].toInt() and 0xff, set = raw[9].toInt() and 0xff, id = raw[10].toInt() and 0xff,
                    payload = raw.copyOfRange(11, len - 2), raw = raw,
                )
                i += len
            }
            buf = if (i >= buf.size) ByteArray(0) else buf.copyOfRange(i, buf.size)
            if (buf.size > 4096) buf = ByteArray(0) // lixo acumulado
            return out
        }
    }

    fun hex(b: ByteArray): String = b.joinToString(" ") { "%02x".format(it.toInt() and 0xff) }

    fun crc8(b: ByteArray, off: Int, n: Int): Int {
        var crc = 0x77
        for (k in off until off + n) crc = CRC8[(b[k].toInt() xor crc) and 0xff]
        return crc
    }

    fun crc16(b: ByteArray, off: Int, n: Int, init: Int = 0x3692): Int {
        var crc = init
        for (k in off until off + n) crc = (crc ushr 8) xor CRC16[(b[k].toInt() xor crc) and 0xff]
        return crc and 0xffff
    }

    // CRC-8 refletido, polinômio 0x31; CRC-16 refletido, polinômio 0x1021 (tabelas geradas)
    private val CRC8 = IntArray(256) { n ->
        var c = n
        repeat(8) { c = if (c and 1 != 0) (c ushr 1) xor 0x8c else c ushr 1 }
        c
    }
    private val CRC16 = IntArray(256) { n ->
        var c = n
        repeat(8) { c = if (c and 1 != 0) (c ushr 1) xor 0x8408 else c ushr 1 }
        c
    }
}
