package dev.neurodynamics.broadcaster.vision

import dev.neurodynamics.broadcaster.ptz.Box
import dev.neurodynamics.broadcaster.ptz.smoothBox
import kotlinx.serialization.Serializable
import kotlin.math.hypot

/** Uma detecção crua (uma pessoa num quadro). */
data class Detection(val box: Box, val score: Float)

/** Uma pessoa acompanhada entre quadros, com um número estável. */
@Serializable
data class Person(
    val id: Int,
    val box: Box,
    val score: Float,
    /** visto no último quadro analisado */
    val visible: Boolean,
    /** há quanto tempo (ms) está sendo acompanhada */
    val ageMs: Long,
    /** velocidade horizontal do centro, em quadros por segundo */
    val vx: Float = 0f,
)

/**
 * Liga as detecções de um quadro às do anterior (pela sobreposição ou,
 * sem ela, pela distância dos centros) e dá a cada pessoa um número que
 * dura enquanto ela estiver à vista. Quem some por [lostAfterMs] sai da lista.
 */
class Tracker(
    private val lostAfterMs: Long = 1500,
    private val smoothing: Float = 0.55f,
) {
    private class Track(var id: Int, var box: Box, var score: Float, val bornMs: Long, var seenMs: Long, var vx: Float)

    private val tracks = mutableListOf<Track>()
    private var nextId = 1

    fun reset() { tracks.clear() }

    fun update(dets: List<Detection>, nowMs: Long): List<Person> {
        val free = dets.toMutableList()
        // Casa primeiro os pares mais sobrepostos
        val pairs = mutableListOf<Triple<Track, Detection, Float>>()
        for (t in tracks) for (d in free) {
            val iou = t.box.iou(d.box)
            val dist = hypot(t.box.cx - d.box.cx, t.box.cy - d.box.cy)
            val near = dist < 0.6f * maxOf(t.box.w, d.box.w, 0.08f)
            val score = if (iou > 0.15f) 1f + iou else if (near) 1f - dist else -1f
            if (score > 0f) pairs += Triple(t, d, score)
        }
        pairs.sortByDescending { it.third }
        val usedT = HashSet<Track>(); val usedD = HashSet<Detection>()
        for ((t, d, _) in pairs) {
            if (t in usedT || d in usedD) continue
            usedT += t; usedD += d
            val dt = ((nowMs - t.seenMs).coerceAtLeast(1)) / 1000f
            val nb = smoothBox(t.box, d.box, smoothing)
            t.vx = t.vx * 0.6f + ((nb.cx - t.box.cx) / dt) * 0.4f
            t.box = nb; t.score = d.score; t.seenMs = nowMs
        }
        free.removeAll(usedD)
        for (d in free) tracks += Track(nextId++, d.box, d.score, nowMs, nowMs, 0f)
        tracks.removeAll { nowMs - it.seenMs > lostAfterMs }
        return tracks.map {
            Person(it.id, it.box, it.score, it.seenMs == nowMs, nowMs - it.bornMs, it.vx)
        }
    }
}
