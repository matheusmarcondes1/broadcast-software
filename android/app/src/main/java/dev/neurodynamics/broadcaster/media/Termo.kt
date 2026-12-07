package dev.neurodynamics.broadcaster.media

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import android.os.Build
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import dev.neurodynamics.broadcaster.core.json
import kotlinx.serialization.Serializable
import java.io.File
import java.security.MessageDigest
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale
import java.util.UUID

/** Um ponto da assinatura: x, y (0..1 na área), pressão da caneta e tempo (ms). */
@Serializable
data class Ponto(val x: Float, val y: Float, val p: Float, val t: Long)

@Serializable
data class Assinatura(val largura: Int, val altura: Int, val tracos: List<List<Ponto>>)

/** Os dados preenchidos na tela do termo. */
data class DadosTermo(
    val pessoa: String,
    val documento: String = "",
    val contato: String = "",
    val menor: Boolean = false,
    val responsavel: String = "",
    val documentoResponsavel: String = "",
    val local: String = "",
)

/**
 * O termo de autorização de uso de imagem (NRO-MKT-006), assinado na tela
 * com a S Pen. Gera o PDF com o texto do Docs e a assinatura em vetor, e o
 * registro (com o SHA-256 do PDF) que o Docs importa da pasta.
 */
object Termo {
    private const val W = 595 // A4 em pontos
    private const val H = 842

    fun gerar(context: Context, dir: File, d: DadosTermo, assinatura: Assinatura, registradoPor: String): TermoAssinado {
        val agora = OffsetDateTime.now()
        val dia = agora.toLocalDate().toString()
        val id = UUID.randomUUID().toString()
        val termos = File(dir, "Termos").apply { mkdirs() }
        val base = "Termo de imagem ${Docs.nomeSeguro(d.pessoa)} $dia"
        var nome = base; var k = 2
        while (File(termos, "$nome.pdf").exists()) nome = "$base (${k++})"
        val pdf = File(termos, "$nome.pdf")
        val tracos = File(termos, "$nome.assinatura.json")
        tracos.writeText(json.encodeToString(Assinatura.serializer(), assinatura))

        val doc = PdfDocument()
        val page = doc.startPage(PdfDocument.PageInfo.Builder(W, H, 1).create())
        desenhar(context, page.canvas, d, assinatura, agora, registradoPor)
        doc.finishPage(page)
        pdf.outputStream().use { doc.writeTo(it) }
        doc.close()

        val sha = MessageDigest.getInstance("SHA-256").digest(pdf.readBytes()).joinToString("") { "%02x".format(it) }
        val t = TermoAssinado(
            id = id, pessoa = Docs.nomePessoa(d.pessoa), documento = d.documento.trim(), contato = d.contato.trim(),
            menor = d.menor, responsavel = d.responsavel.trim(), documentoResponsavel = d.documentoResponsavel.trim(), local = d.local.trim(),
            assinadoEm = agora.format(DateTimeFormatter.ISO_OFFSET_DATE_TIME), validaAte = Docs.validadeDoTermo(dia),
            registradoPor = registradoPor, dispositivo = "${Build.MANUFACTURER} ${Build.MODEL}",
            pdf = "Termos/${pdf.name}", tracos = "Termos/${tracos.name}", sha256 = sha,
        )
        File(termos, "$nome.json").writeText(json.encodeToString(TermoAssinado.serializer(), t))
        return t
    }

    private fun desenhar(context: Context, c: Canvas, d: DadosTermo, a: Assinatura, agora: OffsetDateTime, por: String) {
        val display = try { Typeface.createFromAsset(context.assets, "fonts/Archivo.ttf") } catch (_: Exception) { Typeface.DEFAULT_BOLD }
        val body = try { Typeface.createFromAsset(context.assets, "fonts/InstrumentSans.ttf") } catch (_: Exception) { Typeface.DEFAULT }
        val m = 48f
        val tw = (W - 2 * m).toInt()
        var y = m
        // cabeçalho
        try {
            context.assets.open("logos/imagotipo-cortex.png").use { BitmapFactory.decodeStream(it) }?.let { logo ->
                val lw = 150f; val lh = lw * logo.height / logo.width
                c.drawBitmap(logo, null, RectF(m, y, m + lw, y + lh), Paint(Paint.FILTER_BITMAP_FLAG)); logo.recycle()
            }
        } catch (_: Exception) {}
        val small = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = body; textSize = 8f; color = Color.rgb(0x61, 0x6C, 0x68) }
        val serie = "${Docs.SERIE_TERMO} · Revisão ${Docs.REVISAO_TERMO} · ${Docs.DEPARTAMENTO}"
        c.drawText(serie, W - m - small.measureText(serie), y + 10f, small)
        y += 52f
        val title = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = display; textSize = 17f; color = Color.rgb(0x00, 0x35, 0x2F); isFakeBoldText = true }
        c.drawText(Docs.TITULO_TERMO, m, y, title)
        y += 10f
        c.drawRect(m, y, m + 46f, y + 3f, Paint().apply { color = Color.rgb(0xCE, 0xDC, 0x00) })
        y += 18f

        val p = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = body; textSize = 9.6f; color = Color.rgb(0x0B, 0x12, 0x10) }
        val strong = TextPaint(p).apply { isFakeBoldText = true }
        fun bloco(texto: String, paint: TextPaint = p, gap: Float = 8f) {
            val l = StaticLayout.Builder.obtain(texto, 0, texto.length, paint, tw).setLineSpacing(1.5f, 1f).setAlignment(Layout.Alignment.ALIGN_NORMAL).build()
            c.save(); c.translate(m, y); l.draw(c); c.restore()
            y += l.height + gap
        }
        fun campo(rotulo: String, valor: String) {
            if (valor.isBlank()) return
            c.drawText(rotulo, m, y + 9f, small)
            c.drawText(valor, m + 120f, y + 9f, strong)
            y += 15f
        }
        campo("Pessoa retratada", Docs.nomePessoa(d.pessoa))
        campo("Documento", d.documento)
        campo("Contato", d.contato)
        if (d.menor) { campo("Responsável legal", d.responsavel); campo("Documento do responsável", d.documentoResponsavel) }
        y += 8f
        bloco(Docs.textoAutorizacao(Docs.nomePessoa(d.pessoa)))
        Docs.FINALIDADES.forEachIndexed { i, f -> bloco("${i + 1}. $f", gap = 4f) }
        y += 4f
        bloco(Docs.VEDACOES, small.let { TextPaint(it).apply { textSize = 8.6f; color = Color.rgb(0x2E, 0x35, 0x33) } })
        if (d.menor) bloco(Docs.MENOR, TextPaint(small).apply { textSize = 8.6f })

        // assinatura
        y = maxOf(y + 10f, H - 250f)
        val boxH = 110f
        val boxW = boxH * a.largura / maxOf(1, a.altura)
        val bw = minOf(boxW, tw.toFloat()); val bh = bw * a.altura / maxOf(1, a.largura)
        val ink = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.rgb(0x0B, 0x12, 0x10); style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND }
        for (t in a.tracos) {
            if (t.isEmpty()) continue
            for (i in 1 until t.size) {
                val p0 = t[i - 1]; val p1 = t[i]
                ink.strokeWidth = 0.6f + 1.6f * ((p0.p + p1.p) / 2f).coerceIn(0.1f, 1f)
                c.drawLine(m + p0.x * bw, y + p0.y * bh, m + p1.x * bw, y + p1.y * bh, ink)
            }
            if (t.size == 1) c.drawPoint(m + t[0].x * bw, y + t[0].y * bh, ink)
        }
        y += bh + 6f
        c.drawLine(m, y, m + 260f, y, Paint().apply { color = Color.rgb(0x9A, 0xA5, 0xA1); strokeWidth = 0.6f })
        y += 12f
        c.drawText(if (d.menor) "${d.responsavel} (responsável legal)" else Docs.nomePessoa(d.pessoa), m, y, strong)
        y += 14f
        val data = agora.format(DateTimeFormatter.ofPattern("d 'de' MMMM 'de' yyyy, HH:mm", Locale.forLanguageTag("pt-BR")))
        c.drawText(listOf(d.local.trim(), data).filter { it.isNotBlank() }.joinToString(", "), m, y, p)
        y += 13f
        c.drawText("Válido até ${LocalDate.parse(Docs.validadeDoTermo(agora.toLocalDate().toString())).format(DateTimeFormatter.ofPattern("dd/MM/yyyy"))}", m, y, small)
        // rodapé
        val rod = "Assinado na tela do NeuroDynamics Broadcaster (${Build.MODEL}), registrado por $por. O código ${Docs.SERIE_TERMO}-N é atribuído no NRO Docs."
        c.drawText(rod, m, H - 30f, small)
    }

    /** Desenha os traços num bitmap (para a prévia na tela). */
    fun bitmap(a: Assinatura, w: Int, h: Int): Bitmap {
        val b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val c = Canvas(b)
        val ink = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.BLACK; style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeWidth = 3f }
        for (t in a.tracos) {
            val path = Path()
            t.forEachIndexed { i, p -> if (i == 0) path.moveTo(p.x * w, p.y * h) else path.lineTo(p.x * w, p.y * h) }
            c.drawPath(path, ink)
        }
        return b
    }
}
