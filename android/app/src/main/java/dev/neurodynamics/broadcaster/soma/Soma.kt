package dev.neurodynamics.broadcaster.soma

import android.content.Context
import dev.neurodynamics.broadcaster.core.Logs
import dev.neurodynamics.broadcaster.core.json
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/** A conta do SOMA neste celular (opcional: só dá nome a quem opera). */
@Serializable
data class Conta(val email: String, val nome: String)

/**
 * O SOMA (o login da equipe): o celular pode entrar com a conta de quem
 * opera, e os controles mandam o token da própria conta para o celular
 * conferir e mostrar o nome certo no estúdio. A senha nunca passa pelo
 * celular: o navegador do controle fala direto com o SOMA.
 */
class Soma(context: Context) {
    private val file = File(context.filesDir, "conta.json")
    @Volatile var conta: Conta? = try { json.decodeFromString(Conta.serializer(), file.readText()) } catch (_: Exception) { null }
        private set

    private class Http(val code: Int, val body: String)

    private fun http(method: String, path: String, body: String? = null, token: String? = null): Http {
        val c = URL(URL_BASE + path).openConnection() as HttpURLConnection
        c.requestMethod = method
        c.connectTimeout = 10_000; c.readTimeout = 15_000
        c.setRequestProperty("apikey", ANON_KEY)
        c.setRequestProperty("Authorization", "Bearer ${token ?: ANON_KEY}")
        if (body != null) {
            c.doOutput = true
            c.setRequestProperty("Content-Type", "application/json")
            c.outputStream.use { it.write(body.toByteArray()) }
        }
        val code = c.responseCode
        val text = (if (code < 400) c.inputStream else c.errorStream)?.bufferedReader()?.use { it.readText() } ?: ""
        c.disconnect()
        return Http(code, text)
    }

    private fun nameOf(user: kotlinx.serialization.json.JsonObject?, fallback: String): Conta {
        val email = user?.get("email")?.jsonPrimitive?.contentOrNull ?: fallback
        val meta = user?.get("user_metadata")?.jsonObject
        val nome = meta?.get("nome")?.jsonPrimitive?.contentOrNull ?: meta?.get("name")?.jsonPrimitive?.contentOrNull
            ?: meta?.get("full_name")?.jsonPrimitive?.contentOrNull ?: email.substringBefore('@').replaceFirstChar { it.uppercase() }
        return Conta(email, nome)
    }

    /** Entra com e-mail e senha neste celular. Devolve null se deu certo, ou o motivo. */
    fun entrar(email: String, senha: String): String? = try {
        val body = buildJsonObject { put("email", email.trim()); put("password", senha) }.toString()
        val r = http("POST", "/auth/v1/token?grant_type=password", body)
        when (r.code) {
            200 -> {
                val c = nameOf(json.parseToJsonElement(r.body).jsonObject["user"]?.jsonObject, email.trim())
                conta = c; file.writeText(json.encodeToString(Conta.serializer(), c)); null
            }
            400 -> "E-mail ou senha não conferem"
            else -> "O SOMA respondeu ${r.code}"
        }
    } catch (e: Exception) {
        "Sem conexão com o SOMA (${e.message})"
    }

    fun sair() { conta = null; file.delete() }

    /** Confere o token que um controle mandou e devolve a conta dele (ou null se não vale). */
    fun verificar(token: String): Conta? = try {
        val r = http("GET", "/auth/v1/user", token = token)
        if (r.code == 200) nameOf(json.parseToJsonElement(r.body).jsonObject, "") else { Logs.w("Token do SOMA recusado (${r.code})"); null }
    } catch (e: Exception) {
        Logs.w("Sem conexão com o SOMA para conferir o controle: ${e.message}"); null
    }

    companion object {
        // O SOMA (Supabase). A chave publicável é pública por natureza (vai no site e no controle).
        const val URL_BASE = "https://rxzmkyjttzzpwtodqkve.supabase.co"
        const val ANON_KEY = "sb_publishable_MJFR-aaQqTS1BthxYJG2kg_5XGhs9wg"
    }
}
