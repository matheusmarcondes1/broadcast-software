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
import dev.neurodynamics.broadcaster.video.MediaSink
import kotlinx.serialization.Serializable
import java.io.File
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.CopyOnWriteArrayList
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sqrt

@Serializable
data class AudioDevice(val id: Int, val name: String, val type: String)

/** Os níveis para os medidores (0..1, linear): entrada de cada mic e o programa. */
@Serializable
data class Levels(val inRms: List<Float>, val inPeak: List<Float>, val outRms: List<Float>, val clip: Boolean)

/**
 * O áudio: lê o microfone escolhido (o do celular ou o receptor USB do Lark),
 * aplica ganho, mudo e a mistura dos dois mics, mede os níveis e codifica
 * em AAC para as saídas. Também grava o teste de 5 s, alimenta a escuta
 * no controle e o assistente que descobre qual canal é cada mic.
 */
class AudioEngine(private val context: Context) {
    private val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    val sinks = CopyOnWriteArrayList<MediaSink>()
    @Volatile var settings = AudioSettings()
    /** Mudo enquanto uma tela cobre a câmera (se a configuração pedir). */
    @Volatile var coverMuted = false
    @Volatile var format: MediaFormat? = null
        private set
    @Volatile var levels = Levels(listOf(0f, 0f), listOf(0f, 0f), listOf(0f, 0f), false)
        private set
    @Volatile var device: AudioDevice? = null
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
    private var codec: MediaCodec? = null
    private var lastPtsUs = 0L

    // teste de 5 s
    @Volatile private var testFrames = 0
    private var testBuf: ShortArray? = null
    private var testPos = 0
    var onTestReady: ((File) -> Unit)? = null

    // som tocado por cima (a vinheta): PCM 48 kHz estéreo
    @Volatile private var sting: ShortArray? = null
    private var clipPos = 0
    fun playClip(pcm: ShortArray) { clipPos = 0; sting = pcm }

    // assistente de canais
    @Volatile private var wizard: MutableList<ChannelSample>? = null

    private val deviceCallback = object : AudioDeviceCallback() {
        override fun onAudioDevicesAdded(added: Array<out AudioDeviceInfo>) { if (added.any { it.isSource }) changed() }
        override fun onAudioDevicesRemoved(removed: Array<out AudioDeviceInfo>) { if (removed.any { it.isSource }) changed() }
        private fun changed() { onDevicesChanged?.invoke(); if (running) restart = true }
    }

    fun devices(): List<AudioDevice> = am.getDevices(AudioManager.GET_DEVICES_INPUTS).map { describe(it) }

    private fun describe(d: AudioDeviceInfo) = AudioDevice(
        d.id,
        (d.productName?.toString()?.takeIf { it.isNotBlank() } ?: "") + when (d.type) {
            AudioDeviceInfo.TYPE_BUILTIN_MIC -> " (celular)"
            AudioDeviceInfo.TYPE_USB_DEVICE, AudioDeviceInfo.TYPE_USB_HEADSET -> " (USB)"
            AudioDeviceInfo.TYPE_WIRED_HEADSET -> " (fone)"
            AudioDeviceInfo.TYPE_BLUETOOTH_SCO -> " (Bluetooth)"
            else -> ""
        },
        when (d.type) {
            AudioDeviceInfo.TYPE_BUILTIN_MIC -> "interno"
            AudioDeviceInfo.TYPE_USB_DEVICE, AudioDeviceInfo.TYPE_USB_HEADSET -> "usb"
            else -> "outro"
        },
    )

    private fun pickDevice(): AudioDeviceInfo? {
        val all = am.getDevices(AudioManager.GET_DEVICES_INPUTS)
        val usb = all.firstOrNull { it.type == AudioDeviceInfo.TYPE_USB_DEVICE || it.type == AudioDeviceInfo.TYPE_USB_HEADSET }
        val builtin = all.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_MIC }
        return when (settings.source) {
            "usb" -> usb ?: builtin
            "interno" -> builtin
            else -> usb ?: builtin
        }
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

    /** Recomeça a leitura (fonte mudou). O codificador continua. */
    fun reopen() { restart = true }

    fun startTest(seconds: Int = 5) {
        testBuf = ShortArray(RATE * 2 * seconds)
        testPos = 0
        testFrames = RATE * seconds
    }

    fun startWizard() { wizard = mutableListOf() }
    fun finishWizard(): ChannelVerdict {
        val w = wizard ?: return ChannelVerdict("insufficient")
        wizard = null
        return ChannelAnalysis.analyze(w)
    }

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

    @SuppressLint("MissingPermission")
    private fun openRecord(): AudioRecord? {
        val dev = pickDevice()
        val fmt = AudioFormat.Builder().setSampleRate(RATE).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_IN_STEREO).build()
        val min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_STEREO, AudioFormat.ENCODING_PCM_16BIT)
        // USB: sem o processamento de voz do aparelho (ele mistura os canais)
        val sources = if (dev?.type == AudioDeviceInfo.TYPE_BUILTIN_MIC) listOf(MediaRecorder.AudioSource.CAMCORDER, MediaRecorder.AudioSource.MIC)
        else listOf(MediaRecorder.AudioSource.UNPROCESSED, MediaRecorder.AudioSource.VOICE_RECOGNITION, MediaRecorder.AudioSource.MIC)
        for (src in sources) {
            try {
                val r = AudioRecord.Builder().setAudioSource(src).setAudioFormat(fmt).setBufferSizeInBytes(max(min * 4, CHUNK * 4 * 8)).build()
                if (r.state != AudioRecord.STATE_INITIALIZED) { r.release(); continue }
                if (dev != null) r.preferredDevice = dev
                r.startRecording()
                device = dev?.let { describe(it) }
                error = null
                Logs.i("Áudio: ${device?.name ?: "padrão"} (fonte $src), ${r.channelCount} canais")
                return r
            } catch (e: Exception) {
                Logs.w("Fonte de áudio $src: ${e.message}")
            }
        }
        error = "Não abriu o microfone"
        return null
    }

    private fun loop() {
        val pcm = ShortArray(CHUNK * 2)
        val out = ShortArray(CHUNK * 2)
        val ts = AudioTimestamp()
        val mon = ShortArray(CHUNK / 3)
        val monBuf = ByteBuffer.allocate(RATE / 3 / 10 * 2).order(ByteOrder.LITTLE_ENDIAN) // 100 ms a 16 kHz
        var framesRead = 0L
        var silentChunks = 0
        var peakHold = floatArrayOf(0f, 0f)
        var levelTick = 0
        var rmsAcc = DoubleArray(2); var outAcc = DoubleArray(2); var accN = 0; var clip = false
        val c = try { newCodec() } catch (e: Exception) { Logs.e("AAC", e); error = "Sem codificador AAC"; running = false; return }
        codec = c
        var rec = openRecord()
        val info = MediaCodec.BufferInfo()
        while (running) {
            if (restart) {
                restart = false
                rec?.let { try { it.stop() } catch (_: Exception) {}; it.release() }
                rec = openRecord(); framesRead = 0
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

            val s = settings
            val swap = s.swap
            val g1 = dbToLin(s.gainDb.getOrElse(0) { 0f }); val g2 = dbToLin(s.gainDb.getOrElse(1) { 0f })
            val m1 = s.muted.getOrElse(0) { false }; val m2 = s.muted.getOrElse(1) { false }
            val master = if (s.masterMuted || coverMuted) 0f else dbToLin(s.masterGainDb)
            val wiz = wizard
            if (wiz != null) wiz += ChannelAnalysis.measure(pcm, n, 2)
            for (i in 0 until n) {
                val a = pcm[2 * i] / 32768f; val b = pcm[2 * i + 1] / 32768f
                val mic1 = (if (swap) b else a); val mic2 = (if (swap) a else b)
                rmsAcc[0] += (mic1 * mic1).toDouble(); rmsAcc[1] += (mic2 * mic2).toDouble()
                peakHold[0] = max(peakHold[0], abs(mic1)); peakHold[1] = max(peakHold[1], abs(mic2))
                val v1 = if (m1) 0f else mic1 * g1
                val v2 = if (m2) 0f else mic2 * g2
                var l: Float; var rr: Float
                when (s.routing) {
                    "estereo" -> { l = v1; rr = v2 }
                    "mic1" -> { l = v1; rr = v1 }
                    "mic2" -> { l = v2; rr = v2 }
                    else -> { val m = v1 + v2; l = m; rr = m }
                }
                l *= master; rr *= master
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
            accN += n
            if (++levelTick >= 6) { // ~60 ms
                levels = Levels(
                    listOf(sqrt(rmsAcc[0] / accN).toFloat(), sqrt(rmsAcc[1] / accN).toFloat()),
                    listOf(peakHold[0], peakHold[1]),
                    listOf(sqrt(outAcc[0] / accN).toFloat(), sqrt(outAcc[1] / accN).toFloat()),
                    clip,
                )
                levelTick = 0; accN = 0; rmsAcc = DoubleArray(2); outAcc = DoubleArray(2); clip = false
                peakHold = floatArrayOf(peakHold[0] * 0.5f, peakHold[1] * 0.5f)
            }
            // teste
            val tb = testBuf
            if (tb != null && testFrames > 0) {
                val k = min(n, testFrames)
                System.arraycopy(out, 0, tb, testPos, k * 2)
                testPos += k * 2; testFrames -= k
                if (testFrames <= 0) { testBuf = null; writeTest(tb) }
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
        try { c.stop(); c.release() } catch (_: Exception) {}
        codec = null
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

    private fun writeTest(data: ShortArray) {
        val f = File(context.cacheDir, "teste-audio.wav")
        try {
            RandomAccessFile(f, "rw").use { raf ->
                raf.setLength(0)
                val bytes = data.size * 2
                val h = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN)
                h.put("RIFF".toByteArray()).putInt(36 + bytes).put("WAVE".toByteArray())
                h.put("fmt ".toByteArray()).putInt(16).putShort(1).putShort(2).putInt(RATE).putInt(RATE * 4).putShort(4).putShort(16)
                h.put("data".toByteArray()).putInt(bytes)
                raf.write(h.array())
                val body = ByteBuffer.allocate(bytes).order(ByteOrder.LITTLE_ENDIAN)
                body.asShortBuffer().put(data)
                raf.write(body.array())
            }
            onTestReady?.invoke(f)
        } catch (e: Exception) {
            Logs.e("Teste de áudio", e)
        }
    }

    private fun dbToLin(db: Float) = 10f.pow(db / 20f)

    /** Limitador suave: transparente até 0,8, curva até 1. */
    private fun soft(x: Float): Float {
        val a = abs(x)
        if (a <= 0.8f) return x
        val y = 0.8f + 0.2f * (1f - 1f / (1f + (a - 0.8f) * 5f))
        return if (x < 0) -y else y
    }

    companion object {
        const val RATE = 48000
        /** 10 ms */
        const val CHUNK = 480
    }
}
