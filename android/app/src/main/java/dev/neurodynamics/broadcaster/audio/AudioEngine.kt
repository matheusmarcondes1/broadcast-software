package dev.neurodynamics.broadcaster.audio

import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.AudioTimestamp
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import android.media.MediaRecorder
import android.os.Handler
import android.os.Looper
import dev.neurodynamics.broadcaster.core.AudioSettings
import dev.neurodynamics.broadcaster.core.Logs
import dev.neurodynamics.broadcaster.core.MicSettings
import dev.neurodynamics.broadcaster.video.MediaSink
import kotlinx.serialization.Serializable
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.CopyOnWriteArrayList
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

/** O nível de um microfone (0..1, linear) e se a porta de ruído está aberta. */
@Serializable
data class MicLevel(val id: String, val rms: Float, val peak: Float, val open: Boolean = true)

/** Os níveis para os medidores, ~15 vezes por segundo. */
@Serializable
data class Levels(val mics: List<MicLevel>, val out: List<Float>, val clip: Boolean)

/**
 * As medidas para as sugestões do estúdio (a cada segundo): o ruído de
 * fundo, o nível da fala, os picos, quanto da energia está nos graves e
 * quantas vezes por minuto chegou perto de estourar.
 */
@Serializable
data class MicStats(
    val id: String,
    val floorDb: Float,
    val speechDb: Float,
    val peakDb: Float,
    val lowRatio: Float,
    val clipsPerMin: Float,
    val active: Boolean,
)

/**
 * O áudio: lê o receptor do Lark pelo USB (TX1 e TX2 nos dois canais) ou o
 * microfone do celular; se pedirem, capta também o do celular junto com o
 * Lark. Cada microfone tem mudo, ganho, corte de graves e porta de ruído.
 * Mistura no centro, mede os níveis, codifica em AAC para as saídas e
 * alimenta a escuta no controle.
 */
class AudioEngine(private val context: Context) {
    private val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    val sinks = CopyOnWriteArrayList<MediaSink>()
    @Volatile var settings = AudioSettings()
    /** Mudo enquanto uma tela cobre a câmera (se a configuração pedir). */
    @Volatile var coverMuted = false
    @Volatile var format: MediaFormat? = null
        private set
    @Volatile var levels = Levels(emptyList(), listOf(0f, 0f), false)
        private set
    @Volatile var stats: List<MicStats> = emptyList()
        private set
    /** o que está chegando: "usb" (Lark), "interno" ou null */
    @Volatile var primary: String? = null
        private set
    @Volatile var deviceName: String? = null
        private set
    /** o microfone do celular está chegando junto com o Lark */
    @Volatile var phoneSecondary = false
        private set
    @Volatile var phoneSecondaryError: String? = null
        private set
    @Volatile var running = false
        private set
    @Volatile var error: String? = null
        private set

    /** A escuta ao vivo: PCM 16 kHz mono, em blocos de 100 ms. */
    var monitor: ((ByteArray) -> Unit)? = null
    var onDevicesChanged: (() -> Unit)? = null

    private var thread: Thread? = null
    @Volatile private var restart = false
    private var lastPtsUs = 0L

    // som tocado por cima (a vinheta): PCM 48 kHz estéreo
    @Volatile private var sting: ShortArray? = null
    private var clipPos = 0
    fun playClip(pcm: ShortArray) { clipPos = 0; sting = pcm }

    private val deviceCallback = object : AudioDeviceCallback() {
        override fun onAudioDevicesAdded(added: Array<out AudioDeviceInfo>) { if (added.any { it.isSource }) changed() }
        override fun onAudioDevicesRemoved(removed: Array<out AudioDeviceInfo>) { if (removed.any { it.isSource }) changed() }
        private fun changed() { onDevicesChanged?.invoke(); if (running) restart = true }
    }

    fun start() {
        if (running) return
        running = true
        am.registerAudioDeviceCallback(deviceCallback, Handler(Looper.getMainLooper()))
        thread = Thread({ loop() }, "audio").apply { priority = Thread.MAX_PRIORITY; start() }
    }

    fun stop() {
        running = false
        try { am.unregisterAudioDeviceCallback(deviceCallback) } catch (_: Exception) {}
        thread?.join(1500)
        thread = null
    }

    /** Recomeça a leitura (a fonte mudou). O codificador continua. */
    fun reopen() { restart = true }

    private fun newCodec(): MediaCodec {
        val f = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, RATE, 2).apply {
            setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC)
            setInteger(MediaFormat.KEY_BIT_RATE, settings.bitrateKbps * 1000)
            setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, CHUNK * 4 * 2)
        }
        return MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC).apply {
            configure(f, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
            start()
        }
    }

    private fun usbDevice() = am.getDevices(AudioManager.GET_DEVICES_INPUTS).firstOrNull { it.type == AudioDeviceInfo.TYPE_USB_DEVICE || it.type == AudioDeviceInfo.TYPE_USB_HEADSET }
    private fun builtinDevice() = am.getDevices(AudioManager.GET_DEVICES_INPUTS).firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_MIC }

    @SuppressLint("MissingPermission")
    private fun open(dev: AudioDeviceInfo?, stereo: Boolean, sources: List<Int>): AudioRecord? {
        val mask = if (stereo) AudioFormat.CHANNEL_IN_STEREO else AudioFormat.CHANNEL_IN_MONO
        val fmt = AudioFormat.Builder().setSampleRate(RATE).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(mask).build()
        val min = AudioRecord.getMinBufferSize(RATE, mask, AudioFormat.ENCODING_PCM_16BIT)
        for (src in sources) {
            try {
                val r = AudioRecord.Builder().setAudioSource(src).setAudioFormat(fmt).setBufferSizeInBytes(max(min * 4, CHUNK * 4 * 8)).build()
                if (r.state != AudioRecord.STATE_INITIALIZED) { r.release(); continue }
                if (dev != null) r.preferredDevice = dev
                r.startRecording()
                if (r.recordingState != AudioRecord.RECORDSTATE_RECORDING) { r.release(); continue }
                Logs.i("Áudio: ${dev?.productName ?: "padrão"} (fonte $src), ${r.channelCount} canais")
                return r
            } catch (e: Exception) {
                Logs.w("Fonte de áudio $src: ${e.message}")
            }
        }
        return null
    }

    private fun openPrimary(): AudioRecord? {
        val usb = usbDevice()
        val r = if (usb != null) {
            // USB: sem o processamento de voz do aparelho (ele mistura os canais)
            open(usb, true, listOf(MediaRecorder.AudioSource.UNPROCESSED, MediaRecorder.AudioSource.VOICE_RECOGNITION, MediaRecorder.AudioSource.MIC))
                ?.also { primary = "usb"; deviceName = usb.productName?.toString() }
        } else null
        val rec = r ?: open(builtinDevice(), true, listOf(MediaRecorder.AudioSource.CAMCORDER, MediaRecorder.AudioSource.MIC))?.also { primary = "interno"; deviceName = "Microfone do celular" }
        if (rec == null) { primary = null; deviceName = null; error = "Não abriu o microfone" } else error = null
        return rec
    }

    /** O microfone do celular junto com o Lark (o Android nem sempre deixa dois ao mesmo tempo). */
    private fun openSecondary(): AudioRecord? {
        val r = open(builtinDevice(), false, listOf(MediaRecorder.AudioSource.CAMCORDER, MediaRecorder.AudioSource.MIC))
        phoneSecondary = r != null
        phoneSecondaryError = if (r == null) "O Android não deixou abrir o microfone do celular junto com o Lark" else null
        return r
    }

    /** Um filtro de graves (passa-altas de 2ª ordem, Butterworth). */
    private class HighPass(fc: Float) {
        private val b0: Float; private val b1: Float; private val b2: Float; private val a1: Float; private val a2: Float
        private var x1 = 0f; private var x2 = 0f; private var y1 = 0f; private var y2 = 0f
        init {
            val w = 2 * PI * fc / RATE; val q = 0.7071
            val alpha = sin(w) / (2 * q); val c = cos(w); val a0 = 1 + alpha
            b0 = ((1 + c) / 2 / a0).toFloat(); b1 = (-(1 + c) / a0).toFloat(); b2 = b0
            a1 = (-2 * c / a0).toFloat(); a2 = ((1 - alpha) / a0).toFloat()
        }
        fun run(x: Float): Float { val y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y }
    }

    /** A porta de ruído: abre rápido, segura um pouco e fecha devagar até −30 dB (não corta seco). */
    private class Gate {
        private var env = 0f
        private var g = 1f
        private var holdLeft = 0
        var open = true; private set
        fun run(x: Float, threshold: Float): Float {
            val a = abs(x)
            env = if (a > env) env + (a - env) * 0.2f else env * 0.9995f
            if (env > threshold) { open = true; holdLeft = RATE / 5 } else if (holdLeft > 0) holdLeft-- else open = false
            val target = if (open) 1f else 0.0316f
            g += (target - g) * (if (open) 0.01f else 0.0004f)
            return x * g
        }
    }

    /** As medidas de um microfone para as sugestões. */
    private class Meter {
        var acc = 0.0; var peak = 0f; var n = 0
        var lowAcc = 0.0; var lp = 0f
        var blockAcc = 0.0; var blockN = 0
        val blocks = ArrayDeque<Float>()
        var clips = 0; var clipWindowStart = 0L
        var displayPeak = 0f
        fun add(x: Float) {
            acc += x * x; n++
            val a = abs(x); if (a > peak) peak = a
            if (a > displayPeak) displayPeak = a
            lp += (x - lp) * 0.0195f // ~150 Hz
            lowAcc += lp * lp
            blockAcc += x * x; blockN++
            if (blockN >= RATE / 20) { blocks.addLast(sqrt(blockAcc / blockN).toFloat()); while (blocks.size > 200) blocks.removeFirst(); blockAcc = 0.0; blockN = 0 }
            if (a > 0.95f) clips++
        }
    }

    private val ids = listOf("lark1", "lark2", "phone")

    private fun loop() {
        val pcm = ShortArray(CHUNK * 2)
        val sec = ShortArray(CHUNK * 4)
        val ring = FloatArray(RATE / 2) // 0,5 s do microfone do celular, quando ele vem à parte
        var ringW = 0; var ringR = 0
        val out = ShortArray(CHUNK * 2)
        val ts = AudioTimestamp()
        val mon = ShortArray(CHUNK / 3)
        val monBuf = ByteBuffer.allocate(RATE / 3 / 10 * 2).order(ByteOrder.LITTLE_ENDIAN) // 100 ms a 16 kHz
        var framesRead = 0L
        var silentChunks = 0
        var levelTick = 0
        val hp = Array(3) { HighPass(80f) }
        val gates = Array(3) { Gate() }
        val meters = Array(3) { Meter() }
        val dispRms = DoubleArray(3); var dispN = 0
        val raw = FloatArray(3)
        var outAcc = DoubleArray(2); var clip = false
        var statsAt = System.currentTimeMillis()
        val c = try { newCodec() } catch (e: Exception) { Logs.e("AAC", e); error = "Sem codificador AAC"; running = false; return }
        var rec = openPrimary()
        var rec2: AudioRecord? = null
        var wantSecondary = false
        val info = MediaCodec.BufferInfo()
        while (running) {
            val s = settings
            val shouldSecondary = primary == "usb" && s.phoneWithLark && !s.phone.muted
            if (restart || shouldSecondary != wantSecondary) {
                if (restart) {
                    restart = false
                    rec?.let { try { it.stop() } catch (_: Exception) {}; it.release() }
                    rec = openPrimary(); framesRead = 0
                }
                rec2?.let { try { it.stop() } catch (_: Exception) {}; it.release() }; rec2 = null; phoneSecondary = false
                wantSecondary = primary == "usb" && s.phoneWithLark && !s.phone.muted
                if (wantSecondary) rec2 = openSecondary() else phoneSecondaryError = null
                ringW = 0; ringR = 0
            }
            val r = rec
            val n: Int
            if (r == null) {
                // Sem microfone: silêncio no ritmo certo, para o vídeo não parar
                Thread.sleep(CHUNK * 1000L / RATE)
                java.util.Arrays.fill(pcm, 0); n = CHUNK
                if (++silentChunks % 300 == 0) restart = true // tenta de novo a cada 3 s
            } else {
                val got = r.read(pcm, 0, CHUNK * 2)
                if (got <= 0) { Thread.sleep(5); if (got < 0) restart = true; continue }
                n = got / 2
            }
            // o microfone do celular à parte: lê o que tiver, sem esperar
            val r2 = rec2
            if (r2 != null) {
                val got2 = r2.read(sec, 0, sec.size, AudioRecord.READ_NON_BLOCKING)
                for (k in 0 until max(0, got2)) { ring[ringW] = sec[k] / 32768f; ringW = (ringW + 1) % ring.size; if (ringW == ringR) ringR = (ringR + 1) % ring.size }
            }
            // O tempo do primeiro quadro deste bloco, no relógio do vídeo (System.nanoTime)
            var ptsUs = (System.nanoTime() / 1000) - n * 1_000_000L / RATE
            if (r != null && r.getTimestamp(ts, AudioTimestamp.TIMEBASE_MONOTONIC) == AudioRecord.SUCCESS) {
                ptsUs = (ts.nanoTime + (framesRead - ts.framePosition) * 1_000_000_000L / RATE) / 1000
            }
            framesRead += n
            val expected = lastPtsUs + n * 1_000_000L / RATE
            if (lastPtsUs != 0L && abs(ptsUs - expected) < 20_000) ptsUs = expected
            if (ptsUs <= lastPtsUs) ptsUs = lastPtsUs + 1
            lastPtsUs = ptsUs

            val mics: Array<MicSettings> = arrayOf(s.lark1, s.lark2, s.phone)
            val gain = FloatArray(3) { if (mics[it].muted) 0f else dbToLin(mics[it].gainDb) }
            val present = BooleanArray(3) { k -> if (k < 2) primary == "usb" else (primary != "usb" || r2 != null) }
            val master = if (s.masterMuted || coverMuted) 0f else dbToLin(s.masterGainDb)
            val usb = primary == "usb"
            val gateThr = 0.0045f // ≈ −47 dBFS
            for (i in 0 until n) {
                val a = pcm[2 * i] / 32768f; val b = pcm[2 * i + 1] / 32768f
                raw[0] = 0f; raw[1] = 0f; raw[2] = 0f
                if (usb) {
                    raw[0] = if (s.swap) b else a; raw[1] = if (s.swap) a else b
                    if (r2 != null && ringR != ringW) { raw[2] = ring[ringR]; ringR = (ringR + 1) % ring.size }
                } else {
                    raw[2] = (a + b) * 0.5f
                }
                var mix = 0f
                for (k in 0 until 3) {
                    if (!present[k]) continue
                    meters[k].add(raw[k])
                    dispRms[k] += (raw[k] * raw[k]).toDouble()
                    var v = raw[k]
                    if (mics[k].highPass) v = hp[k].run(v)
                    if (mics[k].gate) v = gates[k].run(v, gateThr)
                    mix += v * gain[k]
                }
                var l = mix * master; var rr = mix * master
                val cl = sting
                if (cl != null) {
                    if (clipPos + 1 < cl.size) { l += cl[clipPos] / 32768f * 0.8f; rr += cl[clipPos + 1] / 32768f * 0.8f; clipPos += 2 }
                    else sting = null
                }
                l = soft(l); rr = soft(rr)
                if (abs(l) > 0.98f || abs(rr) > 0.98f) clip = true
                outAcc[0] += (l * l).toDouble(); outAcc[1] += (rr * rr).toDouble()
                out[2 * i] = (l * 32767f).toInt().toShort(); out[2 * i + 1] = (rr * 32767f).toInt().toShort()
            }
            dispN += n
            if (++levelTick >= 6) { // ~60 ms
                val list = mutableListOf<MicLevel>()
                for (k in 0 until 3) {
                    if (!present[k]) continue
                    list += MicLevel(ids[k], sqrt(dispRms[k] / dispN).toFloat(), meters[k].displayPeak, !mics[k].gate || gates[k].open)
                    meters[k].displayPeak *= 0.5f
                }
                levels = Levels(list, listOf(sqrt(outAcc[0] / dispN).toFloat(), sqrt(outAcc[1] / dispN).toFloat()), clip)
                levelTick = 0; dispN = 0; java.util.Arrays.fill(dispRms, 0.0); outAcc = DoubleArray(2); clip = false
            }
            val now = System.currentTimeMillis()
            if (now - statsAt >= 1000) {
                val list = mutableListOf<MicStats>()
                for (k in 0 until 3) {
                    val m = meters[k]
                    if (!present[k] || m.n == 0) continue
                    val sorted = m.blocks.sorted()
                    val floor = sorted.getOrElse(sorted.size / 10) { 0f }
                    val speech = sorted.getOrElse(sorted.size * 9 / 10) { 0f }
                    val total = m.acc / m.n
                    list += MicStats(ids[k], db(floor), db(speech), db(m.peak), if (total > 1e-12) (m.lowAcc / m.n / total).toFloat().coerceIn(0f, 1f) else 0f,
                        m.clips * 60f / ((now - statsAt) / 1000f), speech > floor * 3 && speech > 0.003f)
                    m.acc = 0.0; m.n = 0; m.peak = 0f; m.lowAcc = 0.0; m.clips = 0
                }
                stats = list
                statsAt = now
            }
            // escuta: 48 kHz estéreo → 16 kHz mono
            val mcb = monitor
            if (mcb != null) {
                var j = 0; var i = 0
                while (i + 2 < n) {
                    val sum = out[2 * i] + out[2 * i + 1] + out[2 * i + 2] + out[2 * i + 3] + out[2 * i + 4] + out[2 * i + 5]
                    mon[j++] = (sum / 6).toShort(); i += 3
                }
                for (k in 0 until j) {
                    if (monBuf.remaining() < 2) { mcb(monBuf.array().copyOf(monBuf.position())); monBuf.clear() }
                    monBuf.putShort(mon[k])
                }
            } else if (monBuf.position() > 0) monBuf.clear()
            encode(c, out, n, ptsUs, info)
        }
        rec?.let { try { it.stop() } catch (_: Exception) {}; it.release() }
        rec2?.let { try { it.stop() } catch (_: Exception) {}; it.release() }
        try { c.stop(); c.release() } catch (_: Exception) {}
    }

    private fun encode(c: MediaCodec, out: ShortArray, n: Int, ptsUs: Long, info: MediaCodec.BufferInfo) {
        try {
            val idx = c.dequeueInputBuffer(10_000)
            if (idx >= 0) {
                val buf = c.getInputBuffer(idx)!!
                buf.clear()
                buf.order(ByteOrder.LITTLE_ENDIAN).asShortBuffer().put(out, 0, min(n * 2, buf.capacity() / 2))
                c.queueInputBuffer(idx, 0, min(n * 4, buf.capacity()), ptsUs, 0)
            }
            while (true) {
                val o = c.dequeueOutputBuffer(info, 0)
                if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                    val f = c.outputFormat
                    format = f
                    for (s in sinks) s.onAudioFormat(f)
                } else if (o >= 0) {
                    val b = c.getOutputBuffer(o)
                    if (b != null && info.size > 0 && info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG == 0) {
                        b.position(info.offset); b.limit(info.offset + info.size)
                        val slice = b.slice()
                        val bi = MediaCodec.BufferInfo().apply { set(0, info.size, info.presentationTimeUs, info.flags) }
                        for (s in sinks) try { s.onAudio(slice.duplicate(), bi) } catch (e: Exception) { Logs.e("Saída de áudio", e) }
                    }
                    c.releaseOutputBuffer(o, false)
                } else break
            }
        } catch (e: Exception) {
            Logs.e("Codificação de áudio", e)
        }
    }

    private fun dbToLin(db: Float) = 10f.pow(db / 20f)
    private fun db(v: Float): Float = if (v <= 1e-6f) -120f else (20 * log10(v.toDouble())).toFloat()

    /** Limitador suave: transparente até 0,8, curva até 1. */
    private fun soft(x: Float): Float {
        val a = abs(x)
        if (a <= 0.8f) return x
        val y = 0.8f + 0.2f * (1f - exp(-(a - 0.8f) * 5f))
        return if (x < 0) -y else y
    }

    companion object {
        const val RATE = 48000
        /** 10 ms */
        const val CHUNK = 480
    }
}
