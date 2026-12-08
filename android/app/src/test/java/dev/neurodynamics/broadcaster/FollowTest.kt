package dev.neurodynamics.broadcaster

import dev.neurodynamics.broadcaster.ptz.Box
import dev.neurodynamics.broadcaster.ptz.Follower
import dev.neurodynamics.broadcaster.ptz.Framer
import dev.neurodynamics.broadcaster.ptz.Geometry
import dev.neurodynamics.broadcaster.ptz.View
import dev.neurodynamics.broadcaster.vision.Detection
import dev.neurodynamics.broadcaster.vision.Tracked
import dev.neurodynamics.broadcaster.vision.Tracker
import dev.neurodynamics.broadcaster.vision.aimCrop
import dev.neurodynamics.broadcaster.vision.aimGimbal
import dev.neurodynamics.broadcaster.vision.nextTarget
import dev.neurodynamics.broadcaster.vision.pickTarget
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.abs

class FollowTest {
    private fun det(x: Float, y: Float = 0.2f, w: Float = 0.15f, h: Float = 0.6f) = Detection(Box(x, y, w, h), 0.8f)
    private fun person(id: Int, x: Float, visible: Boolean = true, w: Float = 0.15f) = Tracked(id, Box(x, 0.2f, w, 0.6f), 0.8f, visible, 1000)

    @Test fun trackerKeepsTheSameNumberWhileThePersonWalks() {
        val t = Tracker()
        val a = t.update(listOf(det(0.10f), det(0.70f)), 0)
        val left = a.first { it.box.x < 0.5f }.id
        var now = 0L
        var x = 0.10f
        repeat(10) { now += 200; x += 0.02f; t.update(listOf(det(x), det(0.70f)), now) }
        val b = t.update(listOf(det(x + 0.02f), det(0.70f)), now + 200)
        assertEquals(left, b.minByOrNull { it.box.cx }!!.id)
        assertEquals(2, b.size)
    }

    @Test fun trackerForgetsWhoLeftAfterAWhile() {
        val t = Tracker(lostAfterMs = 1000)
        t.update(listOf(det(0.1f), det(0.6f)), 0)
        val mid = t.update(listOf(det(0.1f)), 500)
        assertEquals(2, mid.size)
        assertEquals(1, mid.count { !it.visible })
        val late = t.update(listOf(det(0.1f)), 1600)
        assertEquals(1, late.size)
    }

    @Test fun pickTargetStaysWithTheChosenPerson() {
        val people = listOf(person(1, 0.1f, w = 0.3f), person(2, 0.6f))
        assertEquals(2, pickTarget(people, 2, null)!!.id)
        // a escolhida sumiu há pouco: espera por ela em vez de pular para a outra
        val lost = listOf(person(1, 0.1f, w = 0.3f), person(2, 0.6f, visible = false))
        assertEquals(2, pickTarget(lost, 2, null)!!.id)
    }

    @Test fun pickTargetPrefersTheBigOneNearTheCenter() {
        val people = listOf(person(1, 0.0f, w = 0.1f), person(2, 0.42f, w = 0.16f), person(3, 0.85f, w = 0.12f))
        assertEquals(2, pickTarget(people, null, null)!!.id)
        assertNull(pickTarget(emptyList(), null, null))
    }

    @Test fun pickTargetGoesToWhoeverIsNearTheLastPosition() {
        val people = listOf(person(5, 0.05f), person(6, 0.62f))
        assertEquals(6, pickTarget(people, 9, Box(0.6f, 0.2f, 0.15f, 0.6f))!!.id)
    }

    @Test fun nextTargetWalksLeftToRightAndWraps() {
        val people = listOf(person(3, 0.7f), person(1, 0.1f), person(2, 0.4f))
        assertEquals(2, nextTarget(people, 1)!!.id)
        assertEquals(3, nextTarget(people, 2)!!.id)
        assertEquals(1, nextTarget(people, 3)!!.id)
        assertEquals(1, nextTarget(people, null)!!.id)
    }

    @Test fun aimCropLeavesHeadroom() {
        val (cx, cy) = aimCrop(Box(0.4f, 0.3f, 0.2f, 0.6f), 0.5f)
        assertEquals(0.5f, cx, 1e-4f)
        // o topo da pessoa fica a 15% do topo do recorte
        assertEquals(0.3f - (cy - 0.25f), 0.15f * 0.5f, 1e-4f)
    }

    @Test fun aimGimbalHasADeadZoneAndFollowsTheSide() {
        assertEquals(0f to 0f, aimGimbal(Box(0.47f, 0.22f, 0.1f, 0.5f), 70f, 41f))
        val (right, _) = aimGimbal(Box(0.8f, 0.2f, 0.1f, 0.5f), 70f, 41f)
        val (left, _) = aimGimbal(Box(0.05f, 0.2f, 0.1f, 0.5f), 70f, 41f)
        assertTrue(right > 0f && left < 0f)
        assertTrue(abs(right) <= 25f && abs(left) <= 25f)
        // a cabeça lá embaixo do quadro: o gimbal desce (pitch negativo)
        val (_, down) = aimGimbal(Box(0.45f, 0.7f, 0.1f, 0.3f), 70f, 41f)
        assertTrue(down < 0f)
        // a pessoa ocupa quase a altura toda: não mexe no pitch
        assertEquals(0f, aimGimbal(Box(0.45f, 0.02f, 0.2f, 0.95f), 70f, 41f).second)
    }

    @Test fun framerFollowsSmoothlyAndStopsOnASceneChange() {
        val f = Framer(Geometry(3840, 2160, 1920, 1080))
        var now = 1_000_000_000L
        f.goTo(View(0.5f, 0.5f, 1.8f), 0, now)
        f.follow(View(0.7f, 0.5f, 1.8f), 0.5f)
        assertTrue(f.isFollowing)
        var last = f.frame(now).cx
        var steps = 0
        repeat(150) { now += 33_000_000L; val v = f.frame(now); assertTrue(v.cx >= last - 1e-4f); last = v.cx; steps++ }
        assertTrue("chegou perto: $last", abs(last - 0.7f) < 0.02f)
        f.goTo(View(0.5f, 0.5f, 1f), 500, now)
        assertTrue(!f.isFollowing)
    }

    @Test fun followerIgnoresSmallMoves() {
        val g = Geometry(3840, 2160, 1920, 1080)
        val fl = Follower()
        fl.snap(View(0.5f, 0.5f, 2f))
        assertTrue(!fl.propose(View(0.51f, 0.5f, 2f), g))
        assertTrue(fl.propose(View(0.65f, 0.5f, 2f), g))
        assertNotEquals(0.5f, fl.goal.cx)
    }
}
