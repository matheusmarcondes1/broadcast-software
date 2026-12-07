package dev.neurodynamics.broadcaster.audio

import kotlinx.serialization.Serializable

/**
 * O protocolo de controle do receptor Hollyland Lark A1 (USB VID 0x3547,
 * PID 0x0407), portado do Aurora (src/core/lark/protocol.ts), que o
 * levantou observando o app oficial (HollyAudio).
 *
 *   05 | 03 AA DD | cmd | 00 | len | dados… | EF | 00…   (64 bytes)
 *
 * No Android o app oficial escreve direto no endpoint USB; a resposta vem
 * com 03 BB DD. Só usamos comandos e valores vistos no app oficial.
 */
object Lark {
    const val VENDOR_ID = 0x3547
    const val A1_PRODUCT_ID = 0x0407
    const val REPORT_ID = 0x05
    /** O relatório sem o byte do ID. */
    const val REPORT_SIZE = 63

    object Cmd {
        const val CHANNEL_MODE = 0x01
        const val GAIN = 0x03
        const val REVERB = 0x05
        const val EQ = 0x07
        const val NOISE = 0x13
        const val STATUS = 0x1f
        const val IDENTIFY = 0x23
    }

    /** O corpo do relatório 0x05, sem o ID (63 bytes). */
    fun report(cmd: Int, payload: IntArray = IntArray(0)): ByteArray {
        val body = intArrayOf(0x03, 0xaa, 0xdd, cmd, 0x00, payload.size, *payload, 0xef)
        require(body.size <= REPORT_SIZE) { "Dados demais para um relatório" }
        return ByteArray(REPORT_SIZE).also { b -> body.forEachIndexed { i, v -> b[i] = v.toByte() } }
    }

    /** O pacote como sai no fio: o ID e o corpo (64 bytes). */
    fun packet(cmd: Int, payload: IntArray = IntArray(0)): ByteArray = byteArrayOf(REPORT_ID.toByte()) + report(cmd, payload)

    fun hex(b: ByteArray, n: Int = b.size): String =
        b.take(n).joinToString(" ") { "%02X".format(it.toInt() and 0xff) }.replace(Regex("( 00)+$"), "")

    fun channelMode(stereo: Boolean) = packet(Cmd.CHANNEL_MODE, intArrayOf(if (stereo) 1 else 0))
    /** Ligada com nível 0..2 (10, 15, 20 dB), ou desligada (o app manda o último nível junto). */
    fun noise(on: Boolean, level: Int) = packet(Cmd.NOISE, intArrayOf(if (on) 1 else 0, level.coerceIn(0, 2)))
    fun reverb(on: Boolean, level: Int) = packet(Cmd.REVERB, intArrayOf(if (on) 1 else 0, level.coerceIn(0, 2)))
    /** Ganho 1..6: o valor é o nível − 1. */
    fun gain(level: Int) = packet(Cmd.GAIN, intArrayOf(level.coerceIn(1, 6) - 1))
    /** EQ: 1, 2 ou 3. */
    fun eq(preset: Int) = packet(Cmd.EQ, intArrayOf(preset.coerceIn(1, 3)))
    /** As luzes de identificação dos transmissores (Mic 1 magenta, Mic 2 verde-limão). */
    fun identify(on: Boolean) = packet(Cmd.IDENTIFY, intArrayOf(if (on) 1 else 0))
    fun status() = packet(Cmd.STATUS)

    data class Response(val cmd: Int, val payload: IntArray, val ok: Boolean)

    /** Lê uma resposta (com ou sem o byte do ID no começo). */
    fun parseResponse(bytes: ByteArray, length: Int = bytes.size): Response? {
        fun at(i: Int) = if (i < length) bytes[i].toInt() and 0xff else -1
        val start = if (at(0) == REPORT_ID && at(1) == 0x03) 1 else 0
        if (at(start) != 0x03 || at(start + 1) != 0xbb || at(start + 2) != 0xdd) return null
        val cmd = at(start + 3)
        val len = at(start + 5)
        if (cmd < 0 || len < 0 || start + 6 + len > length) return null
        val payload = IntArray(len) { at(start + 6 + it) }
        val ok = cmd == Cmd.STATUS || payload.all { it == 0 }
        return Response(cmd, payload, ok)
    }

    /** O status (0x1F), decifrado no Aurora mudando uma coisa de cada vez no aparelho. */
    fun parseStatus(p: IntArray): LarkStatus? {
        if (p.size < 17) return null
        fun mic(connected: Int, battery: Int, muted: Int) = LarkMic(
            connected = connected == 1,
            battery = if (connected == 1 && battery in 1..100) battery else null,
            muted = connected == 1 && muted == 1,
        )
        return LarkStatus(
            mics = listOf(mic(p[0], p[2], p[4]), mic(p[1], p[3], p[5])),
            noise = if (p[6] == 1) p[7] else -1,
            gain = p[8] + 1,
            stereo = p[9] == 1,
            eq = p[12],
            reverb = if (p[13] == 1) p[14] else -1,
            lights = p[15] == 1,
            raw = p.toList(),
        )
    }
}

@Serializable
data class LarkMic(val connected: Boolean, val battery: Int?, val muted: Boolean)

@Serializable
data class LarkStatus(
    val mics: List<LarkMic>,
    /** 1..6 */
    val gain: Int,
    /** −1 desligada, ou o nível 0..2 */
    val noise: Int,
    val eq: Int,
    /** −1 desligado, ou o nível 0..2 */
    val reverb: Int,
    val lights: Boolean,
    /** provável: byte 9 */
    val stereo: Boolean,
    val raw: List<Int>,
)

/**
 * Os ajustes que o Broadcaster mantém no receptor. Os do Aurora são para
 * cantar (redução de ruído baixa); para fala, a média tira mais da sala.
 * EQ: 1 equilibrada, 2 grave, 3 brilhante.
 */
@Serializable
data class LarkProfile(
    val gain: Int = 4,
    /** −1 desligada; 0 baixa, 1 média, 2 alta */
    val noise: Int = 1,
    val eq: Int = 1,
    /** −1 desligado */
    val reverb: Int = -1,
)
