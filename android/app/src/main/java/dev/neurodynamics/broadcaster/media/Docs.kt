package dev.neurodynamics.broadcaster.media

import kotlinx.serialization.Serializable
import java.text.Normalizer
import java.time.LocalDate
import java.time.YearMonth

/*
 * O modelo de mídia do NRO Docs (docs/web/src/dominio/midia.ts): pastas
 * por captação (evento, sessão de fotos, gravação), arquivos com o nome do
 * padrão e o termo de autorização de uso de imagem, um por pessoa.
 * As funções de nome são cópias fiéis das do Docs, para o Desktop poder
 * levar a pasta para o OneDrive exatamente onde o Docs procura.
 */
object Docs {
    const val RAIZ_ONEDRIVE = "Mídia"
    const val SERIE_TERMO = "NRO-MKT-006"
    const val REVISAO_TERMO = "A"
    const val TITULO_TERMO = "Termo de autorização de uso de imagem"
    const val DEPARTAMENTO = "Departamento de Marketing"
    const val VALIDADE_ANOS = 5

    val TIPOS = linkedMapOf(
        "evento" to "Evento",
        "sessao" to "Sessão de fotos",
        "gravacao" to "Gravação de vídeo",
        "outro" to "Outro",
    )

    const val DECLARACAO_COM_PESSOAS =
        "Declaro que as pessoas identificáveis nas imagens foram informadas da captação e que o uso das imagens depende de termo NRO-MKT-006 válido de cada uma delas (Código Civil, art. 20; Lei nº 13.709/2018, LGPD)."
    const val DECLARACAO_SEM_PESSOAS = "Declaro que as imagens não contêm pessoas identificáveis."

    private val proibidos = Regex("[\\u0000-\\u001f\"*:<>?/\\\\|]+")

    /** O que o OneDrive não aceita num nome: " * : < > ? / \ | e controles; nem espaço nas pontas, nem ponto no fim. */
    fun nomeSeguro(s: String): String = Normalizer.normalize(s, Normalizer.Form.NFC)
        .replace(proibidos, " ")
        .replace(Regex("\\s+"), " ")
        .trim()
        .replace(Regex("[.\\s]+$"), "")

    fun extensao(original: String): String {
        val m = Regex("\\.([a-z0-9]{1,5})$", RegexOption.IGNORE_CASE).find(original.trim())
        val e = (m?.groupValues?.get(1) ?: "").lowercase()
        return if (e == "jpeg") "jpg" else e
    }

    /** "Oficina de neurociência na escola 2026-09-24 003.mp4" */
    fun nomeDoArquivo(pasta: String, data: String, n: Int, original: String): String {
        val ext = extensao(original)
        return "${nomeSeguro(pasta)} $data ${n.toString().padStart(3, '0')}" + (if (ext.isNotEmpty()) ".$ext" else "")
    }

    /** A maior sequência já usada na pasta: "... 2026-09-24 014.mp4" dá 14. */
    fun ultimaSequencia(nomes: List<String>): Int = nomes.maxOfOrNull {
        Regex(" (\\d{3,})(?:\\.[a-z0-9]{1,5})?$", RegexOption.IGNORE_CASE).find(it)?.groupValues?.get(1)?.toInt() ?: 0
    } ?: 0

    /** "Mídia/2026/2026-09-24 Oficina de neurociência na escola" */
    fun caminhoOneDrive(pasta: String, data: String): String = "$RAIZ_ONEDRIVE/${data.take(4)}/$data ${nomeSeguro(pasta)}"

    fun nomePessoa(s: String): String = Normalizer.normalize(s, Normalizer.Form.NFC).replace(Regex("\\s+"), " ").trim()

    /** A chave de uma pessoa no cadastro: sem acento, sem caixa, sem espaço repetido. */
    fun chavePessoa(nome: String): String =
        Normalizer.normalize(nomePessoa(nome), Normalizer.Form.NFD).replace(Regex("[\\u0300-\\u036f]"), "").lowercase()

    /** O último dia de validade: a mesma data, cinco anos depois (29/02 vira 28/02). */
    fun validadeDoTermo(assinadaEm: String): String {
        val d = LocalDate.parse(assinadaEm.take(10))
        val ano = d.year + VALIDADE_ANOS
        val ultimo = YearMonth.of(ano, d.monthValue).lengthOfMonth()
        return LocalDate.of(ano, d.monthValue, minOf(d.dayOfMonth, ultimo)).toString()
    }

    /** As finalidades do termo, iguais às do Docs (exportacao/termoImagem.ts). */
    val FINALIDADES = listOf(
        "Divulgação institucional e das atividades da NeuroDynamics PD&I: site, redes sociais, imprensa, apresentações, eventos e material impresso.",
        "Relatórios de atividades e prestação de contas a financiadores e parceiros.",
        "Registro interno das atividades de pesquisa, desenvolvimento e extensão.",
    )

    fun textoAutorizacao(pessoa: String): String =
        "Pelo presente termo, ${pessoa.uppercase()} autoriza a NeuroDynamics PD&I a captar e utilizar sua imagem e sua voz, " +
            "em fotografias e vídeos de qualquer atividade de que participe com a NeuroDynamics PD&I, como eventos, sessões de fotos, " +
            "gravações e visitas, inclusive as imagens já captadas, a título gratuito, pelo prazo de cinco anos contados da assinatura, " +
            "nas finalidades abaixo."

    const val VEDACOES =
        "Uso vedado em contexto que atente contra a honra, a boa fama ou a respeitabilidade da pessoa retratada (Código Civil, art. 20) e em publicidade comercial de terceiros. " +
            "Tratamento dos dados pessoais conforme a Lei nº 13.709/2018 (LGPD), com revogação da autorização a qualquer tempo, mediante solicitação à NeuroDynamics PD&I, sem efeito sobre os usos anteriores à revogação."

    const val MENOR = "Pessoa menor de 18 anos: autorização pelo responsável legal (Lei nº 13.709/2018, art. 14; Lei nº 8.069/1990, art. 17)."
}

/* ---------- o pasta.json, no formato do Docs (PastaMidia) ---------- */

@Serializable
data class Declaracao(val pessoa: String, val em: String, val texto: String)

@Serializable
data class TermoDaPessoa(
    /** atribuído pelo Docs (NRO-MKT-006-N); vazio até o registro */
    val codigo: String? = null,
    val situacao: String,
    val validaAte: String? = null,
    /** o termo assinado neste aparelho */
    val local: String? = null,
)

@Serializable
data class Retratado(val nome: String, val termo: TermoDaPessoa? = null)

@Serializable
data class Direitos(
    val pessoas: Boolean,
    /** sem-pessoas, autorizado, pendente */
    val situacao: String,
    val declaracao: Declaracao,
    val retratados: List<Retratado> = emptyList(),
)

@Serializable
data class ArquivoMidia(
    val id: String,
    val original: String,
    val nome: String,
    val tipo: String,
    val bytes: Long,
    val tags: List<String> = emptyList(),
    val enviadoPor: String,
    val enviadoEm: String,
    /** a duração, em segundos (vídeo) */
    val duracao: Double? = null,
)

/** Um termo assinado no aparelho: o registro que o Docs importa. */
@Serializable
data class TermoAssinado(
    val id: String,
    val serie: String = Docs.SERIE_TERMO,
    val revisao: String = Docs.REVISAO_TERMO,
    val codigo: String? = null,
    val pessoa: String,
    val documento: String = "",
    val contato: String = "",
    val menor: Boolean = false,
    val responsavel: String = "",
    val documentoResponsavel: String = "",
    val local: String = "",
    val assinadoEm: String,
    val validaAte: String,
    val registradoPor: String,
    val dispositivo: String,
    val pdf: String,
    val tracos: String,
    val sha256: String,
)

@Serializable
data class PastaMidia(
    val id: String,
    val tipo: String,
    val nome: String,
    val data: String,
    val local: String = "",
    val espaco: String = "",
    val criadaPor: String,
    val criadaEm: String,
    val onedrive: String,
    val direitos: Direitos,
    val arquivos: List<ArquivoMidia> = emptyList(),
    val termos: List<TermoAssinado> = emptyList(),
    /** de onde veio: o Broadcaster, para o Docs saber importar */
    val origem: String = "broadcaster",
    /** a publicação do Studio ligada à pasta (código, ex.: POST-14) */
    val studio: String? = null,
) {
    /** A situação calculada: sem pessoas, todos com termo, ou pendente. */
    fun situacaoDireitos(): String = when {
        !direitos.pessoas -> "sem-pessoas"
        direitos.retratados.isNotEmpty() && direitos.retratados.all { r ->
            termos.any { Docs.chavePessoa(it.pessoa) == Docs.chavePessoa(r.nome) } || r.termo?.situacao in setOf("valida", "a-vencer")
        } -> "autorizado"
        else -> "pendente"
    }
}
