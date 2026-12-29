package dev.neurodynamics.broadcaster.video

import dev.neurodynamics.broadcaster.ptz.Box
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

/** As cores da linha: o fundo, os círculos (e a logo) e o texto. O id é o do fundo, nas configurações. */
enum class CorLinha(val id: String, val nome: String, val base: Int, val ponto: Int, val tinta: Int) {
    VERDE("linha-verde", "Linha verde", 0xFF00594F.toInt(), 0xFFFFFFFF.toInt(), 0xFFFFFFFF.toInt()),
    PRETA("linha-preta", "Linha preta", 0xFF050807.toInt(), 0xFFFFFFFF.toInt(), 0xFFFFFFFF.toInt()),
    BRANCA("linha-branca", "Linha branca", 0xFFFFFFFF.toInt(), 0xFF00594F.toInt(), 0xFF0B1210.toInt());

    companion object { fun de(id: String): CorLinha? = entries.firstOrNull { it.id == id } }
}

/** Uma mancha de cor do fundo, em fração da tela: o centro, os raios, a cor e a força no meio dela. */
class Mancha(val x: Float, val y: Float, val rx: Float, val ry: Float, val cor: Int, val forca: Float)

/**
 * A linha de círculos parada, com a luz passando: o fundo animado das telas.
 * A mesma conta de scripts/sting/linha/linha.js, no brand (LinhaTest confere).
 * Os círculos não saem do lugar: crescem e diminuem em toda a tela, e perto
 * da logo ou do texto ([zonas], em pixels) se aquietam. O laço dura 10 s e
 * fecha sem emenda. Só a conta mora aqui: quem desenha é o render (na GPU) e
 * o Overlays (nas miniaturas).
 */
class Linha(w: Int, h: Int, zonas: List<Box> = emptyList(), centro: Float? = null, semente: Int = 1) {
    private val passo = PASSO * sqrt(w.toDouble() * h)
    private val colunas = casas(w)
    /** quantos círculos há na tela */
    val quantos = colunas * casas(h)

    // o que não muda com o tempo, por círculo
    private val px = FloatArray(quantos)
    private val py = FloatArray(quantos)
    private val u = FloatArray(quantos)
    private val corpo = FloatArray(quantos)
    private val brilho = FloatArray(quantos)
    private val base = FloatArray(quantos)
    private val solto = FloatArray(quantos)
    private val fases = Array(ONDAS.size) { DoubleArray(quantos) }

    init {
        val lado = sqrt(w.toDouble() * h)
        val s = semente * 7.3
        val alto = h > w * 1.1
        val c0 = centro?.toDouble() ?: if (alto) 0.62 else 0.66
        for (i in 0 until quantos) {
            val x = (i % colunas + 0.5) * passo
            val y = (i / colunas + 0.5) * passo
            val un = x / w
            val c = c0 + (if (alto) 0.10 else 0.16) * sin(un * 5.2 + s) + 0.05 * sin(un * 11 + s * 2.1)
            val larga = (if (alto) 0.13 else 0.2) + (if (alto) 0.07 else 0.12) * sin(un * 3 + s)
            val k = max(0.0, 1 - abs(y / h - c) / larga)
            val longe = zonas.minOfOrNull { z -> hypot(max(0.0, max(z.x - x, x - z.right)), max(0.0, max(z.y - y, y - z.bottom))) }
            val calma = if (longe == null) 1.0 else 0.12 + 0.88 * suave(longe / (passo * 4.5))
            px[i] = x.toFloat(); py[i] = y.toFloat(); u[i] = un.toFloat()
            corpo[i] = (k.pow(1.6) * 0.42).toFloat()
            brilho[i] = (0.66 * k.pow(0.8)).toFloat()
            base[i] = (0.10 + 0.24 * k).toFloat()
            solto[i] = ((1 - min(1.0, k * 1.6)) * calma).toFloat()
            ONDAS.forEachIndexed { e, o -> fases[e][i] = 2 * PI * (o.a * x / lado + o.b * y / lado) + s + e * 2.1 }
        }
    }

    private fun casas(l: Int): Int { var n = 0; while ((n + 0.5) * passo < l) n++; return n }

    /** Os círculos no instante [t] (s): x, y, raio e opacidade de cada um, seguidos, em [out]. */
    fun pontos(t: Double, out: FloatArray) {
        val frente = (t / 5 % 1.0) * PASSA
        val q = t / LACO % 1.0
        for (i in 0 until quantos) {
            // a luz: frente redonda e cauda longa, duas passagens por laço
            var l = 0.0
            for (j in -1..3) {
                val d = u[i] - (frente + j * PASSA - 0.35)
                val z = d / (if (d > 0) 0.045 else 0.26)
                if (z * z < 16) l += exp(-z * z)
            }
            var v = 0.0
            ONDAS.forEachIndexed { e, o -> v += o.peso * sin(fases[e][i] - 2 * PI * o.voltas * q) }
            val n = suave(0.5 + v * 0.62)
            out[i * 4] = px[i]
            out[i * 4 + 1] = py[i]
            out[i * 4 + 2] = ((corpo[i] * (0.70 + 0.34 * n) + 0.045 + 0.185 * n * sqrt(n) * solto[i]) * passo).toFloat()
            out[i * 4 + 3] = min(1.0, base[i] + brilho[i] * min(1.0, l) + 0.17 * n * solto[i]).toFloat()
        }
    }

    /** voltas por tela na horizontal e na vertical, voltas por laço e o peso */
    private class Onda(val a: Double, val b: Double, val voltas: Int, val peso: Double)

    companion object {
        /** segundos de um laço */
        const val LACO = 10.0
        private const val PASSO = 0.0245
        private const val PASSA = 0.85
        private val ONDAS = arrayOf(Onda(1.15, 0.55, 2, 0.46), Onda(0.70, -1.05, 1, 0.30), Onda(2.10, 0.80, 3, 0.24))

        private fun suave(x: Double): Double { val c = x.coerceIn(0.0, 1.0); return c * c * (3 - 2 * c) }

        /** As manchas do fundo no instante [t] (s). Na verde ficam paradas; na preta passeiam devagar; a branca não tem. */
        fun manchas(cor: CorLinha, t: Double): List<Mancha> {
            fun m(x: Double, y: Double, rx: Double, ry: Double, c: Long, f: Double) = Mancha(x.toFloat(), y.toFloat(), rx.toFloat(), ry.toFloat(), c.toInt(), f.toFloat())
            val q = t / LACO % 1.0
            fun c(n: Int, f: Double) = cos(2 * PI * (n * q + f))
            return when (cor) {
                CorLinha.BRANCA -> emptyList()
                CorLinha.VERDE -> listOf(m(0.0, 1.0, 0.648, 0.504, 0xFF00352F, 1.0), m(0.92, 0.0, 0.665, 0.49, 0xFF2C9384, 0.62))
                CorLinha.PRETA -> {
                    val a = 1 + 0.12 * c(1, 0.30); val b = 1 + 0.14 * c(1, 0.75)
                    listOf(
                        m(0.16 + 0.26 * c(1, 0.50), 0.90 + 0.16 * c(1, 0.25) + 0.05 * c(2, 0.1), 0.65 * a, 0.50 * a, 0xFF00352F, 1.0),
                        m(0.74 + 0.24 * c(1, 0.05), 0.10 + 0.20 * c(1, 0.80) + 0.05 * c(2, 0.6), 0.66 * b, 0.49 * b, 0xFF00594F, 0.8),
                    )
                }
            }
        }
    }
}
