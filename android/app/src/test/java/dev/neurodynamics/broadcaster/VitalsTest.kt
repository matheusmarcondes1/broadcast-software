package dev.neurodynamics.broadcaster

import dev.neurodynamics.broadcaster.core.VitalPoint
import dev.neurodynamics.broadcaster.core.Vitals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class VitalsTest {
    private fun series(start: Int, perMin: Float, minutes: Int, charging: Boolean = false, temp: (Int) -> Float = { 35f }): Vitals {
        val v = Vitals()
        for (i in 0..minutes * 2) {
            val m = i / 2f
            v.add(VitalPoint(1_000_000L + i * 30L, (start + perMin * m).toInt(), temp(i), charging, 0))
        }
        return v
    }

    @Test
    fun previsaoDeDescarga() {
        // cai 1% por minuto a partir de 80%: depois de 20 min, está em 60% e falta cerca de 1 h
        val v = series(80, -1f, 20)
        val s = v.summary(1_000_000L + 40 * 30L)
        assertEquals("descarga", s.etaKind)
        assertNotNull(s.etaMin)
        assertTrue("eta ${s.etaMin}", s.etaMin!! in 55..65)
        assertEquals(-60f, s.ratePerHour!!, 3f)
    }

    @Test
    fun carregandoEMesmoAssimCaindo() {
        val v = series(70, -0.2f, 20, charging = true)
        val s = v.summary(1_000_000L + 40 * 30L)
        assertEquals("descarga", s.etaKind)
        assertEquals("aviso", s.level)
    }

    @Test
    fun semDadoSuficienteNaoInventa() {
        val v = Vitals()
        v.add(VitalPoint(1_000_000L, 50, 35f, false, 0))
        val s = v.summary(1_000_000L)
        assertNull(s.etaMin)
        assertEquals("ok", s.level)
    }

    @Test
    fun temperaturaCriticaAvisa() {
        val v = series(90, -0.1f, 10) { i -> 40f + i * 0.3f }
        val s = v.summary(1_000_000L + 20 * 30L)
        assertEquals("critico", s.level)
        assertTrue(s.tempTrend!! > 0f)
    }

    @Test
    fun guardaNoMaximoTresHoras() {
        val v = Vitals(capacity = 360)
        repeat(400) { v.add(VitalPoint(it.toLong() * 30, 50, 35f, false, 0)) }
        assertEquals(360, v.history().size)
        assertEquals(40L * 30, v.history().first().t)
    }
}
