package dev.neurodynamics.broadcaster.output

import android.media.MediaCodec
import android.media.MediaFormat
import com.pedro.common.ConnectChecker
import com.pedro.rtspserver.server.ClientListener
import com.pedro.rtspserver.server.RtspServer
import com.pedro.rtspserver.server.ServerClient
import dev.neurodynamics.broadcaster.core.Logs
import dev.neurodynamics.broadcaster.video.MediaSink
import java.nio.ByteBuffer

/**
 * O servidor RTSP onde o OBS do computador puxa o programa
 * (rtsp://<celular>:8554/, ou 127.0.0.1 com o cabo e o adb).
 */
class RtspOutput(private val port: Int = PORT, private val onKeyFrameNeeded: () -> Unit) : MediaSink {
    private val checker = object : ConnectChecker {
        override fun onConnectionStarted(url: String) {}
        override fun onConnectionSuccess() {}
        override fun onConnectionFailed(reason: String) { Logs.w("RTSP: $reason") }
        override fun onDisconnect() {}
        override fun onAuthError() {}
        override fun onAuthSuccess() {}
    }
    private var server: RtspServer? = null
    private var videoReady = false
    private var audioReady = false
    @Volatile var clients = 0
        private set
    var onClientsChanged: ((Int) -> Unit)? = null

    @Synchronized
    override fun onVideoFormat(format: MediaFormat) {
        val sps = format.getByteBuffer("csd-0") ?: return
        val pps = format.getByteBuffer("csd-1") ?: return
        val s = ensure()
        s.setVideoInfo(sps.duplicate(), pps.duplicate(), null)
        videoReady = true
        maybeStart()
    }

    @Synchronized
    override fun onAudioFormat(format: MediaFormat) {
        val s = ensure()
        s.setAudioInfo(format.getInteger(MediaFormat.KEY_SAMPLE_RATE), format.getInteger(MediaFormat.KEY_CHANNEL_COUNT) == 2)
        audioReady = true
        maybeStart()
    }

    private fun ensure(): RtspServer = server ?: RtspServer(checker, port).also { s ->
        s.setClientListener(object : ClientListener {
            override fun onClientConnected(client: ServerClient) {
                clients = s.getNumClients()
                Logs.i("OBS/RTSP conectou: ${client.getAddress()}")
                onKeyFrameNeeded(); onClientsChanged?.invoke(clients)
            }
            override fun onClientDisconnected(client: ServerClient) {
                clients = s.getNumClients()
                Logs.i("RTSP desconectou: ${client.getAddress()}"); onClientsChanged?.invoke(clients)
            }
            override fun onClientNewBitrate(bitrate: Long, client: ServerClient) {}
        })
        server = s
    }

    private fun maybeStart() {
        val s = server ?: return
        if (videoReady && audioReady && !s.isRunning()) {
            try { s.startServer(); Logs.i("Servidor RTSP na porta $port") } catch (e: Exception) { Logs.e("RTSP", e) }
        }
    }

    override fun onVideo(buffer: ByteBuffer, info: MediaCodec.BufferInfo) {
        val s = server ?: return
        if (s.getNumClients() > 0) try { s.sendVideo(buffer, info) } catch (e: Exception) { Logs.e("RTSP vídeo", e) }
    }

    override fun onAudio(buffer: ByteBuffer, info: MediaCodec.BufferInfo) {
        val s = server ?: return
        if (s.getNumClients() > 0) try { s.sendAudio(buffer, info) } catch (e: Exception) { Logs.e("RTSP áudio", e) }
    }

    /** O codificador recomeçou (resolução mudou): o OBS precisa reconectar. */
    @Synchronized
    fun reset() {
        stop()
        videoReady = false; audioReady = false
    }

    @Synchronized
    fun stop() {
        try { server?.stopServer() } catch (_: Exception) {}
        server = null
        clients = 0
    }

    companion object { const val PORT = 8554 }
}
