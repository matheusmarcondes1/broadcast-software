package dev.neurodynamics.broadcaster.studio

import android.content.Context
import dev.neurodynamics.broadcaster.core.Logs
import dev.neurodynamics.broadcaster.core.json
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.text.Normalizer

/** A sessão no SOMA (o mesmo login do Studio). */
@Serializable
data class Sessao(val accessToken: String, val refreshToken: String, val expiresAt: Long, val email: String, val nome: String = "")

/** Uma publicação do Studio com o kit de vídeo (Studio 1.6.0). */
@Serializable
data class Publicacao(
    val id: String,
    val codigo: String,
    val titulo: String,
    val status: String = "",
    val formato: String? = null,
    /** os takes ("Título do take — o que se fala"), um por linha */
    val takes: List<Take> = emptyList(),
    /** as barras de nome ("Nome — cargo") */
    val pessoas: List<Pessoa> = emptyList(),
    /** 9x16 ou 16x9 */
    val orientacao: String? = null,
)

@Serializable
data class Take(val titulo: String, val fala: String = "")

@Serializable
data class Pessoa(val nome: String, val cargo: String = "")

/** Uma foto aprovada do banco (para a tela de entrada). */
@Serializable
data class FotoBanco(val imagem: String, val descricao: String = "", val autor: String = "", val banco: String = "")

/**
 * O Studio/SOMA (Supabase): entrar com a conta da equipe, listar as
 * publicações de vídeo com o kit (os takes e as barras de nome), mandar
 * os takes gravados para o banco de imagens (vão para a avaliação, como
 * os envios da equipe) e ler as fotos aprovadas para a tela de entrada.
 */
class Studio(context: Context) {
    private val file = File(context.filesDir, "sessao.json")
    @Volatile var sessao: Sessao? = try { json.decodeFromString(Sessao.serializer(), file.readText()) } catch (_: Exception) { null }
        private set

    val logado get() = sessao != null

    private fun save(s: Sessao?) {
        sessao = s
        if (s == null) file.delete() else file.writeText(json.encodeToString(Sessao.serializer(), s))
    }

    private class Http(val code: Int, val body: String)

    private fun http(method: String, path: String, body: String? = null, token: String? = null, contentType: String = "application/json",
                     extra: Map<String, String> = emptyMap(), upload: File? = null, onProgress: ((Long) -> Unit)? = null): Http {
        val c = URL(URL_BASE + path).openConnection() as HttpURLConnection
        c.requestMethod = method
        c.connectTimeout = 15_000; c.readTimeout = 60_000
        c.setRequestProperty("apikey", ANON_KEY)
        c.setRequestProperty("Authorization", "Bearer ${token ?: ANON_KEY}")
        extra.forEach { (k, v) -> c.setRequestProperty(k, v) }
        if (body != null || upload != null) {
            c.doOutput = true
            c.setRequestProperty("Content-Type", contentType)
            if (upload != null) {
                c.setFixedLengthStreamingMode(upload.length())
                c.outputStream.use { out ->
                    upload.inputStream().use { inp ->
                        val buf = ByteArray(256 * 1024); var sent = 0L
                        while (true) { val n = inp.read(buf); if (n < 0) break; out.write(buf, 0, n); sent += n; onProgress?.invoke(sent) }
                    }
                }
            } else c.outputStream.use { it.write(body!!.toByteArray()) }
        }
        val code = c.responseCode
        val text = (if (code < 400) c.inputStream else c.errorStream)?.bufferedReader()?.use { it.readText() } ?: ""
        c.disconnect()
        return Http(code, text)
    }

    private fun parseSessao(body: String, email: String): Sessao {
        val o = json.parseToJsonElement(body).jsonObject
        val user = o["user"]?.jsonObject
        val meta = user?.get("user_metadata")?.jsonObject
        return Sessao(
            accessToken = o["access_token"]!!.jsonPrimitive.content,
            refreshToken = o["refresh_token"]!!.jsonPrimitive.content,
            expiresAt = System.currentTimeMillis() / 1000 + (o["expires_in"]?.jsonPrimitive?.content?.toLongOrNull() ?: 3600),
            email = user?.get("email")?.jsonPrimitive?.contentOrNull ?: email,
            nome = meta?.get("nome")?.jsonPrimitive?.contentOrNull ?: meta?.get("name")?.jsonPrimitive?.contentOrNull ?: "",
        )
    }

    /** Entra com e-mail e senha. Devolve null se deu certo, ou o motivo. */
    fun entrar(email: String, senha: String): String? = try {
        val body = buildJsonObject { put("email", email.trim()); put("password", senha) }.toString()
        val r = http("POST", "/auth/v1/token?grant_type=password", body)
        if (r.code == 200) { save(parseSessao(r.body, email)); null }
        else if (r.code == 400) "E-mail ou senha não conferem"
        else "O SOMA respondeu ${r.code}"
    } catch (e: Exception) {
        "Sem conexão com o SOMA (${e.message})"
    }

    fun sair() = save(null)

    /** O token válido (renova se estiver perto de vencer). */
    @Synchronized
    private fun token(): String? {
        val s = sessao ?: return null
        if (s.expiresAt - System.currentTimeMillis() / 1000 > 120) return s.accessToken
        return try {
            val r = http("POST", "/auth/v1/token?grant_type=refresh_token", buildJsonObject { put("refresh_token", s.refreshToken) }.toString())
            if (r.code == 200) { save(parseSessao(r.body, s.email)); sessao!!.accessToken }
            else { Logs.w("Sessão do SOMA expirou"); if (r.code in 400..499) save(null); null }
        } catch (e: Exception) { Logs.w("Renovação da sessão: ${e.message}"); s.accessToken }
    }

    /** As publicações de vídeo (Reels, vídeo) com o kit preenchido, mais recentes primeiro. */
    fun publicacoes(): List<Publicacao> {
        val t = token() ?: return emptyList()
        val r = http("GET", "/rest/v1/studio_publicacoes?select=id,codigo,titulo,status,formato,kit&status=neq.arquivada&order=numero.desc&limit=60", token = t)
        if (r.code != 200) { Logs.w("Publicações do Studio: ${r.code} ${r.body.take(200)}"); return emptyList() }
        return json.parseToJsonElement(r.body).jsonArray.mapNotNull { e ->
            val o = e.jsonObject
            val kit = o["kit"] as? JsonObject
            val formato = o["formato"]?.jsonPrimitive?.contentOrNull
            if (kit == null && formato !in setOf("reels", "video", "stories")) return@mapNotNull null
            Publicacao(
                id = o["id"]!!.jsonPrimitive.content,
                codigo = o["codigo"]?.jsonPrimitive?.contentOrNull ?: "",
                titulo = o["titulo"]?.jsonPrimitive?.contentOrNull ?: "",
                status = o["status"]?.jsonPrimitive?.contentOrNull ?: "",
                formato = formato,
                takes = linhas(kit?.get("roteiro")).map { (a, b) -> Take(a, b) },
                pessoas = linhas(kit?.get("pessoas")).map { (a, b) -> Pessoa(a, b) },
                orientacao = kit?.get("orientacao")?.jsonPrimitive?.contentOrNull ?: if (formato == "video") "16x9" else if (formato != null) "9x16" else null,
            )
        }
    }

    /** "Título — resto" por linha, como o Studio guarda o roteiro e as pessoas. */
    private fun linhas(e: JsonElement?): List<Pair<String, String>> {
        val s = (e as? JsonPrimitive)?.contentOrNull ?: return emptyList()
        return s.lines().map { it.trim() }.filter { it.isNotEmpty() }.map { l ->
            val parts = l.split(Regex("\\s+[—–-]\\s+"), limit = 2)
            parts[0].trim() to (parts.getOrNull(1)?.trim() ?: "")
        }
    }

    private fun nomeLimpo(s: String): String = Normalizer.normalize(s, Normalizer.Form.NFD)
        .replace(Regex("[\\u0300-\\u036f]"), "").lowercase()
        .replace(Regex("[^a-z0-9.]+"), "-").trim('-').take(80).ifBlank { "video.mp4" }

    /**
     * Manda vídeos ao banco de imagens (fila de avaliação). [consentimento]:
     * sem_pessoas, autorizado ou nao_sei (sai da situação dos termos da pasta).
     * Devolve null se deu certo, ou o motivo.
     */
    fun enviarAoBanco(arquivos: List<File>, descricao: String, tags: List<String>, consentimento: String,
                      medidas: (File) -> Triple<Int?, Int?, Double?>, progresso: (String) -> Unit): String? {
        val t = token() ?: return "Entre com a conta do SOMA primeiro"
        val lote = java.lang.Long.toString(System.currentTimeMillis(), 36) + "-" + (1000..9999).random().toString(36)
        val itens = mutableListOf<JsonObject>(); val subidos = mutableListOf<String>()
        for ((i, f) in arquivos.withIndex()) {
            if (f.length() > LIMITE) return "${f.name} passa de ${LIMITE / 1_000_000} MB; leve pelo OneDrive"
            val cam = "equipe/$lote/${(i + 1).toString().padStart(2, '0')}-${nomeLimpo(f.name)}"
            progresso("Subindo ${i + 1} de ${arquivos.size}…")
            val r = http("POST", "/storage/v1/object/banco/" + cam.split('/').joinToString("/") { URLEncoder.encode(it, "UTF-8").replace("+", "%20") },
                token = t, contentType = "video/mp4", extra = mapOf("cache-control" to "31536000", "x-upsert" to "false"), upload = f,
                onProgress = { sent -> progresso("Subindo ${i + 1} de ${arquivos.size}: ${sent * 100 / maxOf(1, f.length())}%") })
            if (r.code !in 200..299) return "${f.name} não subiu (${r.code}): ${r.body.take(160)}"
            subidos += cam
            val (w, h, d) = medidas(f)
            itens += buildJsonObject {
                put("arquivo", cam); put("tipo", "video"); put("descricao", descricao.take(300).ifBlank { f.nameWithoutExtension })
                put("tags", buildJsonArray { tags.forEach { add(JsonPrimitive(it)) } })
                put("consentimento", consentimento)
                w?.let { put("largura", it) }; h?.let { put("altura", it) }; d?.let { put("duracao", Math.round(it * 10) / 10.0) }
            }
        }
        val r = http("POST", "/rest/v1/rpc/fotos_enviar", buildJsonObject { put("p_itens", JsonArray(itens)) }.toString(), token = t)
        val status = try { json.parseToJsonElement(r.body).jsonObject["status"]?.jsonPrimitive?.contentOrNull } catch (_: Exception) { null }
        if (r.code != 200 || status != "ok") {
            // desfaz o que subiu, como o Studio faz
            try { http("DELETE", "/storage/v1/object/banco", buildJsonObject { put("prefixes", buildJsonArray { subidos.forEach { add(JsonPrimitive(it)) } }) }.toString(), token = t) } catch (_: Exception) {}
            return "O envio não entrou (${status ?: r.code})"
        }
        return null
    }

    /** As fotos aprovadas do banco (função pública do SOMA), para variar a tela de entrada. */
    fun fotosDoBanco(tema: String? = null): List<FotoBanco> = try {
        val body = buildJsonObject { put("p_tags", kotlinx.serialization.json.JsonNull); if (tema != null) put("p_tema", tema) else put("p_tema", kotlinx.serialization.json.JsonNull) }.toString()
        val r = http("POST", "/rest/v1/rpc/fotos_banco_publico", body)
        if (r.code != 200) emptyList() else json.parseToJsonElement(r.body).jsonArray.mapNotNull { e ->
            val o = e.jsonObject
            val img = o["imagem"]?.jsonPrimitive?.contentOrNull ?: return@mapNotNull null
            val tipo = o["tipo"]?.jsonPrimitive?.contentOrNull
            if (tipo != null && tipo != "foto") return@mapNotNull null
            FotoBanco(img, o["descricao"]?.jsonPrimitive?.contentOrNull ?: "", o["autor"]?.jsonPrimitive?.contentOrNull ?: "", o["banco"]?.jsonPrimitive?.contentOrNull ?: "")
        }
    } catch (e: Exception) { Logs.w("Banco de imagens: ${e.message}"); emptyList() }

    companion object {
        // O SOMA (o mesmo projeto do Studio). A chave publicável é pública por natureza (vai no site).
        const val URL_BASE = "https://rxzmkyjttzzpwtodqkve.supabase.co"
        const val ANON_KEY = "sb_publishable_MJFR-aaQqTS1BthxYJG2kg_5XGhs9wg"
        /** O limite de upload simples do Supabase. */
        const val LIMITE = 50L * 1024 * 1024
    }
}
