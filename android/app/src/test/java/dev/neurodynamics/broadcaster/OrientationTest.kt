package dev.neurodynamics.broadcaster

import dev.neurodynamics.broadcaster.core.Orientation
import dev.neurodynamics.broadcaster.ptz.Box
import dev.neurodynamics.broadcaster.ptz.Geometry
import dev.neurodynamics.broadcaster.ptz.View
import dev.neurodynamics.broadcaster.video.TexMath
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * O defeito da versão anterior: com o celular deitado no gimbal, a imagem
 * saía em pé, e o giro de 270° configurado à mão fazia o controle mostrar
 * outra coisa. A rotação agora é uma só, calculada aqui.
 */
class OrientationTest {
    @Test
    fun deitadoNoGimbalGiraUmQuarto() {
        // a imagem natural vem em pé; a pessoa quer 16:9 com o celular deitado para a esquerda
        assertEquals(270, Orientation.rotation(naturalPortrait = true, wantLandscape = true, lastLandscape = 270, lastPortrait = 0, flip = false))
        assertEquals(90, Orientation.rotation(true, true, 90, 0, false))
    }

    @Test
    fun emPeNaoGira() {
        assertEquals(0, Orientation.rotation(naturalPortrait = true, wantLandscape = false, lastLandscape = 270, lastPortrait = 0, flip = false))
    }

    @Test
    fun girar180SomaMeiaVolta() {
        assertEquals(90, Orientation.rotation(true, true, 270, 0, flip = true))
        assertEquals(180, Orientation.rotation(true, false, 270, 0, flip = true))
    }

    @Test
    fun imagemNaturalDeitadaNaoPrecisaDeQuarto() {
        // aparelhos que entregam a imagem já deitada
        assertEquals(0, Orientation.rotation(naturalPortrait = false, wantLandscape = true, lastLandscape = 270, lastPortrait = 0, flip = false))
        assertEquals(270, Orientation.rotation(false, false, 270, 0, false))
    }

    @Test
    fun quadroDeitadoTemOTamanhoCerto() {
        // o buffer 3840×2160 com a imagem natural em pé vira um quadro 2160×3840; um quarto de volta deita de novo
        assertEquals(2160 to 3840, Orientation.frameSize(3840, 2160, naturalPortrait = true, rotation = 0))
        assertEquals(3840 to 2160, Orientation.frameSize(3840, 2160, naturalPortrait = true, rotation = 270))
        assertEquals(3840 to 2160, Orientation.frameSize(2160, 3840, naturalPortrait = false, rotation = 180))
    }

    @Test
    fun duranteAGravacaoSoMeiaVolta() {
        assertTrue(Orientation.allowedWhileBusy(270, 90))
        assertTrue(Orientation.allowedWhileBusy(0, 180))
        assertFalse(Orientation.allowedWhileBusy(270, 0))
        assertFalse(Orientation.allowedWhileBusy(0, 90))
    }

    private fun near(expected: Pair<Float, Float>, got: Pair<Float, Float>) {
        assertEquals(expected.first, got.first, 1e-5f)
        assertEquals(expected.second, got.second, 1e-5f)
    }

    @Test
    fun texturaSegueAsFormulasDeCadaGiro() {
        // em ordem de leitura, (u, v) = (X, Y) no quadro de pé; t do GL = 1 − by
        val (u, v) = 0.25f to 0.1f
        near(0.25f to 0.9f, TexMath.apply(TexMath.cameraCrop(Box.FULL, 0, readOrder = true), u, v))
        near(0.1f to 0.25f, TexMath.apply(TexMath.cameraCrop(Box.FULL, 90, readOrder = true), u, v))   // bx = Y, by = 1 − X
        near(0.75f to 0.1f, TexMath.apply(TexMath.cameraCrop(Box.FULL, 180, readOrder = true), u, v))  // bx = 1 − X, by = 1 − Y
        near(0.9f to 0.75f, TexMath.apply(TexMath.cameraCrop(Box.FULL, 270, readOrder = true), u, v))  // bx = 1 − Y, by = X
    }

    @Test
    fun recorteComZoomFicaDentroDoQuadro() {
        val g = Geometry(3840, 2160, 1920, 1080)
        assertEquals(2f, g.losslessZoom, 1e-4f)
        val c = g.crop(View(0.98f, 0.02f, 2f))
        assertTrue(c.x >= 0f && c.y >= 0f && c.right <= 1.0001f && c.bottom <= 1.0001f)
        assertEquals(0.5f, c.w, 1e-4f)
        // um quadro em pé com saída 16:9 recorta uma faixa deitada
        val p = Geometry(2160, 3840, 1920, 1080)
        assertEquals(1f, p.baseW, 1e-4f)
        // 2160 px de largura dão uma faixa 16:9 de 1215 px de altura, de 3840
        assertEquals(2160f * 9f / 16f / 3840f, p.baseH, 1e-4f)
    }
}
