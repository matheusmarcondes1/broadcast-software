package dev.neurodynamics.broadcaster.vision

import android.graphics.Bitmap
import dev.neurodynamics.broadcaster.ptz.Box
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer

/**
 * O que roda a cada quadro de análise: acha as pessoas, dá número a elas,
 * percebe a troca de slide na área da tela e, de vez em quando, faz um JPEG
 * da câmera inteira para o mapa do controle remoto.
 */
class Analyzer(private val detector: PersonDetector) {
    private val tracker = Tracker()
    private val slides = SlideWatcher()
    private var bitmap: Bitmap? = null
    private var lastJpegMs = 0L

    @Volatile var tracking = true
    @Volatile var watchSlides = false
    @Volatile var board: Box = Box(0f, 0f, 1f, 1f)
    /** Intervalo do JPEG da câmera inteira; 0 desliga. */
    @Volatile var fullJpegIntervalMs = 0L

    var onPeople: ((List<Person>, Long) -> Unit)? = null
    var onSlideChange: ((Long) -> Unit)? = null
    var onFullJpeg: ((ByteArray) -> Unit)? = null

    fun process(rgba: ByteBuffer, w: Int, h: Int, nowMs: Long) {
        var bmp = bitmap
        if (bmp == null || bmp.width != w || bmp.height != h) { bmp?.recycle(); bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888); bitmap = bmp }
        rgba.rewind()
        bmp!!.copyPixelsFromBuffer(rgba)

        val people = if (tracking && detector.available) tracker.update(detector.detect(bmp), nowMs) else { tracker.reset(); emptyList() }
        onPeople?.invoke(people, nowMs)

        if (watchSlides) {
            val (gray, mask) = boardGrid(rgba, w, h, board, people)
            if (slides.update(gray, mask)) onSlideChange?.invoke(nowMs)
        } else slides.reset()

        val iv = fullJpegIntervalMs
        val cb = onFullJpeg
        if (cb != null && iv > 0 && nowMs - lastJpegMs >= iv) {
            lastJpegMs = nowMs
            val out = ByteArrayOutputStream(32 * 1024)
            bmp.compress(Bitmap.CompressFormat.JPEG, 62, out)
            cb(out.toByteArray())
        }
    }

    /** O brilho médio numa grade de 32×18 células dentro da área da tela, e quais estão cobertas por gente. */
    private fun boardGrid(rgba: ByteBuffer, w: Int, h: Int, b: Box, people: List<Person>): Pair<FloatArray, BooleanArray> {
        val gw = 32; val gh = 18
        val gray = FloatArray(gw * gh); val mask = BooleanArray(gw * gh)
        val x0 = (b.x * w).toInt().coerceIn(0, w - 1); val y0 = (b.y * h).toInt().coerceIn(0, h - 1)
        val bw = (b.w * w).toInt().coerceIn(1, w - x0); val bh = (b.h * h).toInt().coerceIn(1, h - y0)
        val bodies = people.filter { it.visible }.map { it.box.expand(0.1f) }
        for (gy in 0 until gh) for (gx in 0 until gw) {
            val cx0 = x0 + gx * bw / gw; val cx1 = maxOf(cx0 + 1, x0 + (gx + 1) * bw / gw)
            val cy0 = y0 + gy * bh / gh; val cy1 = maxOf(cy0 + 1, y0 + (gy + 1) * bh / gh)
            var sum = 0f; var n = 0
            var yy = cy0
            while (yy < cy1) {
                var xx = cx0
                while (xx < cx1) {
                    val i = (yy * w + xx) * 4
                    val r = rgba.get(i).toInt() and 0xff; val g = rgba.get(i + 1).toInt() and 0xff; val bl = rgba.get(i + 2).toInt() and 0xff
                    sum += (0.299f * r + 0.587f * g + 0.114f * bl) / 255f; n++
                    xx += 2
                }
                yy += 2
            }
            val k = gy * gw + gx
            gray[k] = if (n > 0) sum / n else 0f
            val cell = Box(cx0.toFloat() / w, cy0.toFloat() / h, (cx1 - cx0).toFloat() / w, (cy1 - cy0).toFloat() / h)
            mask[k] = bodies.any { cell.coveredBy(it) > 0.3f }
        }
        return gray to mask
    }
}
