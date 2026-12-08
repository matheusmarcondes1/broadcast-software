package dev.neurodynamics.broadcaster.vision

import kotlin.math.abs

/**
 * Percebe a troca de slide na área da tela: compara uma grade pequena de
 * brilho da área com a última imagem estável, ignorando as células cobertas
 * por gente (o palestrante passando na frente não conta). Uma troca é uma
 * mudança grande que depois fica parada.
 */
class SlideWatcher(
    private val threshold: Float = 0.06f,
    private val minVisible: Float = 0.4f,
    private val settleFrames: Int = 3,
) {
    private var reference: FloatArray? = null
    private var last: FloatArray? = null
    private var changedFrames = 0
    private var stableFrames = 0

    fun reset() { reference = null; last = null; changedFrames = 0; stableFrames = 0 }

    /** [gray]: brilho 0..1 de cada célula; [masked]: células cobertas por pessoas. Devolve true na troca. */
    fun update(gray: FloatArray, masked: BooleanArray): Boolean {
        val ref = reference
        val prev = last
        last = gray.copyOf()
        if (ref == null || ref.size != gray.size) { reference = gray.copyOf(); return false }
        var n = 0; var diffRef = 0f; var diffPrev = 0f
        for (i in gray.indices) {
            if (masked[i]) continue
            n++
            diffRef += abs(gray[i] - ref[i])
            if (prev != null && prev.size == gray.size) diffPrev += abs(gray[i] - prev[i])
        }
        if (n < gray.size * minVisible) return false
        diffRef /= n; diffPrev /= n
        val moving = diffPrev > threshold * 0.5f
        if (diffRef > threshold) changedFrames++ else changedFrames = 0
        if (moving) stableFrames = 0 else stableFrames++
        if (changedFrames >= 1 && stableFrames >= settleFrames) {
            reference = gray.copyOf(); changedFrames = 0
            return true
        }
        // Mudanças lentas (luz da sala): a referência acompanha devagar
        if (!moving && diffRef < threshold * 0.5f) for (i in gray.indices) if (!masked[i]) ref[i] = ref[i] * 0.95f + gray[i] * 0.05f
        return false
    }
}
