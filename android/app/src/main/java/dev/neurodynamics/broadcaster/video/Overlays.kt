package dev.neurodynamics.broadcaster.video

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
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
import kotlin.math.PI
import kotlin.math.sin

/** As famílias de cor da marca (tokens.css do repositório brand): light, medium, primary, dark. */
object Brand {
    class Family(val light: Int, val medium: Int, val primary: Int, val dark: Int)
    private fun f(l: String, m: String, p: String, d: String) = Family(Color.parseColor(l), Color.parseColor(m), Color.parseColor(p), Color.parseColor(d))

    val families: Map<String, Family> = mapOf(
        "cortex" to f("#E3EFEC", "#A9CCC4", "#00594F", "#00352F"),
        "sulco" to f("#616C68", "#1D1D1F", "#0B1210", "#050807"),
        "pia" to f("#E8EDEB", "#C4CCC9", "#9AA5A1", "#2E3533"),
        "medula" to f("#F7F4EE", "#E6DFD3", "#C9BFAF", "#4A453E"),
        "ion" to f("#D9F7F2", "#93E8DB", "#5BBFB0", "#0B4F48"),
        "neuron" to f("#E4F2E3", "#B3D9B0", "#5AA65E", "#1F4A22"),
        "glia" to f("#E9EFEA", "#C3D3C7", "#8AA894", "#2E4636"),
        "retina" to f("#E0E6FC", "#A9B9F6", "#3456E3", "#142A75"),
        "nexo" to f("#E7E5FA", "#BAB4F0", "#5A4ED4", "#251C66"),
        "dendrito" to f("#EEE8FE", "#CDBEFC", "#A78BFA", "#3B2378"),
        "lumen" to f("#FFF9D6", "#FFEE8A", "#FFD91A", "#594A00"),
        "ritmo" to f("#FFEDE0", "#FFCBA6", "#FF9B5E", "#6B2E08"),
        "impulso" to f("#FFE4E6", "#FFAEB5", "#FF4F61", "#6E0A1A"),
        "plexo" to f("#FFE6F0", "#FFB9D3", "#FF70A6", "#6B0F38"),
        "iris" to f("#F8E7FC", "#EBBAF5", "#D676EB", "#4E0F5E"),
    )
    fun family(id: String): Family = families[id] ?: families.getValue("cortex")

    val SYNAPSE = Color.parseColor("#CEDC00")
    val VOID = Color.parseColor("#050807")
    val PAINEL = Color.parseColor("#0B1210")
    val INK = Color.parseColor("#E8EDEB")
    val NEVOA = Color.parseColor("#9AA5A1")
}

/** Os fundos que vêm com o app: gerados no celular, sem logo e sem foto. */
val BUILTIN_BACKGROUNDS = listOf(
    Background("sinapse", "Sinapse", style = "campo", family = "cortex"),
    Background("grade", "Grade", style = "grade", family = "cortex"),
    Background("retina", "Retina", style = "ondas", family = "retina"),
    Background("nexo", "Nexo", style = "orbita", family = "nexo"),
    Background("ritmo", "Ritmo", style = "faixas", family = "ritmo"),
    Background("ion", "Íon", style = "ondas", family = "ion"),
    Background("iris", "Íris", style = "orbita", family = "iris"),
    Background("void", "Void", style = "chapado", family = "sulco"),
    Background("medula", "Medula", style = "chapado", family = "medula"),
)

/**
 * O que cobre a câmera. [kind]: comeca, voltamos, intervalo, encerramento,
 * texto, fundo (só o fundo), logo (a logo passando sobre o fundo) ou preto.
 */
@Serializable
data class CoverSpec(
    val kind: String,
    val title: String = "",
    val subtitle: String = "",
    val background: String = "sinapse",
)

/** Os desenhos que vão por cima do vídeo: telas, tarjas e a logo. */
class Overlays(private val context: Context) {
    private val display: Typeface = font("fonts/Archivo.ttf", 600)
    private val body: Typeface = font("fonts/InstrumentSans.ttf", 450)
    val uploadDir = File(context.filesDir, "fundos").apply { mkdirs() }

    private fun font(path: String, weight: Int): Typeface = try {
        Typeface.Builder(context.assets, path).setFontVariationSettings("'wght' $weight").build()
    } catch (e: Exception) {
        Logs.w("Fonte $path: ${e.message}"); Typeface.DEFAULT_BOLD
    }

    fun asset(path: String): Bitmap? = try {
        context.assets.open(path).use { BitmapFactory.decodeStream(it) }
    } catch (e: Exception) { Logs.w("Sem o asset $path"); null }

    /** Os fundos disponíveis: os que vêm com o app e os enviados pelo estúdio. */
    var uploaded: List<Background> = emptyList()
    fun backgrounds(): List<Background> = BUILTIN_BACKGROUNDS + uploaded
    private fun bg(id: String): Background = backgrounds().firstOrNull { it.id == id } ?: BUILTIN_BACKGROUNDS.first()

    /** O fundo escuro? (o texto por cima é claro) */
    private fun dark(b: Background) = !(b.kind == "gerado" && b.family == "medula")

    /** Desenha um fundo, do tamanho todo. */
    fun drawBackground(c: Canvas, b: Background, w: Int, h: Int) {
        val unit = minOf(w, h) / 1080f
        val fam = Brand.family(b.family)
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        if (b.kind == "imagem") {
            val bmp = b.file?.let { f -> try { BitmapFactory.decodeFile(File(uploadDir, f).path) } catch (_: Exception) { null } }
            if (bmp == null) { c.drawColor(Brand.VOID); return }
            val s = maxOf(w.toFloat() / bmp.width, h.toFloat() / bmp.height)
            val dw = bmp.width * s; val dh = bmp.height * s
            c.drawBitmap(bmp, null, RectF((w - dw) / 2, (h - dh) / 2, (w + dw) / 2, (h + dh) / 2), Paint(Paint.FILTER_BITMAP_FLAG))
            bmp.recycle()
            return
        }
        when (b.style) {
            "campo" -> {
                // o campo da marca: Cortex com dois brilhos de Axon e a grade fina (brilho só no conjunto primário)
                c.drawColor(fam.dark)
                val axon = Brand.family("cortex").primary
                fun glow(cx: Float, cy: Float, r: Float, a: Int) {
                    p.shader = RadialGradient(cx, cy, r, Color.argb(a, Color.red(axon), Color.green(axon), Color.blue(axon)), Color.TRANSPARENT, Shader.TileMode.CLAMP)
                    c.drawCircle(cx, cy, r, p); p.shader = null
                }
                glow(w * 0.82f, h * 0.18f, maxOf(w, h) * 0.55f, 200)
                glow(w * 0.12f, h * 0.95f, maxOf(w, h) * 0.45f, 140)
                grid(c, w, h, 96f * unit, Color.argb(16, 255, 255, 255))
            }
            "grade" -> {
                c.drawColor(Brand.VOID)
                grid(c, w, h, 72f * unit, Color.argb(70, Color.red(fam.primary), Color.green(fam.primary), Color.blue(fam.primary)))
                // marcas pequenas de Synapse em alguns cruzamentos
                p.color = Brand.SYNAPSE
                val step = 72f * unit; val s = 6f * unit
                for ((i, j) in listOf(3 to 2, 11 to 5, 19 to 3, 7 to 9)) {
                    val x = i * step; val y = j * step
                    if (x < w && y < h) c.drawRect(x - s / 2, y - s / 2, x + s / 2, y + s / 2, p)
                }
            }
            "ondas" -> {
                // faixas onduladas chapadas, uma família em quatro tons
                c.drawColor(fam.dark)
                val tones = listOf(fam.primary, fam.medium, fam.light, fam.medium)
                for ((k, tone) in tones.withIndex()) {
                    val base = h * (0.58f + k * 0.11f)
                    val amp = 34f * unit * (1f + k * 0.25f)
                    val path = Path().apply {
                        moveTo(0f, h.toFloat())
                        var x = 0f
                        while (x <= w) { lineTo(x, base + amp * sin((x / w * 2.2f + k * 0.37f) * PI.toFloat())); x += 8f }
                        lineTo(w.toFloat(), h.toFloat()); close()
                    }
                    p.color = tone; p.alpha = if (k == 2) 255 else 255
                    c.drawPath(path, p)
                }
            }
            "orbita" -> {
                // círculos concêntricos à direita, em dois tons (os roxos sempre em mais de um)
                c.drawColor(fam.dark)
                p.style = Paint.Style.STROKE
                val cx = w * 0.78f; val cy = h * 0.52f
                for (k in 1..9) {
                    p.strokeWidth = (if (k % 3 == 0) 5f else 2f) * unit
                    p.color = if (k % 3 == 0) fam.primary else fam.medium
                    p.alpha = if (k % 3 == 0) 255 else 120
                    c.drawCircle(cx, cy, k * 82f * unit, p)
                }
                p.style = Paint.Style.FILL; p.alpha = 255; p.color = fam.primary
                c.drawCircle(cx, cy, 26f * unit, p)
            }
            "faixas" -> {
                c.drawColor(fam.dark)
                val tones = listOf(fam.primary, fam.medium, fam.primary)
                val bw = 120f * unit
                for ((k, tone) in tones.withIndex()) {
                    val x0 = w * 0.55f + k * bw * 1.6f
                    val path = Path().apply { moveTo(x0, h.toFloat()); lineTo(x0 + bw, h.toFloat()); lineTo(x0 + bw + h * 0.6f, 0f); lineTo(x0 + h * 0.6f, 0f); close() }
                    p.color = tone; c.drawPath(path, p)
                }
            }
            else -> c.drawColor(if (b.family == "medula") fam.light else fam.dark)
        }
    }

    private fun grid(c: Canvas, w: Int, h: Int, step: Float, color: Int) {
        val p = Paint().apply { this.color = color; strokeWidth = 1f }
        var x = step; while (x < w) { c.drawLine(x, 0f, x, h.toFloat(), p); x += step }
        var y = step; while (y < h) { c.drawLine(0f, y, w.toFloat(), y, p); y += step }
    }

    /** A tela inteira (do tamanho da saída), opaca. */
    fun cover(spec: CoverSpec, w: Int, h: Int): Bitmap {
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val b = bg(spec.background)
        when (spec.kind) {
            "preto" -> c.drawColor(Color.BLACK)
            "fundo", "logo" -> drawBackground(c, b, w, h)
            else -> {
                drawBackground(c, b, w, h)
                // véu chapado sobre imagens, para o texto ler bem
                if (b.kind == "imagem") c.drawColor(Color.argb(140, 5, 8, 7))
                card(c, spec, w, h, dark(b) || b.kind == "imagem")
            }
        }
        return bmp
    }

    private fun card(c: Canvas, spec: CoverSpec, w: Int, h: Int, darkGround: Boolean) {
        val portrait = h > w
        val unit = (if (portrait) w else h) / 1080f
        val margin = (if (portrait) 96f else 144f) * unit
        val maxW = (if (portrait) w - margin * 2 else w * 0.62f).toInt()
        val ink = if (darkGround) Color.WHITE else Brand.family("sulco").medium
        val soft = if (darkGround) Brand.INK else Brand.family("pia").dark
        val tp = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { color = ink; typeface = display; textSize = (if (portrait) 112f else 124f) * unit; letterSpacing = -0.025f }
        val sp = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { color = soft; typeface = body; textSize = (if (portrait) 46f else 48f) * unit }
        val title = spec.title
        val tl = StaticLayout.Builder.obtain(title, 0, title.length, tp, maxW).setAlignment(Layout.Alignment.ALIGN_NORMAL).setLineSpacing(0f, 1.0f).build()
        val sl = if (spec.subtitle.isNotBlank()) StaticLayout.Builder.obtain(spec.subtitle, 0, spec.subtitle.length, sp, maxW).setLineSpacing(0f, 1.2f).build() else null
        val gap = 36f * unit
        val mark = 18f * unit
        val total = mark + gap + tl.height + (sl?.let { gap * 0.7f + it.height } ?: 0f)
        var y = if (portrait) h * 0.40f - total / 2f else (h - total) / 2f
        // o quadradinho de Synapse que abre os títulos da marca
        c.drawRect(margin, y, margin + mark, y + mark, Paint().apply { color = if (darkGround) Brand.SYNAPSE else Brand.family("cortex").primary })
        y += mark + gap
        c.save(); c.translate(margin, y); tl.draw(c); c.restore()
        y += tl.height
        if (sl != null) { y += gap * 0.7f; c.save(); c.translate(margin, y); sl.draw(c); c.restore() }
        // a assinatura da marca embaixo, pequena
        asset(if (darkGround) "logos/imagotipo-branco.png" else "logos/imagotipo-cortex.png")?.let { logo ->
            val lw = (if (portrait) 300f else 260f) * unit
            val lh = lw * logo.height / logo.width
            val ly = h - margin * (if (portrait) 1.1f else 0.7f) - lh
            c.drawBitmap(logo, null, RectF(margin, ly, margin + lw, ly + lh), Paint(Paint.FILTER_BITMAP_FLAG))
            logo.recycle()
        }
    }

    /** Uma miniatura de uma tela (para o controle mostrar a tela em vez do nome dela). */
    fun thumbnail(spec: CoverSpec, w: Int, h: Int): Bitmap = cover(spec, w, h)

    /**
     * A tarja de nome: uma placa escura com o traço da família, o nome em
     * Archivo e o cargo em Instrument Sans. Do tamanho exato do desenho.
     */
    fun lowerThird(name: String, role: String, style: LowerThirdStyle, outW: Int, outH: Int): Bitmap {
        val unit = minOf(outW, outH) / 1080f
        val fam = Brand.family(style.family)
        val accent = if (style.family == "cortex") Brand.SYNAPSE else fam.primary
        val np = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE; typeface = display; textSize = 50f * unit; letterSpacing = -0.015f }
        val rp = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { color = if (style.family == "cortex") Brand.NEVOA else fam.medium; typeface = body; textSize = 30f * unit }
        val padX = 30f * unit; val padY = 22f * unit; val bar = 6f * unit; val gapBar = 22f * unit
        val maxText = outW * 0.7f
        val nm = TextUtils.ellipsize(name, np, maxText, TextUtils.TruncateAt.END).toString()
        val rl = if (role.isBlank()) "" else TextUtils.ellipsize(role, rp, maxText, TextUtils.TruncateAt.END).toString()
        val textW = maxOf(np.measureText(nm), if (rl.isEmpty()) 0f else rp.measureText(rl))
        val nh = np.fontMetrics.let { it.descent - it.ascent }
        val rh = if (rl.isEmpty()) 0f else rp.fontMetrics.let { it.descent - it.ascent } + 4f * unit
        val bw = (padX + bar + gapBar + textW + padX).toInt(); val bh = (padY * 2 + nh + rh).toInt()
        val bmp = Bitmap.createBitmap(bw, bh, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val r = 16f * unit
        val plate = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(228, 11, 18, 16) }
        c.drawRoundRect(RectF(0f, 0f, bw.toFloat(), bh.toFloat()), r, r, plate)
        val line = Paint(Paint.ANTI_ALIAS_FLAG).apply { this.style = Paint.Style.STROKE; strokeWidth = 1.5f * unit; color = Color.argb(34, 255, 255, 255) }
        c.drawRoundRect(RectF(0.75f * unit, 0.75f * unit, bw - 0.75f * unit, bh - 0.75f * unit), r, r, line)
        val barPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = accent }
        c.drawRoundRect(RectF(padX, padY + 4f * unit, padX + bar, bh - padY - 4f * unit), bar / 2, bar / 2, barPaint)
        val x = padX + bar + gapBar
        c.drawText(nm, x, padY - np.fontMetrics.ascent, np)
        if (rl.isNotEmpty()) c.drawText(rl, x, padY + nh + 4f * unit - rp.fontMetrics.ascent, rp)
        return bmp
    }
}
