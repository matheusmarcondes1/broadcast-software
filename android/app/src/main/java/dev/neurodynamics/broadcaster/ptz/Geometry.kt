package dev.neurodynamics.broadcaster.ptz

import kotlinx.serialization.Serializable
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/*
 * O espaço do quadro: o quadro inteiro da câmera, já de pé, normalizado em
 * 0..1 nos dois eixos, com y para baixo (como numa imagem). Pessoas, áreas
 * e enquadramentos moram nele; o tamanho em pixels só entra no recorte.
 */

/** Um retângulo no espaço do quadro. */
@Serializable
data class Box(val x: Float, val y: Float, val w: Float, val h: Float) {
    val cx: Float get() = x + w / 2f
    val cy: Float get() = y + h / 2f
    val right: Float get() = x + w
    val bottom: Float get() = y + h
    val area: Float get() = max(0f, w) * max(0f, h)

    fun union(o: Box): Box {
        val l = min(x, o.x); val t = min(y, o.y)
        return Box(l, t, max(right, o.right) - l, max(bottom, o.bottom) - t)
    }

    /** Cresce cada lado em [f] do próprio tamanho. */
    fun expand(f: Float): Box = Box(x - w * f, y - h * f, w * (1 + 2 * f), h * (1 + 2 * f))

    fun intersection(o: Box): Float {
        val iw = min(right, o.right) - max(x, o.x)
        val ih = min(bottom, o.bottom) - max(y, o.y)
        return if (iw <= 0f || ih <= 0f) 0f else iw * ih
    }

    fun iou(o: Box): Float {
        val i = intersection(o)
        val u = area + o.area - i
        return if (u <= 0f) 0f else i / u
    }

    /** Quanto deste retângulo está dentro de [o] (0..1). */
    fun coveredBy(o: Box): Float = if (area <= 0f) 0f else intersection(o) / area

    fun clampToUnit(): Box {
        val l = x.coerceIn(0f, 1f); val t = y.coerceIn(0f, 1f)
        return Box(l, t, (right.coerceIn(0f, 1f) - l).coerceAtLeast(0f), (bottom.coerceIn(0f, 1f) - t).coerceAtLeast(0f))
    }

    companion object {
        val FULL = Box(0f, 0f, 1f, 1f)
    }
}

/** O estado do "PTZ digital": o centro do recorte no espaço do quadro e o zoom (1 = o maior recorte). */
@Serializable
data class View(val cx: Float = 0.5f, val cy: Float = 0.5f, val zoom: Float = 1f) {
    fun near(o: View, eps: Float = 1e-3f): Boolean =
        abs(cx - o.cx) < eps && abs(cy - o.cy) < eps && abs(zoom - o.zoom) < eps * zoom
}

/** O tamanho do quadro da câmera (de pé) e o da saída, em pixels. */
data class Geometry(val frameW: Int, val frameH: Int, val outW: Int, val outH: Int, val maxZoom: Float = 4f) {
    /** O recorte com zoom 1: o maior retângulo com a proporção da saída que cabe no quadro (normalizado). */
    val baseW: Float
    val baseH: Float

    init {
        val fa = frameW.toFloat() / frameH
        val oa = outW.toFloat() / outH
        if (oa >= fa) { baseW = 1f; baseH = fa / oa } else { baseW = oa / fa; baseH = 1f }
    }

    /** O zoom em que um pixel da câmera vira um pixel da saída. */
    val losslessZoom: Float get() = max(1f, min(baseW * frameW / outW, baseH * frameH / outH))

    fun clamp(v: View): View {
        val z = v.zoom.coerceIn(1f, maxZoom)
        val w = baseW / z; val h = baseH / z
        val cx = v.cx.coerceIn(w / 2f, 1f - w / 2f)
        val cy = v.cy.coerceIn(h / 2f, 1f - h / 2f)
        return View(cx, cy, z)
    }

    /** O retângulo recortado do quadro para um enquadramento. */
    fun crop(v: View): Box {
        val c = clamp(v)
        val w = baseW / c.zoom; val h = baseH / c.zoom
        return Box(c.cx - w / 2f, c.cy - h / 2f, w, h)
    }

    /** O menor enquadramento que contém [b] inteiro, centrado nele. */
    fun fit(b: Box, margin: Float = 0f): View {
        val m = if (margin > 0f) b.expand(margin) else b
        val z = min(baseW / max(m.w, 1e-4f), baseH / max(m.h, 1e-4f))
        return clamp(View(m.cx, m.cy, z))
    }

    /** O enquadramento cujo recorte é exatamente [b] na altura (ou na largura, se não couber). */
    fun viewOfCrop(b: Box): View = fit(b)
}

/** Os planos para enquadrar uma pessoa a partir da caixa do corpo detectado. */
@Serializable
enum class Framing(val heightFactor: Float, val headroom: Float, val label: String) {
    rosto(0.42f, 0.06f, "Rosto"),
    busto(0.72f, 0.08f, "Busto"),
    cintura(1.0f, 0.10f, "Cintura"),
    corpo(1.32f, 0.14f, "Corpo inteiro"),
    aberto(2.2f, 0.35f, "Aberto"),
}

object Frame {
    /**
     * Enquadra uma pessoa: a altura do recorte é a altura do corpo vezes o
     * fator do plano, com um respiro acima da cabeça. [lead] desloca o
     * centro na direção em que a pessoa olha ou anda (fração da largura do recorte).
     */
    fun person(p: Box, framing: Framing, g: Geometry, lead: Float = 0f): View {
        val cropH = max(p.h * framing.heightFactor, 0.02f)
        val top = p.y - p.h * framing.headroom
        val cy = top + cropH / 2f
        val zoom = g.baseH / cropH
        val cropW = g.baseW / zoom.coerceIn(1f, g.maxZoom)
        return g.clamp(View(p.cx + lead * cropW, cy, zoom))
    }

    /** A pessoa (no plano dado) e uma área, juntas no mesmo quadro. */
    fun personAndRegion(p: Box, region: Box, framing: Framing, g: Geometry): View {
        val pv = person(p, framing, g)
        val pc = g.crop(pv)
        return g.fit(pc.union(region), 0.03f)
    }

    /** Todas as pessoas no quadro, cada uma na cintura para cima. */
    fun group(people: List<Box>, g: Geometry): View? {
        if (people.isEmpty()) return null
        val boxes = people.map { g.crop(person(it, Framing.cintura, g)) }
        return g.fit(boxes.reduce { a, b -> a.union(b) }, 0.02f)
    }
}
