package dev.neurodynamics.broadcaster.ptz

import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min

/*
 * O movimento da "câmera virtual". O zoom anda em espaço logarítmico (de 1×
 * a 2× parece tão longe quanto de 2× a 4×), e o centro anda em frações do
 * recorte atual: assim um pan em zoom alto não parece mais rápido.
 */

/** Suave no começo e no fim (cúbica). */
fun easeInOut(t: Float): Float {
    val x = t.coerceIn(0f, 1f)
    return if (x < 0.5f) 4f * x * x * x else 1f - (-2f * x + 2f).let { it * it * it } / 2f
}

fun lerpView(a: View, b: View, t: Float): View {
    val lz = ln(a.zoom) + (ln(b.zoom) - ln(a.zoom)) * t
    return View(a.cx + (b.cx - a.cx) * t, a.cy + (b.cy - a.cy) * t, exp(lz))
}

/** Uma transição entre cenas: do enquadramento de partida até o alvo (que pode andar), em [durationMs]. */
class Transition(val from: View, val startNs: Long, val durationMs: Int) {
    fun progress(nowNs: Long): Float =
        if (durationMs <= 0) 1f else ((nowNs - startNs) / 1e6f / durationMs).coerceIn(0f, 1f)

    fun at(nowNs: Long, target: View): View = lerpView(from, target, easeInOut(progress(nowNs)))
    fun done(nowNs: Long): Boolean = progress(nowNs) >= 1f
}

/**
 * Segue um alvo com uma mola criticamente amortecida (chega sem passar do
 * ponto), com zona morta e limite de velocidade. É o "PID" do enquadramento:
 * - zona morta: o alvo só muda quando a pessoa sai de uma faixa em volta do
 *   alvo atual (evita a câmera "nervosa");
 * - [omega]: a rapidez (rad/s); 2 a 4 é suave, 6 é rápido;
 * - limite de velocidade: pan em larguras de recorte por segundo, zoom em
 *   dobros por segundo.
 */
class Follower(
    var omega: Float = 2.6f,
    var maxPanPerSec: Float = 0.9f,
    var maxZoomOctavesPerSec: Float = 0.8f,
    var deadZoneX: Float = 0.10f,
    var deadZoneY: Float = 0.08f,
    var deadZoneZoom: Float = 0.14f,
) {
    var pos: View = View()
        private set
    var goal: View = View()
        private set
    private var vx = 0f
    private var vy = 0f
    private var vz = 0f // em ln(zoom) por segundo

    fun snap(v: View) {
        pos = v; goal = v; vx = 0f; vy = 0f; vz = 0f
    }

    /** Propõe um alvo novo; só aceita se ele sair da zona morta (ou se [force]). Devolve se aceitou. */
    fun propose(desired: View, g: Geometry, force: Boolean = false): Boolean {
        if (force) { goal = desired; return true }
        val crop = g.crop(goal)
        val dx = abs(desired.cx - goal.cx) / max(crop.w, 1e-3f)
        val dy = abs(desired.cy - goal.cy) / max(crop.h, 1e-3f)
        val dz = abs(ln(desired.zoom / goal.zoom))
        return if (dx > deadZoneX || dy > deadZoneY || dz > deadZoneZoom) { goal = desired; true } else false
    }

    fun step(dtSec: Float, g: Geometry): View {
        val dt = dtSec.coerceIn(0f, 0.1f)
        if (dt == 0f) return pos
        val w = omega
        val crop = g.crop(pos)
        // Posição: em unidades do quadro, com o limite proporcional ao recorte
        val maxVx = maxPanPerSec * crop.w
        val maxVy = maxPanPerSec * crop.h
        val maxVz = maxZoomOctavesPerSec * ln(2f)
        val ax = w * w * (goal.cx - pos.cx) - 2f * w * vx
        val ay = w * w * (goal.cy - pos.cy) - 2f * w * vy
        val lz = ln(pos.zoom); val lg = ln(goal.zoom)
        val az = w * w * (lg - lz) - 2f * w * vz
        vx = (vx + ax * dt).coerceIn(-maxVx, maxVx)
        vy = (vy + ay * dt).coerceIn(-maxVy, maxVy)
        vz = (vz + az * dt).coerceIn(-maxVz, maxVz)
        pos = g.clamp(View(pos.cx + vx * dt, pos.cy + vy * dt, exp(lz + vz * dt)))
        return pos
    }

    val moving: Boolean get() = abs(vx) + abs(vy) + abs(vz) > 1e-4f

    /** A suavidade de 0 (lento) a 1 (rápido), como aparece no controle. */
    fun setSmoothness(s: Float) {
        val k = s.coerceIn(0f, 1f)
        omega = 1.2f + k * 5.8f
        maxPanPerSec = 0.4f + k * 1.6f
        maxZoomOctavesPerSec = 0.4f + k * 1.4f
    }
}

/** Mistura simples de duas leituras para suavizar caixas (média exponencial). */
fun smoothBox(prev: Box, next: Box, alpha: Float): Box = Box(
    prev.x + (next.x - prev.x) * alpha,
    prev.y + (next.y - prev.y) * alpha,
    prev.w + (next.w - prev.w) * alpha,
    prev.h + (next.h - prev.h) * alpha,
)

