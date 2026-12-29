package dev.neurodynamics.broadcaster

import dev.neurodynamics.broadcaster.core.CoverSettings
import dev.neurodynamics.broadcaster.core.CustomCover
import dev.neurodynamics.broadcaster.core.Settings
import dev.neurodynamics.broadcaster.core.json
import dev.neurodynamics.broadcaster.ptz.Box
import dev.neurodynamics.broadcaster.video.CorLinha
import dev.neurodynamics.broadcaster.video.Linha
import dev.neurodynamics.broadcaster.video.esperaAsset
import dev.neurodynamics.broadcaster.video.spec
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class LinhaTest {
    private fun confere(l: Linha, t: Double, esperado: Map<Int, FloatArray>) {
        assertEquals(1674, l.quantos)
        val v = FloatArray(l.quantos * 4)
        l.pontos(t, v)
        for ((i, e) in esperado) assertArrayEquals("círculo $i", e, v.copyOfRange(i * 4, i * 4 + 4), 0.002f)
    }

    @Test
    fun igualADoBrand() {
        // x, y, raio e opacidade tirados de scripts/sting/linha/linha.js, no brand
        confere(Linha(1920, 1080, listOf(Box(75.6f, 75.6f, 437.4f, 74.4f))), 2.2, mapOf(
            0 to floatArrayOf(17.6400f, 17.6400f, 3.1933f, 0.1557f),
            170 to floatArrayOf(299.8800f, 123.4800f, 1.9211f, 0.1115f),
            700 to floatArrayOf(1852.2000f, 441.0000f, 5.6836f, 0.2246f),
            1000 to floatArrayOf(1005.4800f, 652.6800f, 13.3710f, 0.4416f),
            1234 to floatArrayOf(1640.5200f, 793.8000f, 6.6962f, 0.2444f),
            1600 to floatArrayOf(1217.1600f, 1040.7600f, 6.6514f, 0.2435f),
        ))
        confere(Linha(1080, 1920, centro = 0.42f, semente = 4), 7.9, mapOf(
            0 to floatArrayOf(17.6400f, 17.6400f, 7.1612f, 0.2530f),
            400 to floatArrayOf(1005.4800f, 441.0000f, 4.8656f, 0.2074f),
            725 to floatArrayOf(441.0000f, 829.0800f, 9.1829f, 0.2999f),
            900 to floatArrayOf(52.9200f, 1040.7600f, 3.3695f, 0.1715f),
            1600 to floatArrayOf(687.9600f, 1816.9200f, 7.8607f, 0.2656f),
        ))
        val (sombra, claro) = Linha.manchas(CorLinha.PRETA, 2.2)
        assertArrayEquals(floatArrayOf(0.1113f, 0.6944f, 0.5726f, 0.4405f), floatArrayOf(sombra.x, sombra.y, sombra.rx, sombra.ry), 0.0002f)
        assertArrayEquals(floatArrayOf(0.7099f, 0.3469f, 0.7508f, 0.5574f), floatArrayOf(claro.x, claro.y, claro.rx, claro.ry), 0.0002f)
    }

    @Test
    fun oLacoFechaSemEmenda() {
        val l = Linha(1920, 1080)
        val a = FloatArray(l.quantos * 4); val b = FloatArray(l.quantos * 4)
        l.pontos(0.0, a); l.pontos(Linha.LACO, b)
        assertArrayEquals(a, b, 0.001f)
        // com o relógio do aparelho ligado há meses, a conta segue igual
        l.pontos(3.3, a); l.pontos(3.3 + Linha.LACO * 2_000_000, b)
        assertArrayEquals(a, b, 0.001f)
    }

    @Test
    fun aLinhaValeParaTodasAsTelas() {
        val ceu = CoverSettings()
        assertEquals("espera/voltamos-pt-16x9.mp4", esperaAsset(ceu.spec("voltamos"), false))
        assertNull(ceu.spec("voltamos").linha)
        val linha = CoverSettings(background = "linha-branca")
        assertEquals(CorLinha.BRANCA, linha.spec("voltamos").linha)
        assertNull(esperaAsset(linha.spec("voltamos"), false))
        assertNull("o preto continua preto", linha.spec("preto").linha)
    }

    @Test
    fun aCombinacaoTemOFundoDela() {
        val c = CoverSettings(background = "preto", custom = listOf(CustomCover("mix-1", "Entrevista", "linha-preta", "logo+texto", "Já começa", "Fique por aqui.")))
        val s = c.spec("mix-1")
        assertEquals(CorLinha.PRETA, s.linha)
        assertEquals("logo+texto", s.content)
        assertEquals("Já começa", s.title)
        assertEquals("", c.spec("abertura").content)
    }

    @Test
    fun asConfiguracoesAntigasContinuamValendo() {
        val s = json.decodeFromString(Settings.serializer(), """{"covers":{"background":"preto","lang":"en"}}""")
        assertEquals("preto", s.covers.background)
        assertEquals("en", s.covers.lang)
        assertTrue(s.covers.custom.single().let { it.name == "Logo" && it.background == "linha-verde" })
    }
}
