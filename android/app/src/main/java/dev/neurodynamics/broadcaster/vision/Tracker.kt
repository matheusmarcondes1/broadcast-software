package dev.neurodynamics.broadcaster.vision

import dev.neurodynamics.broadcaster.ptz.Box
import dev.neurodynamics.broadcaster.ptz.smoothBox
import kotlin.math.abs
import kotlin.math.hypot

/** Uma detecção crua (uma pessoa num quadro). */
data class Detection(val box: Box, val score: Float)

/** Uma pessoa acompanhada entre quadros, com um número estável. */
data class Tracked(
    val id: Int,
    val box: Box,
    val score: Float,
    /** vista no último quadro analisado */
    val visible: Boolean,
    /** há quanto tempo (ms) está sendo acompanhada */
    val ageMs: Long,
)

/**
 * Liga as detecções de um quadro às do anterior (pela sobreposição ou, sem
 * ela, pela distância dos centros) e dá a cada pessoa um número que dura
 * enquanto ela estiver à vista. Quem some por [lostAfterMs] sai da lista.
 */
class Tracker(
    private val lostAfterMs: Long = 2000,
    private val smoothing: Float = 0.55f,
) {
    private class Track(var id: Int, var box: Box, var score: Float, val bornMs: Long, var seenMs: Long)

    private val tracks = mutableListOf<Track>()
    private var nextId = 1

    fun reset() { tracks.clear() }

    fun update(dets: List<Detection>, nowMs: Long): List<Tracked> {
        val free = dets.toMutableList()
        // casa primeiro os pares mais sobrepostos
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
            t.box = smoothBox(t.box, d.box, smoothing); t.score = d.score; t.seenMs = nowMs
        }
        free.removeAll(usedD)
        for (d in free) tracks += Track(nextId++, d.box, d.score, nowMs, nowMs)
        tracks.removeAll { nowMs - it.seenMs > lostAfterMs }
        return tracks.map { Tracked(it.id, it.box, it.score, it.seenMs == nowMs, nowMs - it.bornMs) }
    }
}

/*
 * Quem seguir e para onde olhar. Funções puras: o motor chama a cada quadro
 * analisado, e os testes de unidade conferem as contas.
 */

/** A pessoa para seguir: a escolhida, se ainda está à vista; senão a mais perto da última posição; senão a maior perto do centro. */
fun pickTarget(people: List<Tracked>, currentId: Int?, lastBox: Box?): Tracked? {
    val seen = people.filter { it.visible }
    seen.firstOrNull { it.id == currentId }?.let { return it }
    // a escolhida sumiu há pouco: espera ela voltar em vez de pular para outra
    people.firstOrNull { it.id == currentId }?.let { return it }
    if (seen.isEmpty()) return null
    if (lastBox != null) return seen.minByOrNull { hypot(it.box.cx - lastBox.cx, it.box.cy - lastBox.cy) }
    return seen.maxByOrNull { it.box.area * (1.2f - abs(it.box.cx - 0.5f)) }
}

/** A próxima pessoa da esquerda para a direita (o botão "Trocar a pessoa"). */
fun nextTarget(people: List<Tracked>, currentId: Int?): Tracked? {
    val seen = people.filter { it.visible }.sortedBy { it.box.cx }
    if (seen.isEmpty()) return null
    val i = seen.indexOfFirst { it.id == currentId }
    return seen[(i + 1) % seen.size]
}

/**
 * O centro do recorte que enquadra a pessoa: no meio dela na horizontal e
 * com a cabeça perto do terço de cima do recorte de altura [cropH].
 */
fun aimCrop(person: Box, cropH: Float): Pair<Float, Float> {
    val headroom = 0.15f
    return person.cx to (person.y + (0.5f - headroom) * cropH)
}

/**
 * A velocidade do gimbal (graus por segundo) para trazer a pessoa ao centro
 * do quadro, com zona morta e limite. [hFovDeg] e [vFovDeg]: o campo de
 * visão do quadro inteiro. Devolve (yaw, pitch); pitch positivo é para cima.
 */
fun aimGimbal(person: Box, hFovDeg: Float, vFovDeg: Float, maxYawDps: Float = 25f, maxPitchDps: Float = 12f): Pair<Float, Float> {
    val errYaw = (person.cx - 0.5f) * hFovDeg
    val yaw = if (abs(errYaw) < 4f) 0f else (errYaw * 1.2f).coerceIn(-maxYawDps, maxYawDps)
    // a cabeça perto do terço de cima do quadro; se a pessoa ocupa quase tudo, não mexe no pitch
    val head = person.y + person.h * 0.12f
    val errPitch = (0.33f - head) * vFovDeg
    val pitch = if (person.h > 0.85f || abs(errPitch) < 6f) 0f else (errPitch * 0.8f).coerceIn(-maxPitchDps, maxPitchDps)
    return yaw to pitch
}
