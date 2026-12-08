package dev.neurodynamics.broadcaster.video

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Typeface
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import dev.neurodynamics.broadcaster.core.Logs
import kotlinx.serialization.Serializable

/** As cores da marca usadas no vídeo (chapadas, sem degradê). */
object Brand {
    val CORTEX = Color.parseColor("#00594F")
    val CORTEX_DARK = Color.parseColor("#00352F")
    val CORTEX_LIGHT = Color.parseColor("#E3EFEC")
    val ACCENT = Color.parseColor("#CEDC00")
    val SULCO = Color.parseColor("#0B1210")
    val MEDULA = Color.parseColor("#F7F4EE")
}

/**
 * O que cobre a câmera. [kind]: wallpaper, voltamos, comeca, intervalo,
 * encerramento, texto, logo (a logo passando sobre o fundo) ou preto.
 */
@Serializable
data class CoverSpec(
    val kind: String,
    val title: String = "",
    val subtitle: String = "",
    val wallpaper: String = "canelado-synapse",
    /** "wallpaper" (com véu chapado) ou "cor" (Cortex) */
    val background: String = "wallpaper",
)

/** Os desenhos que vão por cima do vídeo: telas de descanso, tarjas e a logo. */
class Overlays(private val context: Context) {
    private val display: Typeface = font("fonts/Archivo.ttf", 620)
    private val body: Typeface = font("fonts/InstrumentSans.ttf", 450)
    private val bodyStrong: Typeface = font("fonts/InstrumentSans.ttf", 600)

    private fun font(path: String, weight: Int): Typeface = try {
        Typeface.Builder(context.assets, path).setFontVariationSettings("'wght' $weight").build()
    } catch (e: Exception) {
        Logs.w("Fonte $path: ${e.message}"); Typeface.DEFAULT_BOLD
    }

    fun wallpapers(): List<String> = try {
        context.assets.list("wallpapers")!!.filter { it.endsWith("-16x9.jpg") }.map { it.removeSuffix("-16x9.jpg") }.sorted()
    } catch (_: Exception) { emptyList() }

    fun asset(path: String): Bitmap? = try {
        context.assets.open(path).use { BitmapFactory.decodeStream(it) }
    } catch (e: Exception) { Logs.w("Sem o asset $path"); null }

    private fun wallpaper(slug: String, w: Int, h: Int): Bitmap? {
        val suffix = if (h > w) "9x16" else "16x9"
        return asset("wallpapers/$slug-$suffix.jpg") ?: asset("wallpapers/canelado-synapse-$suffix.jpg")
    }

    /** Desenha o fundo: o papel de parede inteiro, cobrindo, ou a cor Cortex. */
    private fun background(c: Canvas, spec: CoverSpec, w: Int, h: Int, veil: Boolean) {
        if (spec.background == "cor") { c.drawColor(Brand.CORTEX_DARK); return }
        val wp = wallpaper(spec.wallpaper, w, h)
        if (wp == null) { c.drawColor(Brand.CORTEX_DARK); return }
        val s = maxOf(w.toFloat() / wp.width, h.toFloat() / wp.height)
        val dw = wp.width * s; val dh = wp.height * s
        c.drawBitmap(wp, null, RectF((w - dw) / 2, (h - dh) / 2, (w + dw) / 2, (h + dh) / 2), Paint(Paint.FILTER_BITMAP_FLAG))
        wp.recycle()
        // véu uniforme para o texto ler bem (nunca degradê)
        if (veil) c.drawColor(Color.argb(150, 0x0B, 0x12, 0x10))
    }

    /** A tela inteira (do tamanho da saída), opaca. */
    fun cover(spec: CoverSpec, w: Int, h: Int): Bitmap {
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        when (spec.kind) {
            "preto" -> c.drawColor(Color.BLACK)
            "wallpaper", "logo" -> background(c, spec, w, h, veil = false)
            else -> {
                background(c, spec, w, h, veil = true)
                card(c, spec, w, h)
            }
        }
        return bmp
    }

    private fun card(c: Canvas, spec: CoverSpec, w: Int, h: Int) {
        val portrait = h > w
        val unit = (if (portrait) w else h) / 1080f
        val margin = (if (portrait) 90f else 150f) * unit
        val maxW = (w - margin * 2).toInt()
        // traço de destaque
        val accent = Paint().apply { color = Brand.ACCENT }
        val title = spec.title.ifBlank { "" }
        val tp = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE; typeface = display; textSize = (if (portrait) 104f else 118f) * unit; letterSpacing = -0.01f }
        val sp = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { color = Brand.CORTEX_LIGHT; typeface = body; textSize = (if (portrait) 46f else 50f) * unit }
        val tl = StaticLayout.Builder.obtain(title, 0, title.length, tp, maxW).setAlignment(Layout.Alignment.ALIGN_NORMAL).setLineSpacing(0f, 1.02f).build()
        val sl = if (spec.subtitle.isNotBlank()) StaticLayout.Builder.obtain(spec.subtitle, 0, spec.subtitle.length, sp, maxW).setLineSpacing(0f, 1.15f).build() else null
        val gap = 34f * unit
        val bar = 10f * unit
        val total = bar + gap + tl.height + (sl?.let { gap + it.height } ?: 0f)
        var y = (h - total) / 2f
        c.drawRect(margin, y, margin + 120f * unit, y + bar, accent)
        y += bar + gap
        c.save(); c.translate(margin, y); tl.draw(c); c.restore()
        y += tl.height
        if (sl != null) { y += gap; c.save(); c.translate(margin, y); sl.draw(c); c.restore() }
        // a assinatura da marca embaixo
        asset("logos/imagotipo-branco.png")?.let { logo ->
            val lw = (if (portrait) 380f else 330f) * unit
            val lh = lw * logo.height / logo.width
            val lx = margin; val ly = h - margin * (if (portrait) 1.2f else 0.75f) - lh
            c.drawBitmap(logo, null, RectF(lx, ly, lx + lw, ly + lh), Paint(Paint.FILTER_BITMAP_FLAG))
            logo.recycle()
        }
    }

    /** A tarja de nome (terço inferior), do tamanho exato do desenho. */
    fun lowerThird(name: String, role: String, outW: Int, outH: Int): Bitmap {
        val unit = minOf(outW, outH) / 1080f
        val np = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE; typeface = display; textSize = 54f * unit }
        val rp = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { color = Brand.CORTEX_LIGHT; typeface = body; textSize = 34f * unit }
        val padX = 36f * unit; val padY = 24f * unit; val bar = 10f * unit
        val maxText = outW * 0.8f
        val nw = minOf(np.measureText(name), maxText)
        val rw = if (role.isBlank()) 0f else minOf(rp.measureText(role), maxText)
        val textW = maxOf(nw, rw)
        val nh = np.fontMetrics.let { it.descent - it.ascent }
        val rh = if (role.isBlank()) 0f else rp.fontMetrics.let { it.descent - it.ascent } + 6f * unit
        val bw = (bar + padX * 2 + textW).toInt(); val bh = (padY * 2 + nh + rh).toInt()
        val bmp = Bitmap.createBitmap(bw, bh, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.drawRect(0f, 0f, bw.toFloat(), bh.toFloat(), Paint().apply { color = Brand.CORTEX_DARK })
        c.drawRect(0f, 0f, bar, bh.toFloat(), Paint().apply { color = Brand.ACCENT })
        val x = bar + padX
        c.drawText(ellipsize(name, np, maxText), x, padY - np.fontMetrics.ascent, np)
        if (role.isNotBlank()) c.drawText(ellipsize(role, rp, maxText), x, padY + nh + 6f * unit - rp.fontMetrics.ascent, rp)
        return bmp
    }

    private fun ellipsize(s: String, p: TextPaint, max: Float): String =
        android.text.TextUtils.ellipsize(s, p, max, android.text.TextUtils.TruncateAt.END).toString()

    /** Um texto curto (aviso) para o canto, ex.: "AO VIVO". */
    fun badge(text: String, unit: Float): Bitmap {
        val p = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { color = Brand.SULCO; typeface = bodyStrong; textSize = 30f * unit; letterSpacing = 0.08f }
        val pad = 18f * unit
        val w = (p.measureText(text) + pad * 2).toInt(); val h = (p.fontMetrics.let { it.descent - it.ascent } + pad).toInt()
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.drawRect(Rect(0, 0, w, h), Paint().apply { color = Brand.ACCENT })
        c.drawText(text, pad, pad / 2 - p.fontMetrics.ascent, p)
        return bmp
    }
}
