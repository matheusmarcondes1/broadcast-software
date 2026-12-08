package dev.neurodynamics.broadcaster.ptz

import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.ln

/**
 * O zoom digital: o recorte do quadro 4K que vai ao ar. Anda em transições
 * suaves (cena a cena) ou na velocidade do controle (o botão de zoom
 * segurado). É chamado a cada quadro de vídeo, na thread do render.
 */
class Framer(geometry: Geometry) {
    @Volatile var geometry: Geometry = geometry
        @Synchronized set(value) { field = value; view = value.clamp(view); target = value.clamp(target) }

    private var view = View()
    private var target = View()
    private var transition: Transition? = null
    /** oitavas por segundo (positivo aproxima) */
    private var zoomRate = 0f
    private var lastNs = 0L
    private var rateUntilNs = 0L

    @Synchronized
    fun frame(nowNs: Long): View {
        val dt = if (lastNs == 0L) 0f else ((nowNs - lastNs) / 1e9f).coerceIn(0f, 0.1f)
        lastNs = nowNs
        val t = transition
        if (t != null) {
            view = geometry.clamp(t.at(nowNs, target))
            if (t.done(nowNs)) { transition = null; view = geometry.clamp(target) }
        } else if (zoomRate != 0f && nowNs < rateUntilNs) {
            val z = exp(ln(view.zoom) + zoomRate * ln(2f) * dt)
            view = geometry.clamp(view.copy(zoom = z)); target = view
        } else if (zoomRate != 0f) {
            zoomRate = 0f
        }
        return view
    }

    /** Vai até [v] em [ms] (0: corta direto). */
    @Synchronized
    fun goTo(v: View, ms: Int, nowNs: Long) {
        zoomRate = 0f
        target = geometry.clamp(v)
        transition = if (ms <= 0) { view = target; null } else Transition(view, nowNs, ms)
    }

    /** O zoom contínuo do controle, de −1 a 1. Para sozinho se o controle sumir. */
    @Synchronized
    fun zoomRate(r: Float, nowNs: Long) {
        transition = null
        zoomRate = r.coerceIn(-1f, 1f) * MAX_OCTAVES_PER_SEC
        rateUntilNs = nowNs + 450_000_000L
    }

    @Synchronized
    fun current(): View = view

    val moving: Boolean @Synchronized get() = transition != null || (zoomRate != 0f && abs(zoomRate) > 1e-3f)

    companion object { const val MAX_OCTAVES_PER_SEC = 0.9f }
}
