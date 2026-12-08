package dev.neurodynamics.broadcaster.remote

import android.content.Context
import dev.neurodynamics.broadcaster.BuildConfig
import dev.neurodynamics.broadcaster.audio.Levels
import dev.neurodynamics.broadcaster.core.Engine
import dev.neurodynamics.broadcaster.core.EngineListener
import dev.neurodynamics.broadcaster.core.EngineState
import dev.neurodynamics.broadcaster.core.Logs
import dev.neurodynamics.broadcaster.core.Tracking
import dev.neurodynamics.broadcaster.core.json
import dev.neurodynamics.broadcaster.media.ArquivoInfo
import dev.neurodynamics.broadcaster.media.PastaResumo
import dev.neurodynamics.broadcaster.studio.Publicacao
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.http.content.LocalFileContent
import io.ktor.websocket.close
import kotlinx.serialization.builtins.serializer
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.install
import io.ktor.server.cio.CIO
import io.ktor.server.engine.EmbeddedServer
import io.ktor.server.engine.embeddedServer
import io.ktor.server.plugins.origin
import io.ktor.server.plugins.partialcontent.PartialContent
import io.ktor.server.request.receiveText
import io.ktor.server.response.header
import io.ktor.server.response.respond
import io.ktor.server.response.respondBytes
import io.ktor.server.response.respondText
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.routing
import io.ktor.server.websocket.WebSockets
import io.ktor.server.websocket.pingPeriod
import io.ktor.server.websocket.timeout
import io.ktor.server.websocket.webSocket
import io.ktor.websocket.Frame
import io.ktor.websocket.readText
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import java.io.File
import java.security.MessageDigest
import java.security.SecureRandom
import kotlin.time.Duration.Companion.seconds

/**
 * O servidor do controle remoto, no próprio celular (porta 8080): a página
 * do controle, o WebSocket com o estado e os comandos, e os arquivos das
 * pastas para o desktop levar ao OneDrive. Pede o PIN, menos pelo cabo
 * (o adb encaminha a porta e a conexão chega de 127.0.0.1).
 */
class RemoteServer(private val context: Context, private val core: Engine, private val port: Int = PORT) {
    private var server: EmbeddedServer<*, *>? = null
    private val secret: String = File(context.filesDir, "segredo").let { f ->
        if (f.exists()) f.readText() else ByteArray(24).also { SecureRandom().nextBytes(it) }.joinToString("") { "%02x".format(it) }.also { f.writeText(it) }
    }
    @Volatile private var lastProgram: ByteArray? = null

    /** O token de quem acertou o PIN (muda quando o PIN muda). */
    fun token(pin: String = core.settings.pin): String =
        MessageDigest.getInstance("SHA-256").digest("$pin:$secret".toByteArray()).take(16).joinToString("") { "%02x".format(it) }

    private fun local(call: ApplicationCall): Boolean {
        val h = call.request.origin.remoteHost
        return h == "127.0.0.1" || h == "::1" || h == "localhost" || h.startsWith("0:0:0:0:0:0:0:1")
    }

    private fun authorized(call: ApplicationCall): Boolean {
        if (local(call)) return true
        val t = call.request.queryParameters["token"] ?: call.request.headers[HttpHeaders.Authorization]?.removePrefix("Bearer ")?.trim()
        return t != null && t == token()
    }

    private suspend fun deny(call: ApplicationCall) = call.respondText("""{"erro":"pin"}""", ContentType.Application.Json, HttpStatusCode.Unauthorized)

    fun start() {
        if (server != null) return
        server = embeddedServer(CIO, port = port, host = "0.0.0.0") {
            install(WebSockets) { pingPeriod = 10.seconds; timeout = 30.seconds; maxFrameSize = 4L * 1024 * 1024 }
            install(PartialContent)
            routing {
                get("/") { asset(call, "remote/index.html") }
                get("/r/{path...}") { asset(call, "remote/" + call.parameters.getAll("path")!!.joinToString("/")) }
                get("/a/{path...}") {
                    // assets da marca (fotos, logos, fontes) para o controle
                    val p = call.parameters.getAll("path")!!.joinToString("/")
                    if (p.startsWith("fotos/") || p.startsWith("logos/") || p.startsWith("fonts/") || p.startsWith("wallpapers/")) asset(call, p)
                    else call.respond(HttpStatusCode.NotFound)
                }
                get("/api/info") {
                    call.respondText(buildJsonObject {
                        put("app", "neurodynamics-broadcaster"); put("name", core.settings.deviceName); put("version", BuildConfig.VERSION_NAME)
                        put("rtsp", 8554); put("auth", !local(call))
                    }.toString(), ContentType.Application.Json)
                }
                post("/api/login") {
                    val pin = try { json.parseToJsonElement(call.receiveText()).jsonObject["pin"]?.jsonPrimitive?.content } catch (_: Exception) { null }
                    if (pin == core.settings.pin) call.respondText(buildJsonObject { put("token", token()) }.toString(), ContentType.Application.Json)
                    else { Thread.sleep(400); deny(call) }
                }
                get("/api/state") {
                    if (!authorized(call)) return@get deny(call)
                    val st = core.state.value ?: return@get call.respond(HttpStatusCode.ServiceUnavailable)
                    call.respondText(json.encodeToString(EngineState.serializer(), st), ContentType.Application.Json)
                }
                post("/api/cmd") {
                    if (!authorized(call)) return@post deny(call)
                    val m = try { json.parseToJsonElement(call.receiveText()).jsonObject } catch (_: Exception) { null }
                    val err = if (m == null) "JSON inválido" else Commands.run(core, m)
                    call.respondText(buildJsonObject { put("ok", err == null); err?.let { put("erro", it) } }.toString(), ContentType.Application.Json,
                        if (err == null) HttpStatusCode.OK else HttpStatusCode.BadRequest)
                }
                get("/api/pastas") {
                    if (!authorized(call)) return@get deny(call)
                    call.respondText(json.encodeToString(ListSerializer(PastaResumo.serializer()), core.library.pastas()), ContentType.Application.Json)
                }
                get("/api/arquivos") {
                    if (!authorized(call)) return@get deny(call)
                    val c = call.request.queryParameters["caminho"] ?: return@get call.respond(HttpStatusCode.BadRequest)
                    call.respondText(json.encodeToString(ListSerializer(ArquivoInfo.serializer()), core.library.arquivos(c)), ContentType.Application.Json)
                }
                get("/media/{path...}") {
                    if (!authorized(call)) return@get deny(call)
                    val p = call.parameters.getAll("path")!!.joinToString("/")
                    val f = core.library.file(p) ?: return@get call.respond(HttpStatusCode.NotFound)
                    call.response.header(HttpHeaders.ContentDisposition, "attachment; filename*=UTF-8''" + java.net.URLEncoder.encode(f.name, "UTF-8").replace("+", "%20"))
                    call.respond(LocalFileContent(f))
                }
                post("/api/marcar") {
                    if (!authorized(call)) return@post deny(call)
                    val o = json.parseToJsonElement(call.receiveText()).jsonObject
                    val caminho = o["caminho"]!!.jsonPrimitive.content
                    val nomes = json.decodeFromJsonElement(ListSerializer(String.serializer()), o["nomes"]!!)
                    core.library.marcar(caminho, nomes, o["onde"]?.jsonPrimitive?.content ?: "onedrive")
                    core.refreshPasta()
                    call.respondText("""{"ok":true}""", ContentType.Application.Json)
                }
                get("/api/publicacoes") {
                    if (!authorized(call)) return@get deny(call)
                    val list = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) { core.studio.publicacoes() }
                    call.respondText(json.encodeToString(ListSerializer(Publicacao.serializer()), list), ContentType.Application.Json)
                }
                get("/api/teste.wav") {
                    if (!authorized(call)) return@get deny(call)
                    val f = core.testFile()
                    if (!f.exists()) return@get call.respond(HttpStatusCode.NotFound)
                    call.respond(LocalFileContent(f, ContentType.parse("audio/wav")))
                }
                get("/api/programa.jpg") {
                    if (!authorized(call)) return@get deny(call)
                    val j = lastProgram ?: return@get call.respond(HttpStatusCode.NoContent)
                    call.respondBytes(j, ContentType.Image.JPEG)
                }
                get("/api/om7.txt") {
                    if (!authorized(call)) return@get deny(call)
                    call.respondText(core.om7.report(), ContentType.Text.Plain)
                }
                get("/api/logs") {
                    if (!authorized(call)) return@get deny(call)
                    call.respondText(Logs.text(), ContentType.Text.Plain)
                }
                webSocket("/ws") {
                    if (!authorized(call)) { close(io.ktor.websocket.CloseReason(4001, "pin")); return@webSocket }
                    val control = Channel<Frame>(256, BufferOverflow.DROP_OLDEST)
                    val media = Channel<Frame>(2, BufferOverflow.DROP_OLDEST)
                    val sound = Channel<Frame>(12, BufferOverflow.DROP_OLDEST)
                    var wantP = false; var wantF = false; var wantM = false
                    val listener = object : EngineListener {
                        override fun onState(state: EngineState) { control.trySend(Frame.Text("""{"t":"state","state":${json.encodeToString(EngineState.serializer(), state)}}""")) }
                        override fun onLevels(levels: Levels) { control.trySend(Frame.Text("""{"t":"levels","levels":${json.encodeToString(Levels.serializer(), levels)}}""")) }
                        override fun onTracking(t: Tracking) { control.trySend(Frame.Text("""{"t":"tracking","tracking":${json.encodeToString(Tracking.serializer(), t)}}""")) }
                        override fun onToast(text: String, kind: String) { control.trySend(Frame.Text(buildJsonObject { put("t", "toast"); put("text", text); put("kind", kind) }.toString())) }
                        override fun onProgramJpeg(jpeg: ByteArray) { if (wantP) media.trySend(Frame.Binary(true, byteArrayOf(1) + jpeg)) }
                        override fun onFullJpeg(jpeg: ByteArray) { if (wantF) media.trySend(Frame.Binary(true, byteArrayOf(2) + jpeg)) }
                        override fun onMonitor(pcm: ByteArray) { if (wantM) sound.trySend(Frame.Binary(true, byteArrayOf(3) + pcm)) }
                    }
                    core.listeners += listener
                    core.remotes++
                    core.markDirty()
                    Logs.i("Controle conectado: ${call.request.origin.remoteHost}")
                    try {
                        coroutineScope {
                            launch { for (f in control) outgoing.send(f) }
                            launch { for (f in media) outgoing.send(f) }
                            launch { for (f in sound) outgoing.send(f) }
                            core.state.value?.let { listener.onState(it) }
                            for (frame in incoming) {
                                if (frame !is Frame.Text) continue
                                val m = try { json.parseToJsonElement(frame.readText()).jsonObject } catch (_: Exception) { continue }
                                if (m["c"]?.jsonPrimitive?.content == "want") {
                                    fun flag(k: String) = m[k]?.jsonPrimitive?.content == "true"
                                    val p = flag("program"); val f = flag("full"); val mo = flag("monitor")
                                    core.wants(if (p != wantP) (if (p) 1 else -1) else 0, if (f != wantF) (if (f) 1 else -1) else 0, if (mo != wantM) (if (mo) 1 else -1) else 0)
                                    wantP = p; wantF = f; wantM = mo
                                    continue
                                }
                                val err = try { Commands.run(core, m) } catch (e: Exception) { Logs.e("Comando", e); e.message ?: "erro" }
                                if (err != null) control.trySend(Frame.Text(buildJsonObject { put("t", "toast"); put("text", err); put("kind", "erro") }.toString()))
                            }
                            control.close(); media.close(); sound.close()
                        }
                    } finally {
                        core.listeners -= listener
                        core.wants(if (wantP) -1 else 0, if (wantF) -1 else 0, if (wantM) -1 else 0)
                        core.remotes--
                        core.markDirty()
                        Logs.i("Controle saiu")
                    }
                }
            }
        }.also { it.start(wait = false) }
        // guarda a última prévia para /api/programa.jpg
        core.listeners += object : EngineListener { override fun onProgramJpeg(jpeg: ByteArray) { lastProgram = jpeg } }
        Logs.i("Controle remoto na porta $port")
    }

    private suspend fun asset(call: ApplicationCall, path: String) {
        if (path.contains("..")) return call.respond(HttpStatusCode.BadRequest)
        val bytes = try { context.assets.open(path).use { it.readBytes() } } catch (_: Exception) { return call.respond(HttpStatusCode.NotFound) }
        val type = when (path.substringAfterLast('.').lowercase()) {
            "html" -> ContentType.Text.Html.withParameter("charset", "utf-8")
            "js", "mjs" -> ContentType.Application.JavaScript
            "css" -> ContentType.Text.CSS
            "json" -> ContentType.Application.Json
            "svg" -> ContentType.Image.SVG
            "png" -> ContentType.Image.PNG
            "jpg", "jpeg" -> ContentType.Image.JPEG
            "ttf" -> ContentType.parse("font/ttf")
            "webmanifest" -> ContentType.parse("application/manifest+json")
            else -> ContentType.Application.OctetStream
        }
        call.response.header(HttpHeaders.CacheControl, if (path.endsWith(".html")) "no-cache" else "max-age=3600")
        call.respondBytes(bytes, type)
    }

    fun stop() {
        try { server?.stop(500, 1500) } catch (_: Exception) {}
        server = null
    }

    companion object { const val PORT = 8080 }
}
