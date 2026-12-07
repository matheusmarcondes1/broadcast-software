package dev.neurodynamics.broadcaster

import dev.neurodynamics.broadcaster.audio.ChannelAnalysis
import dev.neurodynamics.broadcaster.audio.ChannelSample
import dev.neurodynamics.broadcaster.audio.Lark
import dev.neurodynamics.broadcaster.media.Docs
import dev.neurodynamics.broadcaster.vision.SlideWatcher
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class LarkAndDocsTest {
    @Test fun larkPacketsMatchTheOfficialApp() {
        // Os mesmos pacotes do teste do Aurora (tests/lark-protocol.test.ts)
        assertEquals("05 03 AA DD 01 00 01 01 EF", Lark.hex(Lark.channelMode(true)))
        assertEquals("05 03 AA DD 13 00 02 01 02 EF", Lark.hex(Lark.noise(true, 2)))
        assertEquals("05 03 AA DD 03 00 01 03 EF", Lark.hex(Lark.gain(4)))
        assertEquals("05 03 AA DD 1F 00 00 EF", Lark.hex(Lark.status()))
        assertEquals(64, Lark.status().size)
    }

    @Test fun larkStatusIsDecoded() {
        val payload = intArrayOf(1, 1, 80, 37, 0, 1, 1, 0, 3, 1, 0, 0, 1, 0, 0, 1, 0)
        val head = intArrayOf(0x05, 0x03, 0xbb, 0xdd, 0x1f, 0x00, payload.size)
        val bytes = (head + payload + intArrayOf(0x42)).map { it.toByte() }.toByteArray()
        val r = Lark.parseResponse(bytes)
        assertNotNull(r)
        val s = Lark.parseStatus(r!!.payload)!!
        assertEquals(80, s.mics[0].battery)
        assertTrue(s.mics[1].muted)
        assertEquals(4, s.gain)
        assertEquals(0, s.noise)
        assertTrue(s.lights)
    }

    @Test fun larkAckIsOk() {
        val ack = intArrayOf(0x03, 0xbb, 0xdd, 0x01, 0x00, 0x01, 0x00).map { it.toByte() }.toByteArray()
        assertTrue(Lark.parseResponse(ack)!!.ok)
    }

    @Test fun monoIsDetected() {
        val s = List(30) { ChannelSample(floatArrayOf(0.2f, 0.2f), 0.99f) }
        assertEquals("mono", ChannelAnalysis.analyze(s).kind)
        val sep = List(30) { ChannelSample(floatArrayOf(0.01f, 0.2f), 0.1f) }
        val v = ChannelAnalysis.analyze(sep)
        assertEquals("separated", v.kind)
        assertEquals(1, v.dominant)
    }

    @Test fun docsNamesAreTheSameAsTheDocs() {
        assertEquals("Oficina de neurociência na escola 2026-09-24 003.jpg", Docs.nomeDoArquivo("Oficina de neurociência na escola", "2026-09-24", 3, "IMG_1.JPEG"))
        assertEquals("Mídia/2026/2026-09-24 Palestra A B", Docs.caminhoOneDrive("Palestra: A/B.", "2026-09-24"))
        assertEquals(14, Docs.ultimaSequencia(listOf("X 2026-01-01 002.mp4", "X 2026-01-01 014.mp4")))
        assertEquals("jose da silva", Docs.chavePessoa("  José   da Silva "))
        assertEquals("2029-02-28", Docs.validadeDoTermo("2024-02-29"))
    }

    @Test fun slideWatcherSeesSlideChangeButNotPeople() {
        val w = SlideWatcher()
        val a = FloatArray(100) { 0.2f }
        val b = FloatArray(100) { if (it % 2 == 0) 0.9f else 0.2f }
        val none = BooleanArray(100)
        assertFalse(w.update(a, none))
        repeat(5) { assertFalse(w.update(a, none)) }
        var changed = false
        repeat(6) { changed = changed || w.update(b, none) }
        assertTrue(changed)
        // Uma pessoa cobrindo a área toda: nada conta
        val all = BooleanArray(100) { true }
        assertFalse(w.update(a, all))
    }

    @Test fun reportBodyHas63Bytes() {
        val r = Lark.report(Lark.Cmd.IDENTIFY, intArrayOf(1))
        assertEquals(63, r.size)
        assertArrayEquals(byteArrayOf(0x03, 0xaa.toByte(), 0xdd.toByte(), 0x23, 0, 1, 1, 0xef.toByte()), r.copyOf(8))
    }
}
