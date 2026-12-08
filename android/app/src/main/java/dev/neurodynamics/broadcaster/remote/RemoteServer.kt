package dev.neurodynamics.broadcaster.remote

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.Rect
import android.media.MediaMetadataRetriever
import android.util.LruCache
import dev.neurodynamics.broadcaster.BuildConfig
import dev.neurodynamics.broadcaster.audio.Levels
import dev.neurodynamics.broadcaster.audio.MicStats
import dev.neurodynamics.broadcaster.core.Engine
import dev.neurodynamics.broadcaster.core.EngineListener
import dev.neurodynamics.broadcaster.core.EngineState
import dev.neurodynamics.broadcaster.core.Logs
import dev.neurodynamics.broadcaster.core.Person
import dev.neurodynamics.broadcaster.core.VitalPoint
import dev.neurodynamics.broadcaster.core.Want
import dev.neurodynamics.broadcaster.core.json
import dev.neurodynamics.broadcaster.media.MediaItem
import dev.neurodynamics.broadcaster.video.CoverSpec
import dev.neurodynamics.broadcaster.video.esperaAsset
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.install
import io.ktor.server.cio.CIO
import io.ktor.server.engine.EmbeddedServer
import io.ktor.server.engine.embeddedServer
import io.ktor.server.plugins.origin
import io.ktor.server.request.receiveChannel
import io.ktor.server.request.receiveText
import io.ktor.server.request.userAgent
import io.ktor.server.response.header
import io.ktor.server.response.respond
import io.ktor.server.response.respondBytes
import io.ktor.server.response.respondOutputStream
import io.ktor.server.response.respondText
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.routing
import io.ktor.server.websocket.DefaultWebSocketServerSession
import io.ktor.server.websocket.WebSockets
import io.ktor.server.websocket.pingPeriod
import io.ktor.server.websocket.timeout
import io.ktor.server.websocket.webSocket
import io.ktor.utils.io.jvm.javaio.toInputStream
import io.ktor.websocket.CloseReason
import io.ktor.websocket.Frame
import io.ktor.websocket.close
import io.ktor.websocket.readText
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import java.io.ByteArrayOutputStream
import java.io.File
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import kotlin.time.Duration.Companion.seconds

/**
 * O servidor do celular (porta 8080), protocolo 2: o controle (/) e o
 * estúdio (/estudio), o WebSocket com o estado e os comandos, as prévias,
 * as miniaturas das telas e a galeria.
 *
 * Quem acerta o PIN recebe um token. Pelo cabo (o adb encaminha a porta
 * e a conexão chega de 127.0.0.1) não pede PIN, desde que a página seja
 * a do próprio celular: um site qualquer aberto no computador não manda
 * no Broadcaster.
 */
class RemoteServer(private val context: Context, private val core: Engine, private val port: Int = PORT) {
    private var server: EmbeddedServer<*, *>? = null
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val secret: String = File(context.filesDir, "segredo").let { f ->
        if (f.exists()) f.readText() else ByteArray(24).also { SecureRandom().nextBytes(it) }.joinToString("") { "%02x".format(it) }.also { f.writeText(it) }
    }
    @Volatile private var lastProgram: ByteArray? = null
    @Volatile private var lastCamera: ByteArray? = null

    /** Uma conexão aberta: quem é e o WebSocket dela. */
    private class Conn(val key: String, @Volatile var person: Person, val ws: DefaultWebSocketServerSession, val trusted: Boolean)
    private val conns = ConcurrentHashMap<String, Conn>()
    /** id do controle ou IP → até quando está fora (ms) */
    private val banned = ConcurrentHashMap<String, Long>()
    /** IP → (tentativas erradas, desde) */
    private val failures = ConcurrentHashMap<String, Pair<Int, Long>>()
    private val thumbs = object : LruCache<String, ByteArray>(6 * 1024 * 1024) { override fun sizeOf(key: String, value: ByteArray) = value.size }

    /** O token de quem acertou o PIN (muda quando o PIN muda). */
    fun token(pin: String = core.settings.pin): String =
        MessageDigest.getInstance("SHA-256").digest("$pin:$secret".toByteArray()).take(16).joinToString("") { "%02x".format(it) }

    private fun isLoopback(h: String) = h == "127.0.0.1" || h == "::1" || h == "localhost" || h.startsWith("0:0:0:0:0:0:0:1")

    /** Pelo cabo, com a página servida aqui mesmo (ou sem página: o app do desktop). */
    private fun local(call: ApplicationCall): Boolean {
        if (!isLoopback(call.request.origin.remoteHost)) return false
        val o = call.request.headers[HttpHeaders.Origin] ?: return true
        return o == "http://127.0.0.1:$port" || o == "http://localhost:$port"
    }

    private fun authorized(call: ApplicationCall): Boolean {
        if (local(call)) return true
        val t = call.request.queryParameters["token"] ?: call.request.headers[HttpHeaders.Authorization]?.removePrefix("Bearer ")?.trim()
        return t != null && t == token()
    }

    private suspend fun deny(call: ApplicationCall) = call.respondText("""{"erro":"pin"}""", ContentType.Application.Json, HttpStatusCode.Unauthorized)

    private fun isBanned(vararg keys: String): Boolean {
        val now = System.currentTimeMillis()
        return keys.any { k -> (banned[k] ?: 0L) > now }
    }

    private fun publishPeople() {
        core.people = conns.values.map { it.person }.sortedBy { it.since }
    }

    private fun deviceOf(ua: String?): String {
        val u = ua ?: return "Navegador"
        return when {
            "Electron" in u -> "Estúdio"
            "iPhone" in u -> "iPhone"
            "iPad" in u -> "iPad"
            "Android" in u -> "Android"
            "Windows" in u -> "Windows"
            "Mac OS X" in u || "Macintosh" in u -> "Mac"
            "Linux" in u -> "Linux"
            else -> "Navegador"
        }
    }

    fun start() {
        if (server != null) return
        server = embeddedServer(CIO, port = port, host = "0.0.0.0") {
            install(WebSockets) { pingPeriod = 10.seconds; timeout = 30.seconds; maxFrameSize = 4L * 1024 * 1024 }
            routing {
                // as páginas (o build do web/, empacotado nos assets)
                get("/") { asset(call, "controle.html") }
                get("/estudio") { asset(call, "estudio.html") }
                get("/app/{path...}") { asset(call, "app/" + call.parameters.getAll("path")!!.joinToString("/")) }
                get("/marca/{path...}") {
                    val p = call.parameters.getAll("path")!!.joinToString("/")
                    if (p.startsWith("logos/") || p.startsWith("fonts/")) asset(call, p) else call.respond(HttpStatusCode.NotFound)
                }
                get("/manifest.webmanifest") { asset(call, "manifest.webmanifest") }
                get("/icon.svg") { asset(call, "icon.svg") }

                get("/api/info") {
                    call.respondText(buildJsonObject {
                        put("app", "neurodynamics-broadcaster"); put("name", core.settings.deviceName); put("version", BuildConfig.VERSION_NAME)
                        put("protocol", 2); put("rtsp", 8554); put("auth", !local(call))
                    }.toString(), ContentType.Application.Json)
                }
                post("/api/login") {
                    val ip = call.request.origin.remoteHost
                    val (n, since) = failures[ip] ?: (0 to 0L)
                    val now = System.currentTimeMillis()
                    if (n >= 8 && now - since < 5 * 60_000) return@post call.respondText("""{"erro":"espere"}""", ContentType.Application.Json, HttpStatusCode.TooManyRequests)
                    val pin = try { (json.parseToJsonElement(call.receiveText()).jsonObject["pin"] as? JsonPrimitive)?.contentOrNull } catch (_: Exception) { null }
                    if (pin != null && pin == core.settings.pin) {
                        failures.remove(ip)
                        call.respondText(buildJsonObject { put("token", token()) }.toString(), ContentType.Application.Json)
                    } else {
                        failures[ip] = (if (now - since > 5 * 60_000) 1 else n + 1) to (if (now - since > 5 * 60_000) now else since)
                        delay(400)
                        deny(call)
                    }
                }
                // o PIN e o endereço, para o desktop pelo cabo montar o QR dos controles
                get("/api/pin") {
                    if (!local(call)) return@get call.respond(HttpStatusCode.Forbidden)
                    call.respondText(buildJsonObject {
                        put("pin", core.settings.pin); put("ip", core.ipAddress()); put("port", port); put("token", token())
                    }.toString(), ContentType.Application.Json)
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
                get("/api/vitals") {
                    if (!authorized(call)) return@get deny(call)
                    call.respondText(json.encodeToString(ListSerializer(VitalPoint.serializer()), core.vitals.history()), ContentType.Application.Json)
                }
                get("/api/program.jpg") {
                    if (!authorized(call)) return@get deny(call)
                    val j = lastProgram ?: return@get call.respond(HttpStatusCode.NoContent)
                    call.response.header(HttpHeaders.CacheControl, "no-store")
                    call.respondBytes(j, ContentType.Image.JPEG)
                }
                get("/api/camera.jpg") {
                    if (!authorized(call)) return@get deny(call)
                    val j = lastCamera ?: return@get call.respond(HttpStatusCode.NoContent)
                    call.response.header(HttpHeaders.CacheControl, "no-store")
                    call.respondBytes(j, ContentType.Image.JPEG)
                }
                // a tela como vai ao ar (o controle mostra a tela em vez de escrever o nome dela):
                // as de espera saem de um quadro do próprio vídeo; as outras, do mesmo código do render
                get("/api/cover.jpg") {
                    if (!authorized(call)) return@get deny(call)
                    val q = call.request.queryParameters
                    val s = core.settings
                    val kind = q["kind"] ?: "voltamos"
                    val lang = q["lang"] ?: s.covers.lang
                    val (w, h) = thumbSize(q["w"]?.toIntOrNull())
                    val video = esperaAsset(kind, lang, h > w)
                    val t = s.covers.texts[kind]
                    val spec = CoverSpec(kind, q["title"] ?: t?.title ?: "", q["subtitle"] ?: t?.subtitle ?: "", q["bg"] ?: s.covers.background, q["extra"] ?: t?.extra ?: "", lang)
                    val key = if (video != null) "v:$video:$w:${spec.background}:${s.covers.uploaded.size}" else "c:$spec:$w:$h:${s.covers.uploaded.size}"
                    val bytes = thumbs.get(key) ?: withContext(Dispatchers.Default) {
                        val frame = video?.let { videoFrame(it, w, h) }?.let { f ->
                            if (core.overlays.hasPicture(spec.background)) screenOver(core.overlays.underlay(spec.background, w, h), f) else f
                        }
                        jpeg(frame ?: core.overlays.cover(spec, w, h), 82)
                    }.also { thumbs.put(key, it) }
                    call.response.header(HttpHeaders.CacheControl, "no-cache")
                    call.respondBytes(bytes, ContentType.Image.JPEG)
                }
                post("/api/background") {
                    if (!authorized(call)) return@post deny(call)
                    val name = call.request.queryParameters["name"] ?: "Imagem"
                    val bytes = withContext(Dispatchers.IO) { call.receiveChannel().toInputStream().use { it.readBytes() } }
                    if (bytes.size > 25 * 1024 * 1024) return@post call.respondText("""{"erro":"imagem grande demais (máx. 25 MB)"}""", ContentType.Application.Json, HttpStatusCode.PayloadTooLarge)
                    val id = withContext(Dispatchers.Default) { core.addBackground(bytes, name) }
                        ?: return@post call.respondText("""{"erro":"a imagem não abriu (use JPEG ou PNG)"}""", ContentType.Application.Json, HttpStatusCode.BadRequest)
                    thumbs.evictAll()
                    call.respondText(buildJsonObject { put("id", id) }.toString(), ContentType.Application.Json)
                }
                // as gravações e as fotos (o estúdio copia para o computador)
                get("/api/gallery") {
                    if (!authorized(call)) return@get deny(call)
                    val list = withContext(Dispatchers.IO) { core.gallery.list() }
                    call.respondText(json.encodeToString(ListSerializer(MediaItem.serializer()), list), ContentType.Application.Json)
                }
                get("/api/gallery/{kind}/{id}/thumb.jpg") {
                    if (!authorized(call)) return@get deny(call)
                    val kind = call.parameters["kind"]!!; val id = call.parameters["id"]!!.toLongOrNull() ?: return@get call.respond(HttpStatusCode.BadRequest)
                    val key = "g:$kind:$id"
                    val bytes = thumbs.get(key) ?: withContext(Dispatchers.IO) {
                        core.gallery.thumbnail(kind, id, 480)?.let { jpeg(it, 80) }
                    }?.also { thumbs.put(key, it) } ?: return@get call.respond(HttpStatusCode.NotFound)
                    call.response.header(HttpHeaders.CacheControl, "max-age=86400")
                    call.respondBytes(bytes, ContentType.Image.JPEG)
                }
                get("/api/gallery/{kind}/{id}") {
                    if (!authorized(call)) return@get deny(call)
                    val kind = call.parameters["kind"]!!; val id = call.parameters["id"]!!.toLongOrNull() ?: return@get call.respond(HttpStatusCode.BadRequest)
                    val item = withContext(Dispatchers.IO) { core.gallery.list().firstOrNull { it.id == id && it.kind == kind } } ?: return@get call.respond(HttpStatusCode.NotFound)
                    val input = withContext(Dispatchers.IO) { core.gallery.open(kind, id) } ?: return@get call.respond(HttpStatusCode.NotFound)
                    call.response.header(HttpHeaders.ContentDisposition, "attachment; filename*=UTF-8''" + java.net.URLEncoder.encode(item.name, "UTF-8").replace("+", "%20"))
                    call.respondOutputStream(if (kind == "foto") ContentType.Image.JPEG else ContentType.Video.MP4, HttpStatusCode.OK, item.bytes) {
                        input.use { it.copyTo(this, 256 * 1024) }
                    }
                }
                get("/api/om7.txt") {
                    if (!authorized(call)) return@get deny(call)
                    call.respondText(core.om7.report(), ContentType.Text.Plain)
                }
                get("/api/logs") {
                    if (!authorized(call)) return@get deny(call)
                    val crash = File(context.filesDir, "ultimo-erro.txt").takeIf { it.exists() }?.readText()
                    call.respondText((crash?.let { "=== último erro fatal ===\n$it\n\n" } ?: "") + Logs.text(), ContentType.Text.Plain)
                }
                webSocket("/ws") { session(this) }
            }
        }.also { it.start(wait = false) }
        // guarda as últimas prévias para /api/program.jpg e /api/camera.jpg
        core.listeners += object : EngineListener {
            override fun onProgramJpeg(jpeg: ByteArray) { lastProgram = jpeg }
            override fun onCameraJpeg(jpeg: ByteArray) { lastCamera = jpeg }
        }
        Logs.i("Servidor do controle na porta $port")
    }

    /* ======================= o WebSocket ======================= */

    private suspend fun session(ws: DefaultWebSocketServerSession) {
        val call = ws.call
        if (!authorized(call)) { ws.close(CloseReason(4001, "pin")); return }
        val q = call.request.queryParameters
        val ip = call.request.origin.remoteHost
        val trusted = local(call)
        val clientId = q["id"]?.takeIf { it.length in 6..64 } ?: UUID.randomUUID().toString()
        if (!trusted && isBanned(clientId, ip)) { ws.close(CloseReason(4003, "removido")); return }
        val kind = when (q["kind"]) { "estudio" -> "estudio"; else -> if (trusted && q["kind"] == null) "usb" else "controle" }
        val key = UUID.randomUUID().toString()
        val conn = Conn(key, Person(clientId, (q["name"] ?: "").take(40).ifBlank { if (kind == "estudio") "Estúdio" else "Controle" },
            false, deviceOf(call.request.userAgent()), kind, System.currentTimeMillis() / 1000, if (trusted) "USB" else ip), ws, trusted)
        // a mesma pessoa reconectando: a conexão velha sai
        conns.values.filter { it.person.id == clientId }.forEach { old -> conns.remove(old.key); scope.launch { try { old.ws.close(CloseReason(4000, "substituída")) } catch (_: Exception) {} } }
        conns[key] = conn
        publishPeople()

        val control = Channel<Frame>(256, BufferOverflow.DROP_OLDEST)
        val media = Channel<Frame>(2, BufferOverflow.DROP_OLDEST)
        val sound = Channel<Frame>(12, BufferOverflow.DROP_OLDEST)
        var want = Want()
        fun text(s: String) { control.trySend(Frame.Text(s)) }
        val listener = object : EngineListener {
            override fun onState(state: EngineState) { text("""{"t":"state","state":${json.encodeToString(EngineState.serializer(), state)}}""") }
            override fun onLevels(levels: Levels) { text("""{"t":"levels","levels":${json.encodeToString(Levels.serializer(), levels)}}""") }
            override fun onStats(stats: List<MicStats>) { text("""{"t":"stats","stats":${json.encodeToString(ListSerializer(MicStats.serializer()), stats)}}""") }
            override fun onVitals(points: List<VitalPoint>) { text("""{"t":"vitals","points":${json.encodeToString(ListSerializer(VitalPoint.serializer()), points)}}""") }
            override fun onToast(text: String, kind: String) { text(buildJsonObject { put("t", "toast"); put("text", text); put("kind", kind) }.toString()) }
            override fun onProgramJpeg(jpeg: ByteArray) { if (want.program) media.trySend(Frame.Binary(true, byteArrayOf(1) + jpeg)) }
            override fun onCameraJpeg(jpeg: ByteArray) { if (want.camera) media.trySend(Frame.Binary(true, byteArrayOf(2) + jpeg)) }
            override fun onMonitor(pcm: ByteArray) { if (want.monitor) sound.trySend(Frame.Binary(true, byteArrayOf(3) + pcm)) }
        }
        core.listeners += listener
        Logs.i("Conectou: ${conn.person.kind} (${conn.person.device})")
        try {
            coroutineScope {
                launch { for (f in control) ws.outgoing.send(f) }
                launch { for (f in media) ws.outgoing.send(f) }
                launch { for (f in sound) ws.outgoing.send(f) }
                text(buildJsonObject { put("t", "hello"); put("you", clientId); put("trusted", trusted); put("version", BuildConfig.VERSION_NAME) }.toString())
                core.state.value?.let { listener.onState(it) }
                listener.onVitals(core.vitals.history())
                for (frame in ws.incoming) {
                    if (frame !is Frame.Text) continue
                    val m = try { json.parseToJsonElement(frame.readText()).jsonObject } catch (_: Exception) { continue }
                    val err = try { handle(conn, m) { w -> want = w } } catch (e: Exception) { Logs.e("Comando", e); e.message ?: "erro" }
                    if (err != null) text(buildJsonObject { put("t", "toast"); put("text", err); put("kind", "erro") }.toString())
                }
                control.close(); media.close(); sound.close()
            }
        } finally {
            core.listeners -= listener
            core.setWant(key, null)
            conns.remove(key)
            publishPeople()
            Logs.i("Saiu: ${conn.person.kind}")
        }
    }

    private fun JsonObject.str(k: String) = (this[k] as? JsonPrimitive)?.contentOrNull
    private fun JsonObject.bool(k: String) = (this[k] as? JsonPrimitive)?.booleanOrNull
    private fun JsonObject.int(k: String) = (this[k] as? JsonPrimitive)?.intOrNull

    /** Os comandos da conexão (quem é, o que quer receber, expulsar); o resto vai para [Commands]. */
    private fun handle(conn: Conn, m: JsonObject, setWant: (Want) -> Unit): String? {
        val canManage = conn.trusted || conn.person.kind == "estudio"
        when (m.str("c")) {
            "hello" -> {
                val name = m.str("name")?.trim()?.take(40)
                m.str("kind")?.let { k -> if (k == "estudio" || k == "controle") conn.person = conn.person.copy(kind = if (conn.trusted && k == "controle") "usb" else k) }
                if (!name.isNullOrBlank() && !conn.person.verified) conn.person = conn.person.copy(name = name)
                val soma = m.str("soma")
                if (!soma.isNullOrBlank()) scope.launch {
                    val conta = core.soma.verificar(soma)
                    if (conta != null && conns.containsKey(conn.key)) {
                        conn.person = conn.person.copy(name = conta.nome.take(40), verified = true)
                        publishPeople()
                    }
                }
                publishPeople()
            }
            "want" -> {
                val w = Want(
                    program = m.bool("program") ?: false, camera = m.bool("camera") ?: false, monitor = m.bool("monitor") ?: false,
                    fps = (m.int("fps") ?: 5).coerceIn(1, 15), size = (m.int("size") ?: 640).coerceIn(320, 1280),
                )
                setWant(w)
                core.setWant(conn.key, w)
            }
            "person.kick" -> {
                if (!canManage) return "Só o estúdio remove pessoas"
                val id = m.str("id") ?: return "falta id"
                val targets = conns.values.filter { it.person.id == id && !it.trusted }
                if (targets.isEmpty()) return "Essa pessoa já saiu"
                val until = System.currentTimeMillis() + (m.int("min") ?: 30) * 60_000L
                targets.forEach { t ->
                    banned[t.person.id] = until
                    if (t.person.ip != "USB") banned[t.person.ip] = until
                    scope.launch { try { t.ws.close(CloseReason(4003, "removido")) } catch (_: Exception) {} }
                }
                core.toast("${targets.first().person.name} foi removido do controle", "ok")
            }
            "person.unban" -> {
                if (!canManage) return "Só o estúdio mexe nisso"
                banned.clear()
            }
            "pin.new" -> {
                if (!canManage) return "Só o estúdio troca o PIN"
                core.newPin()
                // os tokens antigos deixam de valer: quem não está no cabo entra de novo com o PIN novo
                scope.launch {
                    delay(300)
                    conns.values.filter { !it.trusted && it.key != conn.key }.forEach { c -> try { c.ws.close(CloseReason(4001, "pin")) } catch (_: Exception) {} }
                }
            }
            else -> return Commands.run(core, m)
        }
        return null
    }

    /* ======================= utilidades ======================= */

    /** Um quadro do meio do laço de vídeo (a marca e o texto já entraram). */
    private fun videoFrame(asset: String, w: Int, h: Int): Bitmap? = try {
        val r = MediaMetadataRetriever()
        context.assets.openFd(asset).use { r.setDataSource(it.fileDescriptor, it.startOffset, it.length) }
        val f = r.getScaledFrameAtTime(4_000_000, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, w, h)
        r.release()
        f
    } catch (e: Exception) { Logs.w("Quadro de $asset: ${e.message}"); null }

    /** O laço por cima do papel de parede, como o render faz (mistura "tela"). */
    private fun screenOver(under: Bitmap, frame: Bitmap): Bitmap {
        Canvas(under).drawBitmap(frame, null, Rect(0, 0, under.width, under.height), Paint(Paint.FILTER_BITMAP_FLAG).apply { xfermode = PorterDuffXfermode(PorterDuff.Mode.SCREEN) })
        frame.recycle()
        return under
    }

    /** O tamanho das miniaturas, no formato da saída. */
    private fun thumbSize(long: Int?): Pair<Int, Int> {
        val l = (long ?: 480).coerceIn(160, 1280)
        val s = l * 9 / 16
        return if (core.settings.video.orientation == "vertical") s to l else l to s
    }

    private fun jpeg(bmp: Bitmap, q: Int): ByteArray {
        val out = ByteArrayOutputStream()
        bmp.compress(Bitmap.CompressFormat.JPEG, q, out)
        bmp.recycle()
        return out.toByteArray()
    }

    private suspend fun asset(call: ApplicationCall, path: String) {
        if (path.contains("..")) return call.respond(HttpStatusCode.BadRequest)
        val bytes = withContext(Dispatchers.IO) { try { context.assets.open(path).use { it.readBytes() } } catch (_: Exception) { null } }
            ?: return if (path.endsWith(".html")) call.respondText(MISSING_UI, ContentType.Text.Html.withParameter("charset", "utf-8"), HttpStatusCode.NotFound)
            else call.respond(HttpStatusCode.NotFound)
        val type = when (path.substringAfterLast('.').lowercase()) {
            "html" -> ContentType.Text.Html.withParameter("charset", "utf-8")
            "js", "mjs" -> ContentType.Application.JavaScript
            "css" -> ContentType.Text.CSS
            "json" -> ContentType.Application.Json
            "svg" -> ContentType.Image.SVG
            "png" -> ContentType.Image.PNG
            "jpg", "jpeg" -> ContentType.Image.JPEG
            "woff2" -> ContentType.parse("font/woff2")
            "woff" -> ContentType.parse("font/woff")
            "ttf" -> ContentType.parse("font/ttf")
            "webmanifest" -> ContentType.parse("application/manifest+json")
            else -> ContentType.Application.OctetStream
        }
        // os arquivos do build têm hash no nome: podem ficar no cache para sempre
        call.response.header(HttpHeaders.CacheControl, if (path.startsWith("app/")) "max-age=31536000, immutable" else "no-cache")
        call.respondBytes(bytes, type)
    }

    fun stop() {
        conns.values.forEach { c -> scope.launch { try { c.ws.close(CloseReason(1001, "desligando")) } catch (_: Exception) {} } }
        try { server?.stop(500, 1500) } catch (_: Exception) {}
        server = null
    }

    companion object {
        const val PORT = 8080
        private const val MISSING_UI = "<!doctype html><meta charset=utf-8><title>Broadcaster</title>" +
            "<body style=\"background:#000;color:#E8EDEB;font-family:sans-serif;padding:32px\">" +
            "<p>Este APK foi gerado sem a interface web. Gere de novo com <code>npm run build</code> em <code>web/</code>.</p>"
    }
}
