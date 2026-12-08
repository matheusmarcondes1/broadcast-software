package dev.neurodynamics.broadcaster.output

import android.media.MediaCodec
import android.media.MediaFormat
import android.media.MediaMuxer
import dev.neurodynamics.broadcaster.core.Logs
import dev.neurodynamics.broadcaster.video.MediaSink
import java.io.File
import java.nio.ByteBuffer

/**
 * Grava o vídeo e o áudio codificados num MP4. Espera os dois formatos,
 * começa num quadro-chave e zera o relógio no primeiro quadro gravado.
 * [onFinished] recebe o arquivo pronto (ou null, se nada foi gravado).
 */
class Mp4Recorder(
    val file: File,
    /** quando a gravação vai direto para a galeria (MediaStore): o descritor aberto em "rw" */
    private val fd: java.io.FileDescriptor? = null,
    private val videoFormat: MediaFormat?,
    private val audioFormat: MediaFormat?,
    private val withAudio: Boolean = true,
    private val orientationHint: Int = 0,
) : MediaSink {
    private var muxer: MediaMuxer? = null
    private var vTrack = -1
    private var aTrack = -1
    private var vFormat = videoFormat
    private var aFormat = audioFormat
    private var started = false
    private var baseUs = -1L
    private var lastVUs = -1L
    private var lastAUs = -1L
    @Volatile var bytes = 0L
        private set
    @Volatile var durationUs = 0L
        private set
    @Volatile var stopped = false
        private set
    private val info = MediaCodec.BufferInfo()

    @Synchronized
    private fun tryStart() {
        if (started || stopped) return
        val v = vFormat ?: return
        val a = aFormat
        if (withAudio && a == null) return
        try {
            val m = if (fd != null) MediaMuxer(fd, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
            else { file.parentFile?.mkdirs(); MediaMuxer(file.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4) }
            if (orientationHint != 0) m.setOrientationHint(orientationHint)
            vTrack = m.addTrack(v)
            if (withAudio && a != null) aTrack = m.addTrack(a)
            m.start()
            muxer = m
            started = true
            Logs.i("Gravando em ${file.name}")
        } catch (e: Exception) {
            Logs.e("Não abriu o arquivo de gravação", e)
            stopped = true
        }
    }

    override fun onVideoFormat(format: MediaFormat) { if (vFormat == null) { vFormat = format; tryStart() } }
    override fun onAudioFormat(format: MediaFormat) { if (aFormat == null) { aFormat = format; tryStart() } }

    @Synchronized
    override fun onVideo(buffer: ByteBuffer, info: MediaCodec.BufferInfo) {
        if (!started) tryStart()
        val m = muxer ?: return
        if (baseUs < 0) {
            if (info.flags and MediaCodec.BUFFER_FLAG_KEY_FRAME == 0) return
            baseUs = info.presentationTimeUs
        }
        val t = info.presentationTimeUs - baseUs
        if (t < 0 || t <= lastVUs) return
        lastVUs = t
        write(m, vTrack, buffer, info, t)
    }

    @Synchronized
    override fun onAudio(buffer: ByteBuffer, info: MediaCodec.BufferInfo) {
        if (!withAudio || aTrack < 0 || baseUs < 0) return
        val m = muxer ?: return
        val t = info.presentationTimeUs - baseUs
        if (t < 0 || t <= lastAUs) return
        lastAUs = t
        write(m, aTrack, buffer, info, t)
    }

    private fun write(m: MediaMuxer, track: Int, buffer: ByteBuffer, src: MediaCodec.BufferInfo, t: Long) {
        try {
            val b = buffer.duplicate()
            info.set(0, src.size, t, src.flags and MediaCodec.BUFFER_FLAG_KEY_FRAME)
            m.writeSampleData(track, b, info)
            bytes += src.size
            if (t > durationUs) durationUs = t
        } catch (e: Exception) {
            Logs.e("Gravação", e)
        }
    }

    /** Fecha o arquivo. Devolve o arquivo, ou null se não chegou a gravar nada. */
    @Synchronized
    fun stop(): File? {
        if (stopped) return if (bytes > 0) file else null
        stopped = true
        val m = muxer
        muxer = null
        if (m != null) {
            try { if (started) m.stop() } catch (e: Exception) { Logs.e("Fechando a gravação", e) }
            try { m.release() } catch (_: Exception) {}
        }
        if (bytes == 0L) { if (fd == null) file.delete(); return null }
        Logs.i("Gravação salva: ${file.name} (${bytes / 1_000_000} MB, ${durationUs / 1_000_000} s)")
        return file
    }
}
