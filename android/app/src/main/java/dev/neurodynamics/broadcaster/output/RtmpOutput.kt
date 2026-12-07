package dev.neurodynamics.broadcaster.output

import android.media.MediaCodec
import android.media.MediaFormat
import com.pedro.common.ConnectChecker
import com.pedro.rtmp.rtmp.RtmpClient
import dev.neurodynamics.broadcaster.core.Logs
import dev.neurodynamics.broadcaster.video.MediaSink
import java.nio.ByteBuffer

/**
 * A transmissão direta do celular para o YouTube (ou outro RTMP), sem
 * passar pelo computador. Reconecta sozinha se a rede cair.
 */
class RtmpOutput(
    private val url: String,
    private val width: Int,
    private val height: Int,
    private val fps: Int,
    private val onKeyFrameNeeded: () -> Unit,
    private val onState: (state: String, detail: String?) -> Unit,
) : MediaSink {
    @Volatile private var stopped = false
    @Volatile private var connected = false
    private val time = TimeBase()
    private var sps: ByteBuffer? = null
    private var pps: ByteBuffer? = null
    private var audioRate = 48000
    private var audioStereo = true
    private var attempts = 0

    private val checker = object : ConnectChecker {
        override fun onConnectionStarted(url: String) { onState("conectando", null) }
        override fun onConnectionSuccess() {
            connected = true; attempts = 0
            synchronized(this@RtmpOutput) { time.reset() }
            onKeyFrameNeeded()
            onState("ao_vivo", null)
            Logs.i("YouTube/RTMP: no ar")
        }
        override fun onConnectionFailed(reason: String) {
            connected = false
            Logs.w("RTMP falhou: $reason")
            if (stopped) return
            attempts++
            if (client.shouldRetry(reason) || attempts < 30) {
                onState("reconectando", reason)
                client.reConnect(minOf(10_000L, 1000L * attempts), null)
            } else {
                onState("erro", reason)
            }
        }
        override fun onDisconnect() { connected = false; if (!stopped) onState("desconectado", null) }
        override fun onAuthError() { onState("erro", "Chave recusada") }
        override fun onAuthSuccess() {}
    }
    private val client: RtmpClient = RtmpClient(checker).apply {
        setReTries(1000)
        setVideoResolution(width, height)
        setFps(fps)
    }

    fun setFormats(video: MediaFormat?, audio: MediaFormat?) {
        video?.let { onVideoFormat(it) }
        audio?.let { onAudioFormat(it) }
    }

    @Synchronized
    override fun onVideoFormat(format: MediaFormat) {
        sps = format.getByteBuffer("csd-0")?.duplicate(); pps = format.getByteBuffer("csd-1")?.duplicate()
        val s = sps; val p = pps
        if (s != null && p != null) client.setVideoInfo(s.duplicate(), p.duplicate(), null)
    }

    @Synchronized
    override fun onAudioFormat(format: MediaFormat) {
        audioRate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE)
        audioStereo = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT) == 2
        client.setAudioInfo(audioRate, audioStereo)
    }

    fun start() {
        stopped = false
        Logs.i("Conectando ao RTMP…")
        client.connect(url)
    }

    @Synchronized
    override fun onVideo(buffer: ByteBuffer, info: MediaCodec.BufferInfo) {
        if (!connected) return
        val i = time.video(info) ?: return
        try { client.sendVideo(buffer, i) } catch (e: Exception) { Logs.e("RTMP vídeo", e) }
    }

    @Synchronized
    override fun onAudio(buffer: ByteBuffer, info: MediaCodec.BufferInfo) {
        if (!connected) return
        val i = time.audio(info) ?: return
        try { client.sendAudio(buffer, i) } catch (e: Exception) { Logs.e("RTMP áudio", e) }
    }

    val isLive get() = connected
    val droppedFrames get() = client.droppedVideoFrames
    val bitrateBytes get() = client.bytesSend

    fun stop() {
        stopped = true
        connected = false
        try { client.disconnect() } catch (_: Exception) {}
        onState("parado", null)
    }
}
