package dev.neurodynamics.broadcaster.media

import android.content.Context
import android.media.MediaMetadataRetriever
import dev.neurodynamics.broadcaster.core.Logs
import dev.neurodynamics.broadcaster.core.json
import kotlinx.serialization.Serializable
import java.io.File
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter
import java.util.UUID

/** Um resumo da pasta para as listas. */
@Serializable
data class PastaResumo(
    val caminho: String,
    val nome: String,
    val data: String,
    val tipo: String,
    val arquivos: Int,
    val bytes: Long,
    val termos: Int,
    val direitos: String,
    val sincronizados: Int,
    val studio: String? = null,
)

/** Um arquivo da pasta, como o controle e o desktop veem. */
@Serializable
data class ArquivoInfo(
    val caminho: String,
    val nome: String,
    val bytes: Long,
    val duracao: Double? = null,
    val sincronizado: Boolean,
    val studio: Boolean,
    val tipo: String,
)

/**
 * As pastas de mídia no celular, no formato do NRO Docs:
 *   Mídia/AAAA/AAAA-MM-DD Nome/
 *     pasta.json                 (o PastaMidia do Docs)
 *     Nome AAAA-MM-DD 001.mp4    (os arquivos com o nome do padrão)
 *     Termos/…pdf, …json         (os termos de imagem assinados aqui)
 *     .sincronizado.json         (o que o desktop já levou ao OneDrive / ao Studio)
 * Ficam na área do app no armazenamento do celular; o desktop busca pela rede ou pelo cabo.
 */
class MediaLibrary(context: Context) {
    val root: File = File(context.getExternalFilesDir(null) ?: context.filesDir, Docs.RAIZ_ONEDRIVE).apply { mkdirs() }

    @Serializable
    private data class Marcas(val onedrive: Set<String> = emptySet(), val studio: Set<String> = emptySet())

    private fun now() = OffsetDateTime.now().format(DateTimeFormatter.ISO_OFFSET_DATE_TIME)

    fun dir(caminho: String): File? {
        val f = File(root, caminho).canonicalFile
        return if (f.path.startsWith(root.canonicalPath) && f.isDirectory) f else null
    }

    /** Um arquivo dentro de Mídia (para download), protegido contra "../". */
    fun file(caminho: String): File? {
        val f = File(root, caminho).canonicalFile
        return if (f.path.startsWith(root.canonicalPath + File.separator) && f.isFile) f else null
    }

    fun read(dir: File): PastaMidia? = try {
        json.decodeFromString(PastaMidia.serializer(), File(dir, "pasta.json").readText())
    } catch (_: Exception) { null }

    @Synchronized
    fun write(dir: File, p: PastaMidia) {
        val atual = p.copy(direitos = p.direitos.copy(situacao = p.situacaoDireitos()))
        val tmp = File(dir, "pasta.json.tmp")
        tmp.writeText(json.encodeToString(PastaMidia.serializer(), atual))
        tmp.renameTo(File(dir, "pasta.json"))
    }

    private fun marcas(dir: File): Marcas = try {
        json.decodeFromString(Marcas.serializer(), File(dir, ".sincronizado.json").readText())
    } catch (_: Exception) { Marcas() }

    @Synchronized
    fun marcar(caminho: String, nomes: List<String>, onde: String) {
        val d = dir(caminho) ?: return
        val m = marcas(d)
        val n = if (onde == "studio") m.copy(studio = m.studio + nomes) else m.copy(onedrive = m.onedrive + nomes)
        File(d, ".sincronizado.json").writeText(json.encodeToString(Marcas.serializer(), n))
    }

    fun caminho(dir: File): String = dir.relativeTo(root).path

    fun pastas(): List<PastaResumo> = root.listFiles { f -> f.isDirectory }.orEmpty()
        .flatMap { ano -> ano.listFiles { f -> f.isDirectory }.orEmpty().toList() }
        .mapNotNull { d ->
            val p = read(d) ?: return@mapNotNull null
            val m = marcas(d)
            PastaResumo(caminho(d), p.nome, p.data, p.tipo, p.arquivos.size, p.arquivos.sumOf { it.bytes },
                p.termos.size, p.situacaoDireitos(), p.arquivos.count { it.nome in m.onedrive }, p.studio)
        }
        .sortedByDescending { it.data + it.nome }

    fun arquivos(caminho: String): List<ArquivoInfo> {
        val d = dir(caminho) ?: return emptyList()
        val p = read(d) ?: return emptyList()
        val m = marcas(d)
        val lista = p.arquivos.map { a ->
            ArquivoInfo("$caminho/${a.nome}", a.nome, File(d, a.nome).length(), a.duracao, a.nome in m.onedrive, a.nome in m.studio, a.tipo)
        }
        val termos = File(d, "Termos").listFiles().orEmpty().filter { it.isFile }.map { t ->
            ArquivoInfo("$caminho/Termos/${t.name}", "Termos/${t.name}", t.length(), null, "Termos/${t.name}" in m.onedrive, false, "termo")
        }
        return lista + termos + ArquivoInfo("$caminho/pasta.json", "pasta.json", File(d, "pasta.json").length(), null, "pasta.json" in m.onedrive, false, "dados")
    }

    @Synchronized
    fun criar(tipo: String, nome: String, data: String = LocalDate.now().toString(), local: String = "", pessoas: Boolean = true,
              retratados: List<String> = emptyList(), por: String, studio: String? = null): File {
        val nomeOk = Docs.nomeSeguro(nome).ifBlank { "Gravação" }
        val dir = File(root, "${data.take(4)}/$data $nomeOk")
        if (dir.isDirectory && read(dir) != null) return dir
        dir.mkdirs()
        val p = PastaMidia(
            id = UUID.randomUUID().toString(),
            tipo = if (tipo in Docs.TIPOS) tipo else "gravacao",
            nome = nomeOk, data = data, local = local,
            criadaPor = por, criadaEm = now(),
            onedrive = Docs.caminhoOneDrive(nomeOk, data),
            direitos = Direitos(
                pessoas = pessoas,
                situacao = if (pessoas) "pendente" else "sem-pessoas",
                declaracao = Declaracao(por, now(), if (pessoas) Docs.DECLARACAO_COM_PESSOAS else Docs.DECLARACAO_SEM_PESSOAS),
                retratados = retratados.map { Retratado(Docs.nomePessoa(it)) }.distinctBy { Docs.chavePessoa(it.nome) },
            ),
            studio = studio,
        )
        write(dir, p)
        Logs.i("Pasta criada: ${caminho(dir)}")
        return dir
    }

    /** A pasta do dia para gravações soltas, criada na hora. */
    fun pastaDoDia(por: String): File = criar("gravacao", "Gravações", por = por, pessoas = true)

    /** Um arquivo temporário para gravar; [registrar] dá o nome do padrão no fim. */
    fun novoTemporario(dir: File, ext: String = "mp4"): File = File(dir, ".gravando-${System.currentTimeMillis()}.$ext")

    @Synchronized
    fun registrar(dir: File, tmp: File, original: String, por: String, tags: List<String> = emptyList()): ArquivoMidia? {
        val p = read(dir) ?: return null
        val n = Docs.ultimaSequencia(p.arquivos.map { it.nome } + dir.list().orEmpty().toList()) + 1
        val nome = Docs.nomeDoArquivo(p.nome, p.data, n, original)
        val dest = File(dir, nome)
        if (!tmp.renameTo(dest)) { Logs.w("Não renomeou ${tmp.name}"); return null }
        val dur = try {
            MediaMetadataRetriever().use { r -> r.setDataSource(dest.path); r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLong()?.let { it / 1000.0 } }
        } catch (_: Exception) { null }
        val a = ArquivoMidia(
            id = UUID.randomUUID().toString(), original = original, nome = nome,
            tipo = if (Docs.extensao(nome) in setOf("mp4", "mov", "m4v")) "video" else if (Docs.extensao(nome) in setOf("jpg", "png", "heic")) "foto" else "outro",
            bytes = dest.length(), tags = tags, enviadoPor = por, enviadoEm = now(), duracao = dur,
        )
        write(dir, p.copy(arquivos = p.arquivos + a))
        return a
    }

    @Synchronized
    fun adicionarRetratado(dir: File, nome: String) {
        val p = read(dir) ?: return
        if (p.direitos.retratados.any { Docs.chavePessoa(it.nome) == Docs.chavePessoa(nome) }) return
        write(dir, p.copy(direitos = p.direitos.copy(pessoas = true, retratados = p.direitos.retratados + Retratado(Docs.nomePessoa(nome)))))
    }

    @Synchronized
    fun adicionarTermo(dir: File, t: TermoAssinado) {
        val p = read(dir) ?: return
        val retratados = if (p.direitos.retratados.any { Docs.chavePessoa(it.nome) == Docs.chavePessoa(t.pessoa) }) p.direitos.retratados
        else p.direitos.retratados + Retratado(t.pessoa)
        val r2 = retratados.map { r ->
            if (Docs.chavePessoa(r.nome) == Docs.chavePessoa(t.pessoa)) r.copy(termo = TermoDaPessoa(null, "valida", t.validaAte, t.pdf)) else r
        }
        write(dir, p.copy(termos = p.termos + t, direitos = p.direitos.copy(pessoas = true, retratados = r2)))
    }

    fun espacoLivre(): Long = root.usableSpace

    fun apagarTemporarios() {
        root.walkTopDown().filter { it.isFile && it.name.startsWith(".gravando-") && System.currentTimeMillis() - it.lastModified() > 60_000 }
            .forEach { f ->
                // gravação interrompida (app fechado): fica com um nome visível para não se perder
                val dest = File(f.parentFile, "Recuperado ${f.lastModified()}.mp4")
                if (f.length() > 0) f.renameTo(dest) else f.delete()
            }
    }
}
