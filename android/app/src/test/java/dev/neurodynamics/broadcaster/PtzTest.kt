package dev.neurodynamics.broadcaster

import dev.neurodynamics.broadcaster.ptz.Box
import dev.neurodynamics.broadcaster.ptz.Director
import dev.neurodynamics.broadcaster.ptz.Follower
import dev.neurodynamics.broadcaster.ptz.Frame
import dev.neurodynamics.broadcaster.ptz.Framing
import dev.neurodynamics.broadcaster.ptz.Geometry
import dev.neurodynamics.broadcaster.ptz.View
import dev.neurodynamics.broadcaster.ptz.easeInOut
import dev.neurodynamics.broadcaster.vision.Detection
import dev.neurodynamics.broadcaster.vision.Tracker
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.abs

class PtzTest {
    private val g169 = Geometry(3840, 2160, 1920, 1080)
    private val g916 = Geometry(3840, 2160, 1080, 1920)

    @Test fun baseCropMatchesOutputAspect() {
        assertEquals(1f, g169.baseW, 1e-4f)
        assertEquals(1f, g169.baseH, 1e-4f)
        // 9:16 de um quadro 16:9: 1215 de 3840 na largura, a altura toda
        assertEquals(1215f / 3840f, g916.baseW, 2e-3f)
        assertEquals(1f, g916.baseH, 1e-4f)
        assertEquals(2f, g169.losslessZoom, 1e-4f)
    }

    @Test fun cropStaysInsideFrame() {
        val c = g169.crop(View(0.98f, 0.02f, 2f))
        assertTrue(c.x >= -1e-5f && c.y >= -1e-5f && c.right <= 1.00001f && c.bottom <= 1.00001f)
        assertEquals(0.5f, c.w, 1e-4f)
        val z = g169.clamp(View(0.5f, 0.5f, 99f)).zoom
        assertEquals(4f, z, 1e-4f)
    }

    @Test fun fitContainsBox() {
        val b = Box(0.6f, 0.2f, 0.3f, 0.4f)
        val c = g169.crop(g169.fit(b))
        assertTrue(c.x <= b.x + 1e-4f && c.right >= b.right - 1e-4f)
        assertTrue(c.y <= b.y + 1e-4f && c.bottom >= b.bottom - 1e-4f)
    }

    @Test fun personFramingTighterForBusto() {
        val p = Box(0.2f, 0.2f, 0.12f, 0.6f)
        val busto = Frame.person(p, Framing.busto, g169)
        val corpo = Frame.person(p, Framing.corpo, g169)
        assertTrue(busto.zoom > corpo.zoom)
        // o topo do recorte fica acima da cabeça
        assertTrue(g169.crop(busto).y < p.y)
    }

    @Test fun personAndRegionContainsBoth() {
        val p = Box(0.1f, 0.25f, 0.1f, 0.6f)
        val board = Box(0.55f, 0.15f, 0.4f, 0.5f)
        val c = g169.crop(Frame.personAndRegion(p, board, Framing.cintura, g169))
        assertTrue(c.x <= p.x + 0.01f && c.right >= board.right - 0.01f)
    }

    @Test fun easingIsMonotonic() {
        var last = -1f
        for (i in 0..20) { val v = easeInOut(i / 20f); assertTrue(v >= last); last = v }
        assertEquals(0f, easeInOut(0f), 1e-6f); assertEquals(1f, easeInOut(1f), 1e-6f)
    }

    @Test fun followerConvergesWithoutOvershoot() {
        val f = Follower()
        f.snap(View(0.3f, 0.5f, 1.2f))
        f.propose(View(0.6f, 0.5f, 2f), g169, force = true)
        var maxX = 0f
        repeat(300) { maxX = maxOf(maxX, f.step(1 / 30f, g169).cx) }
        assertEquals(0.6f, f.pos.cx, 0.01f)
        assertEquals(2f, f.pos.zoom, 0.05f)
        assertTrue("passou do ponto: $maxX", maxX < 0.61f)
    }

    @Test fun deadZoneIgnoresSmallMoves() {
        val f = Follower()
        f.snap(View(0.5f, 0.5f, 2f))
        assertFalse(f.propose(View(0.51f, 0.5f, 2.02f), g169))
        assertTrue(f.propose(View(0.65f, 0.5f, 2f), g169))
    }

    @Test fun trackerKeepsIdsAcrossFrames() {
        val t = Tracker()
        val a = t.update(listOf(Detection(Box(0.1f, 0.2f, 0.1f, 0.5f), 0.9f), Detection(Box(0.7f, 0.2f, 0.1f, 0.5f), 0.8f)), 0)
        val b = t.update(listOf(Detection(Box(0.72f, 0.21f, 0.1f, 0.5f), 0.8f), Detection(Box(0.12f, 0.2f, 0.1f, 0.5f), 0.9f)), 100)
        val idLeftA = a.minBy { it.box.cx }.id
        val idLeftB = b.minBy { it.box.cx }.id
        assertEquals(idLeftA, idLeftB)
        assertNotEquals(b[0].id, b[1].id)
        // some por mais de 1,5 s: sai
        assertTrue(t.update(emptyList(), 2000).isEmpty())
    }

    @Test fun directorTransitionsSmoothlyBetweenScenes() {
        val d = Director(g169)
        var now = 1_000_000_000L
        d.go("geral", now, transitionMs = 0)
        val start = d.frame(now)
        d.go("tela", now, transitionMs = 1000)
        val views = (1..40).map { now += 33_333_333L; d.frame(now) }
        val end = views.last()
        val boardView = g169.fit(d.board, 0.02f)
        assertEquals(boardView.cx, end.cx, 0.01f)
        assertEquals(boardView.zoom, end.zoom, 0.02f)
        // sem saltos grandes entre quadros
        var prev = start
        for (v in views) { assertTrue(abs(v.cx - prev.cx) < 0.05f); prev = v }
    }

    @Test fun autoDirectorFollowsThePresenter() {
        val d = Director(g169)
        d.auto = d.auto.copy(enabled = true)
        val tracker = Tracker()
        var ms = 0L
        fun feed(box: Box?, secs: Float) {
            val steps = (secs * 10).toInt()
            repeat(steps) {
                ms += 100
                val ppl = tracker.update(listOfNotNull(box?.let { Detection(it, 0.9f) }), ms)
                d.onPeople(ppl, ms, ms * 1_000_000L)
                d.frame(ms * 1_000_000L)
            }
        }
        feed(Box(0.1f, 0.25f, 0.1f, 0.6f), 2f)
        assertEquals("palestrante", d.activeId)
        feed(Box(0.47f, 0.25f, 0.1f, 0.6f), 2f) // encostou na tela
        assertEquals("ambos", d.activeId)
        feed(Box(0.1f, 0.25f, 0.1f, 0.6f), 4f)
        assertEquals("palestrante", d.activeId)
        feed(null, 6f) // saiu
        assertEquals("tela", d.activeId)
    }
}
