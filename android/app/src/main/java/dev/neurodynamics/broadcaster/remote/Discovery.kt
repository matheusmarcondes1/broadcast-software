package dev.neurodynamics.broadcaster.remote

import dev.neurodynamics.broadcaster.BuildConfig
import dev.neurodynamics.broadcaster.core.Engine
import dev.neurodynamics.broadcaster.core.Logs
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.InetSocketAddress

/**
 * Para o desktop achar o celular na rede sem digitar IP: responde a
 * "NDB?" na porta UDP 47800 e anuncia-se a cada 5 s em broadcast na 47801.
 */
class Discovery(private val engine: Engine) {
    @Volatile private var running = false
    private var socket: DatagramSocket? = null

    private fun hello(): ByteArray = buildJsonObject {
        put("app", "neurodynamics-broadcaster")
        put("name", engine.settings.deviceName)
        put("version", BuildConfig.VERSION_NAME)
        put("http", RemoteServer.PORT)
        put("rtsp", 8554)
        engine.ipAddress()?.let { put("ip", it) }
    }.toString().toByteArray()

    fun start() {
        if (running) return
        running = true
        Thread({
            try {
                val s = DatagramSocket(null).apply { reuseAddress = true; broadcast = true; bind(InetSocketAddress(QUERY_PORT)) }
                socket = s
                val buf = ByteArray(512)
                while (running) {
                    val p = DatagramPacket(buf, buf.size)
                    try { s.receive(p) } catch (_: Exception) { if (!running) break else continue }
                    if (String(p.data, 0, p.length).startsWith("NDB?")) {
                        val r = hello()
                        s.send(DatagramPacket(r, r.size, p.address, p.port))
                    }
                }
            } catch (e: Exception) {
                Logs.w("Descoberta na rede: ${e.message}")
            }
        }, "discovery").apply { isDaemon = true; start() }
        Thread({
            while (running) {
                try {
                    DatagramSocket().use { s ->
                        s.broadcast = true
                        val r = hello()
                        s.send(DatagramPacket(r, r.size, InetAddress.getByName("255.255.255.255"), ANNOUNCE_PORT))
                    }
                } catch (_: Exception) {}
                try { Thread.sleep(5000) } catch (_: InterruptedException) { break }
            }
        }, "announce").apply { isDaemon = true; start() }
    }

    fun stop() {
        running = false
        socket?.close()
        socket = null
    }

    companion object {
        const val QUERY_PORT = 47800
        const val ANNOUNCE_PORT = 47801
    }
}
