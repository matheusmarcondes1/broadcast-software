package dev.neurodynamics.broadcaster.video

import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaCodecList
import android.media.MediaFormat
import android.os.Bundle
import android.os.Handler
import android.os.HandlerThread
import android.view.Surface
import dev.neurodynamics.broadcaster.core.Logs
import java.nio.ByteBuffer
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** Quem recebe o que um codificador produz (RTSP, RTMP, MP4). */
interface MediaSink {
    fun onVideoFormat(format: MediaFormat) {}
    fun onVideo(buffer: ByteBuffer, info: MediaCodec.BufferInfo) {}
    fun onAudioFormat(format: MediaFormat) {}
    fun onAudio(buffer: ByteBuffer, info: MediaCodec.BufferInfo) {}
}

/**
 * Um codificador H.264 alimentado por uma superfície (o renderizador
 * desenha nela). [iFrameSec] curto para transmissão (quem entra no meio
 * recebe imagem logo), mais longo para gravação.
 */
class VideoEncoder(
    val name: String,
    val width: Int,
    val height: Int,
    fps: Int,
    bitrateKbps: Int,
    iFrameSec: Int,
    cbr: Boolean,
) {
    private val thread = HandlerThread("enc-$name").apply { start() }
    private val handler = Handler(thread.looper)
    private val codec: MediaCodec = MediaCodec.createEncoderByType(MIME)
    val inputSurface: Surface
    val sinks = CopyOnWriteArrayList<MediaSink>()
    @Volatile var format: MediaFormat? = null
        private set
    @Volatile var frames = 0L
        private set
    @Volatile var bytes = 0L
        private set
    private var eos: CountDownLatch? = null

    init {
        val caps = codec.codecInfo.getCapabilitiesForType(MIME)
        fun base() = MediaFormat.createVideoFormat(MIME, width, height).apply {
            setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface)
            setInteger(MediaFormat.KEY_BIT_RATE, bitrateKbps * 1000)
            setInteger(MediaFormat.KEY_FRAME_RATE, fps)
            setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, iFrameSec)
            setInteger(MediaFormat.KEY_PRIORITY, 0)
            val mode = if (cbr) MediaCodecInfo.EncoderCapabilities.BITRATE_MODE_CBR else MediaCodecInfo.EncoderCapabilities.BITRATE_MODE_VBR
            if (caps.encoderCapabilities.isBitrateModeSupported(mode)) setInteger(MediaFormat.KEY_BITRATE_MODE, mode)
        }
        val callback = object : MediaCodec.Callback() {
            override fun onInputBufferAvailable(c: MediaCodec, index: Int) {}
            override fun onOutputBufferAvailable(c: MediaCodec, index: Int, info: MediaCodec.BufferInfo) {
                try {
                    val buf = c.getOutputBuffer(index)
                    if (buf != null && info.size > 0 && info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG == 0) {
                        buf.position(info.offset); buf.limit(info.offset + info.size)
                        val slice = buf.slice()
                        val out = MediaCodec.BufferInfo().apply { set(0, info.size, info.presentationTimeUs, info.flags) }
                        frames++; bytes += info.size
                        for (s in sinks) {
                            try { s.onVideo(slice.duplicate(), out) } catch (e: Exception) { Logs.e("Saída de vídeo ($name)", e) }
                        }
                    }
                    c.releaseOutputBuffer(index, false)
                    if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) eos?.countDown()
                } catch (e: IllegalStateException) {
                    // codificador parando
                }
            }
            override fun onError(c: MediaCodec, e: MediaCodec.CodecException) { Logs.e("Codificador $name", e) }
            override fun onOutputFormatChanged(c: MediaCodec, f: MediaFormat) {
                format = f
                Logs.i("Codificador $name: ${f.getInteger(MediaFormat.KEY_WIDTH)}×${f.getInteger(MediaFormat.KEY_HEIGHT)}")
                for (s in sinks) s.onVideoFormat(f)
            }
        }
        // Perfil High quando o aparelho aceita; senão, o padrão do codificador
        val high = caps.profileLevels.any { it.profile == MediaCodecInfo.CodecProfileLevel.AVCProfileHigh }
        var usedHigh = false
        if (high) {
            try {
                codec.setCallback(callback, handler)
                codec.configure(base().apply {
                    setInteger(MediaFormat.KEY_PROFILE, MediaCodecInfo.CodecProfileLevel.AVCProfileHigh)
                    setInteger(MediaFormat.KEY_LEVEL, if (width * height > 1920 * 1088) MediaCodecInfo.CodecProfileLevel.AVCLevel51 else MediaCodecInfo.CodecProfileLevel.AVCLevel41)
                }, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
                usedHigh = true
            } catch (e: Exception) {
                Logs.w("Codificador $name sem perfil High: ${e.message}")
                codec.reset()
            }
        }
        if (!usedHigh) {
            codec.setCallback(callback, handler)
            codec.configure(base(), null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
        }
        inputSurface = codec.createInputSurface()
        codec.start()
        Logs.i("Codificador $name ${width}×$height, $bitrateKbps kbps${if (usedHigh) ", High" else ""}")
    }

    fun requestKeyFrame() {
        try { codec.setParameters(Bundle().apply { putInt(MediaCodec.PARAMETER_KEY_REQUEST_SYNC_FRAME, 0) }) } catch (_: Exception) {}
    }

    fun setBitrate(kbps: Int) {
        try { codec.setParameters(Bundle().apply { putInt(MediaCodec.PARAMETER_KEY_VIDEO_BITRATE, kbps * 1000) }) } catch (_: Exception) {}
    }

    /** Fecha o fluxo e espera o último quadro (para o MP4 sair inteiro). A superfície já deve ter saído do renderizador. */
    fun stop() {
        try {
            eos = CountDownLatch(1)
            codec.signalEndOfInputStream()
            eos?.await(1500, TimeUnit.MILLISECONDS)
        } catch (_: Exception) {}
        try { codec.stop() } catch (_: Exception) {}
        try { codec.release() } catch (_: Exception) {}
        inputSurface.release()
        thread.quitSafely()
    }

    companion object {
        const val MIME = MediaFormat.MIMETYPE_VIDEO_AVC

        fun hasEncoder(): Boolean = MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos.any { it.isEncoder && MIME in it.supportedTypes }
    }
}
