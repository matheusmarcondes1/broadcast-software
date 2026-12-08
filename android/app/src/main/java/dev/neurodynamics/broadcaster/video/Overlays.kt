package dev.neurodynamics.broadcaster.video

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.text.TextUtils
import dev.neurodynamics.broadcaster.core.Background
import dev.neurodynamics.broadcaster.core.LowerThirdStyle
import dev.neurodynamics.broadcaster.core.Logs
import kotlinx.serialization.Serializable
import java.io.File

/**
 * As cores do kit de transmissão da marca (brand/broadcast/broadcast.css):
 * quase tudo preto, a tinta clara e o Synapse só em marcas pequenas.
 */
object Brand {
    val VOID = Color.parseColor("#050807")
    val INK = Color.parseColor("#E8EDEB")
    val NEVOA = Color.parseColor("#9AA5A1")
    val GRAFITE = Color.parseColor("#616C68")
    val SYNAPSE = Color.parseColor("#CEDC00")
    val CORTEX = Color.parseColor("#0B1210")
    /** a tinta da tarja clara */
    val TINTA = Color.parseColor("#1D1D1F")
}

/**
 * Os papéis de parede da marca (assets/papeis, em 16:9 e 9:16), recortados
 * para tirar a assinatura pequena que vinha no canto: a tela já tem a marca.
 */
val PAPEIS = listOf(
    "canelado-synapse" to "Canelado Synapse",
    "flautas-teal" to "Flautas teal",
    "martelado-glacial" to "Martelado glacial",
    "tijolos-de-vidro" to "Tijolos de vidro",
    "vidro-liquido" to "Vidro líquido",
    "canelado-ondulado" to "Canelado ondulado",
    "fresnel-prata" to "Fresnel prata",
    "ondas-lavanda" to "Ondas lavanda",
    "prisma" to "Prisma",
    "nevoa-canelada" to "Névoa canelada",
    "diagonal-coral" to "Diagonal coral",
    "voronoi" to "Voronoi",
)

/** O fundo que vem marcado: um papel de parede escuro, com o risco Synapse. */
const val FUNDO_PADRAO = "canelado-synapse"

/** Os fundos que vêm com o app: os papéis de parede, o céu do kit (preto com poucos pontos) e o preto. */
val BUILTIN_BACKGROUNDS = PAPEIS.map { (slug, nome) -> Background(slug, nome, kind = "papel", style = slug, family = "cortex") } + listOf(
    Background("ceu", "Céu", kind = "gerado", style = "ceu", family = "sulco"),
    Background("preto", "Preto", kind = "gerado", style = "chapado", family = "sulco"),
)

/**
 * As telas de espera da marca, em laços de vídeo de 12 s (brand/broadcast/video):
 * o celular só decodifica, sem desenhar nada. Os textos são os do kit.
 */
val ESPERA: Map<String, Map<String, Pair<String, String>>> = mapOf(
    "breve" to mapOf("pt" to ("Iniciaremos em breve" to "Já já a transmissão começa."), "en" to ("Starting soon" to "The broadcast begins shortly.")),
    "voltamos" to mapOf("pt" to ("Voltamos já" to "Fique por aqui."), "en" to ("Be right back" to "Stay with us.")),
    "pausa" to mapOf("pt" to ("Intervalo" to "Voltamos em instantes."), "en" to ("Break" to "We return in a moment.")),
    "fim" to mapOf("pt" to ("Obrigado por assistir" to "Até a próxima."), "en" to ("Thanks for watching" to "See you next time.")),
    "tecnico" to mapOf("pt" to ("Estamos ajustando o sinal" to "Já voltamos."), "en" to ("Technical difficulties" to "Please stand by.")),
)

/** O vídeo da tela de espera para o formato da saída, ou null se a tela não é de vídeo. */
fun esperaAsset(kind: String, lang: String, vertical: Boolean): String? =
    if (kind in ESPERA) "espera/$kind-${if (lang == "en") "en" else "pt"}-${if (vertical) "9x16" else "16x9"}.mp4" else null

/**
 * O que cobre a câmera. [kind]: uma tela de espera (breve, voltamos, pausa,
 * fim, tecnico), texto (espera com texto livre), abertura (cartão de título),
 * fundo (só o fundo) ou preto. [extra]: a data da abertura.
 */
@Serializable
data class CoverSpec(
    val kind: String,
    val title: String = "",
    val subtitle: String = "",
    val background: String = "ceu",
    val extra: String = "",
    val lang: String = "pt",
)

/** A tarja desenhada em camadas, para o render animar como no kit (a régua desce, as linhas sobem). */
class TarjaArt(
    val veil: Bitmap,
    /** onde o véu fica, em pixels da saída */
    val veilRect: RectF,
    val rule: RectF,
    val lines: List<TarjaLine>,
)

/** Uma linha da tarja: o bitmap e a caixa dela (que também é o recorte da animação). */
class TarjaLine(val bmp: Bitmap, val x: Float, val y: Float)

/** Os desenhos que vão por cima do vídeo: telas, tarjas e a logo. */
class Overlays(private val context: Context) {
    private val bold: Typeface = font(700)
    private val regular: Typeface = font(400)
    val uploadDir = File(context.filesDir, "fundos").apply { mkdirs() }

    private fun font(weight: Int): Typeface = try {
        Typeface.Builder(context.assets, "fonts/Archivo.ttf").setFontVariationSettings("'wght' $weight").build()
    } catch (e: Exception) {
        Logs.w("Fonte Archivo $weight: ${e.message}"); if (weight >= 600) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
    }

    fun asset(path: String): Bitmap? = try {
        context.assets.open(path).use { BitmapFactory.decodeStream(it) }
    } catch (e: Exception) { Logs.w("Sem o asset $path"); null }

    /** Os fundos disponíveis: os que vêm com o app e os enviados pelo estúdio. */
    @Volatile var uploaded: List<Background> = emptyList()
    fun backgrounds(): List<Background> = BUILTIN_BACKGROUNDS + uploaded
    private fun bg(id: String): Background = backgrounds().firstOrNull { it.id == id } ?: BUILTIN_BACKGROUNDS.first()
    private val ceu get() = BUILTIN_BACKGROUNDS.first { it.id == "ceu" }
    private val preto get() = BUILTIN_BACKGROUNDS.first { it.id == "preto" }

    /** Uma imagem de verdade por trás (papel de parede ou enviada), e não o céu ou o preto. */
    fun isPicture(b: Background) = b.kind == "imagem" || b.kind == "papel"
    fun hasPicture(id: String) = isPicture(bg(id))

    /**
     * O fundo das telas de espera em vídeo: a imagem escurecida o bastante
     * para o texto claro do kit ler bem (as claras escurecem mais).
     */
    fun underlay(id: String, w: Int, h: Int): Bitmap {
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        drawBackground(c, bg(id), w, h)
        veil(c, bmp, w, h)
        return bmp
    }

    /** Um véu Void por cima, na medida da claridade da imagem (a média fica perto de 16%). */
    private fun veil(c: Canvas, bmp: Bitmap, w: Int, h: Int) {
        val small = Bitmap.createScaledBitmap(bmp, 32, 18, true)
        var sum = 0.0
        for (y in 0 until small.height) for (x in 0 until small.width) {
            val p = small.getPixel(x, y)
            sum += (0.2126 * Color.red(p) + 0.7152 * Color.green(p) + 0.0722 * Color.blue(p)) / 255.0
        }
        small.recycle()
        val mean = (sum / (32 * 18)).toFloat().coerceAtLeast(0.01f)
        val a = (1f - 0.16f / mean).coerceIn(0.45f, 0.86f)
        c.drawRect(0f, 0f, w.toFloat(), h.toFloat(), Paint().apply { color = Brand.VOID; alpha = (a * 255).toInt() })
    }

    /** Desenha um fundo, do tamanho todo. */
    fun drawBackground(c: Canvas, b: Background, w: Int, h: Int) {
        c.drawColor(Brand.VOID)
        when {
            b.kind == "imagem" -> {
                val bmp = b.file?.let { f -> try { BitmapFactory.decodeFile(File(uploadDir, f).path) } catch (_: Exception) { null } } ?: return
                val s = maxOf(w.toFloat() / bmp.width, h.toFloat() / bmp.height)
                val dw = bmp.width * s; val dh = bmp.height * s
                c.drawBitmap(bmp, null, RectF((w - dw) / 2, (h - dh) / 2, (w + dw) / 2, (h + dh) / 2), Paint(Paint.FILTER_BITMAP_FLAG))
                bmp.recycle()
            }
            b.kind == "papel" -> {
                val bmp = asset("papeis/${b.style}-${if (h > w) "9x16" else "16x9"}.jpg") ?: return
                val s = maxOf(w.toFloat() / bmp.width, h.toFloat() / bmp.height)
                val dw = bmp.width * s; val dh = bmp.height * s
                c.drawBitmap(bmp, null, RectF((w - dw) / 2, (h - dh) / 2, (w + dw) / 2, (h + dh) / 2), Paint(Paint.FILTER_BITMAP_FLAG))
                bmp.recycle()
            }
            b.style == "ceu" -> sky(c, w, h)
        }
    }

    /** O céu da tela de espera: 26 pontos com a mesma semente do kit, um em sete em Synapse. */
    private fun sky(c: Canvas, w: Int, h: Int) {
        val u = minOf(w, h) / 100f
        var seed = 7L
        fun rnd(): Float { seed = (seed * 1664525 + 1013904223) and 0xffffffffL; return seed / 4294967296f }
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        for (i in 0 until 26) {
            val x = rnd() * w; val y = rnd() * h; rnd()
            p.color = if (i % 7 == 0) Brand.SYNAPSE else Brand.INK
            p.alpha = 90
            c.drawCircle(x, y, 0.17f * u, p)
        }
    }

    /** A tela inteira (do tamanho da saída), opaca. As telas de espera em vídeo caem aqui só se o vídeo falhar. */
    fun cover(spec: CoverSpec, w: Int, h: Int): Bitmap {
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val b = bg(spec.background)
        when (spec.kind) {
            "preto" -> c.drawColor(Color.BLACK)
            "fundo" -> drawBackground(c, b, w, h)
            "abertura" -> abertura(c, spec, b, w, h)
            else -> {
                val (t, s) = ESPERA[spec.kind]?.let { it[spec.lang] ?: it.getValue("pt") } ?: ("" to "")
                drawBackground(c, if (isPicture(b)) b else ceu, w, h)
                if (isPicture(b)) veil(c, bmp, w, h)
                espera(c, spec.title.ifBlank { t }, if (spec.kind == "texto") spec.subtitle else spec.subtitle.ifBlank { s }, w, h)
            }
        }
        return bmp
    }

    private fun layout(text: String, p: TextPaint, width: Int, align: Layout.Alignment, spacing: Float = 1f): StaticLayout =
        StaticLayout.Builder.obtain(text, 0, text.length, p, maxOf(1, width)).setAlignment(align).setLineSpacing(0f, spacing).setIncludePad(false).build()

    /**
     * A tela de espera parada (texto livre), com as medidas do kit: a marca,
     * o filete Synapse, o título, a frase, a malha 3×3 e o endereço embaixo.
     */
    private fun espera(c: Canvas, title: String, sub: String, w: Int, h: Int) {
        val u = minOf(w, h) / 100f
        val logo = asset("logos/imagotipo-branco.png")
        val lw = minOf(46f * u, w * 0.56f); val lh = logo?.let { lw * it.height / it.width } ?: 0f
        val tp = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { color = Brand.INK; typeface = bold; textSize = 4.6f * u; letterSpacing = -0.02f }
        val sp = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { color = Brand.NEVOA; typeface = regular; textSize = 2.3f * u }
        val tl = layout(title, tp, (w * 0.8f).toInt(), Layout.Alignment.ALIGN_CENTER, 1.05f)
        val sl = sub.takeIf { it.isNotBlank() }?.let { layout(it, sp, (60f * u).toInt(), Layout.Alignment.ALIGN_CENTER, 1.4f) }
        val gap = 5.5f * u; val filH = 0.28f * u; val grid = 5f * u
        val msgH = tl.height + (sl?.let { 1.6f * u + it.height } ?: 0f)
        val total = lh + gap + filH + gap + msgH + gap + grid
        var y = (h - total) / 2f
        logo?.let { c.drawBitmap(it, null, RectF((w - lw) / 2, y, (w + lw) / 2, y + lh), Paint(Paint.FILTER_BITMAP_FLAG)); it.recycle() }
        y += lh + gap
        c.drawRect(w / 2f - 3f * u, y, w / 2f + 3f * u, y + filH, Paint().apply { color = Brand.SYNAPSE })
        y += filH + gap
        c.save(); c.translate((w - tl.width) / 2f, y); tl.draw(c); c.restore()
        y += tl.height
        sl?.let { y += 1.6f * u; c.save(); c.translate((w - it.width) / 2f, y); it.draw(c); c.restore(); y += it.height }
        y += gap
        // a malha de squircles, com o do meio aceso
        val cell = (grid - 2 * 0.7f * u) / 3f
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        for (i in 0 until 9) {
            val cx = w / 2f - grid / 2f + (i % 3) * (cell + 0.7f * u)
            val cy = y + (i / 3) * (cell + 0.7f * u)
            p.color = if (i == 4) Brand.SYNAPSE else Brand.INK
            p.alpha = if (i == 4) 255 else 46
            c.drawRoundRect(RectF(cx, cy, cx + cell, cy + cell), cell * 0.32f, cell * 0.32f, p)
        }
        val fp = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { color = Brand.GRAFITE; typeface = regular; textSize = 1.8f * u; textAlign = Paint.Align.CENTER }
        c.drawText("neurodynamics.dev", w / 2f, h - 4f * u - fp.descent(), fp)
    }

    /** A abertura: cartão de título em tela cheia, com a imagem de fundo (se houver) sob um véu. */
    private fun abertura(c: Canvas, spec: CoverSpec, b: Background, w: Int, h: Int) {
        val u = minOf(w, h) / 100f
        drawBackground(c, if (isPicture(b)) b else preto, w, h)
        c.drawRect(0f, 0f, w.toFloat(), h.toFloat(), Paint().apply {
            shader = LinearGradient(0f, 0f, w.toFloat(), 0f, intArrayOf(Color.argb(235, 5, 8, 7), Color.argb(140, 5, 8, 7), Color.argb(51, 5, 8, 7)),
                floatArrayOf(0f, 0.55f, 1f), Shader.TileMode.CLAMP)
        })
        asset("logos/imagotipo-branco.png")?.let {
            val lw = 26f * u; val lh = lw * it.height / it.width
            c.drawBitmap(it, null, RectF(8f * u, 7f * u, 8f * u + lw, 7f * u + lh), Paint(Paint.FILTER_BITMAP_FLAG)); it.recycle()
        }
        val maxW = minOf(w * 0.8f, 130f * u).toInt()
        val hp = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { color = Brand.INK; typeface = bold; textSize = 10f * u; letterSpacing = -0.04f }
        val sp = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { color = Brand.NEVOA; typeface = regular; textSize = 3f * u }
        val dp = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { color = Brand.GRAFITE; typeface = regular; textSize = 2.2f * u }
        val hl = layout(spec.title, hp, maxW, Layout.Alignment.ALIGN_NORMAL, 0.96f)
        val sl = spec.subtitle.takeIf { it.isNotBlank() }?.let { layout(it, sp, minOf(maxW, (80f * u).toInt()), Layout.Alignment.ALIGN_NORMAL, 1.35f) }
        val dl = spec.extra.takeIf { it.isNotBlank() }?.let { layout(it, dp, maxW, Layout.Alignment.ALIGN_NORMAL) }
        val gap = 3f * u
        val parts = listOfNotNull(hl, sl, dl)
        val total = 0.4f * u + parts.sumOf { (gap + it.height).toDouble() }.toFloat()
        var y = h - 10f * u - total
        c.drawRect(8f * u, y, 17f * u, y + 0.4f * u, Paint().apply { color = Brand.SYNAPSE })
        y += 0.4f * u
        parts.forEach { l -> y += gap; c.save(); c.translate(8f * u, y); l.draw(c); c.restore(); y += l.height }
    }

    /**
     * A tarja aprovada no kit da marca: sem caixa, só o nome grande, o título
     * embaixo, a régua Synapse à esquerda (ou à direita) e uma sombra suave
     * atrás. Escura (texto claro) ou clara (texto escuro). As medidas são as
     * do CSS, em vmin; no 9:16 ela sobe para fugir dos botões das plataformas.
     */
    fun tarja(name: String, role: String, style: LowerThirdStyle, outW: Int, outH: Int): TarjaArt {
        val u = minOf(outW, outH) / 100f
        val right = style.position == "dir" || style.position == "direita"
        val light = style.estilo == "claro"
        val ink = if (light) Brand.TINTA else Brand.INK
        val maxW = minOf(outW * 0.78f, 120f * u) - 3.6f * u
        val np = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = ink; typeface = bold; textSize = 6.4f * u; letterSpacing = -0.03f
            if (!light) setShadowLayer(1.2f * u, 0f, 0.2f * u, Color.argb(89, 0, 0, 0))
        }
        val tp = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { color = ink; typeface = regular; textSize = 2.9f * u }
        val texts = listOf(name to np, role to tp).filter { it.first.isNotBlank() }
        val lineHeights = floatArrayOf(1.02f, 1.2f)
        val shadowPad = if (light) 0f else 1.6f * u
        // cada linha vira um bitmap do tamanho da caixa dela (com folga para a sombra do nome)
        val boxes = texts.mapIndexed { i, (t, p) ->
            val txt = TextUtils.ellipsize(t, p, maxW, TextUtils.TruncateAt.END).toString()
            val fm = p.fontMetrics
            val lh = p.textSize * lineHeights[i]
            val boxH = lh + 0.3f * u
            val tw = p.measureText(txt)
            val pad = if (i == 0) shadowPad else 0f
            val bmp = Bitmap.createBitmap((tw + pad * 2).toInt().coerceAtLeast(1), (boxH + pad * 2).toInt().coerceAtLeast(1), Bitmap.Config.ARGB_8888)
            val baseline = pad + (lh - (fm.descent - fm.ascent)) / 2f - fm.ascent
            Canvas(bmp).drawText(txt, pad, baseline, p)
            Triple(bmp, tw, pad)
        }
        val gap = 1f * u
        val textH = boxes.mapIndexed { i, b -> b.first.height - 2 * b.third + (if (i > 0) gap else 0f) }.sum()
        val padY = 0.8f * u; val padX = 3.6f * u
        val painelH = padY * 2 + textH
        val textW = boxes.maxOfOrNull { it.second } ?: 0f
        val painelW = padX + textW
        val bottom = outH - (if (outH > outW) 22f else 7f) * u
        val top = bottom - painelH
        val left = if (right) outW - 6f * u - painelW else 6f * u
        val rule = if (right) RectF(left + painelW - 0.5f * u, top, left + painelW, bottom) else RectF(left, top, left + 0.5f * u, bottom)
        var y = top + padY
        val lines = boxes.mapIndexed { i, (bmp, tw, pad) ->
            if (i > 0) y += gap
            val x = if (right) left + painelW - padX - tw else left + padX
            val l = TarjaLine(bmp, x - pad, y - pad)
            y += bmp.height - 2 * pad
            l
        }
        // o véu: uma elipse de 110×60 vmin, escura (ou clara), que some nas bordas; em resolução baixa, é só um degradê
        val vw = 110f * u; val vh = 60f * u
        val veilRect = if (right) RectF(left + painelW + 14f * u - vw, bottom + 16f * u - vh, left + painelW + 14f * u, bottom + 16f * u)
            else RectF(left - 14f * u, bottom + 16f * u - vh, left - 14f * u + vw, bottom + 16f * u)
        val bw = 220; val bh = (bw * vh / vw).toInt()
        val veil = Bitmap.createBitmap(bw, bh, Bitmap.Config.ARGB_8888)
        val center = if (light) Color.argb(209, 232, 237, 235) else Color.argb(199, 5, 8, 7)
        val g = RadialGradient(bw / 2f, bh / 2f, bw / 2f, intArrayOf(center, Color.argb(0, Color.red(center), Color.green(center), Color.blue(center))), null, Shader.TileMode.CLAMP)
        g.setLocalMatrix(Matrix().apply { setScale(1f, bh.toFloat() / bw, bw / 2f, bh / 2f) })
        Canvas(veil).drawRect(0f, 0f, bw.toFloat(), bh.toFloat(), Paint().apply { shader = g })
        return TarjaArt(veil, veilRect, rule, lines)
    }
}
