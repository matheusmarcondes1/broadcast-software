package dev.neurodynamics.broadcaster

import dev.neurodynamics.broadcaster.gimbal.Duml
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class DumlTest {
    private fun bytes(hex: String) = hex.split(" ").map { it.toInt(16).toByte() }.toByteArray()

    @Test
    fun headerCrc8MatchesPublicCaptures() {
        // os cabeçalhos publicados (om-research e malt4010/dji-gimbal-ble)
        val samples = mapOf("55 15 04" to 0xa9, "55 0e 04" to 0x66, "55 13 04" to 0x03, "55 31 04" to 0x53, "55 17 04" to 0x38, "55 14 04" to 0x6d, "55 0f 04" to 0xa2)
        for ((h, crc) in samples) assertEquals(h, crc, Duml.crc8(bytes(h), 0, 3))
    }

    @Test
    fun crc16InitMatchesOmResearch() {
        // o om-research calcula do byte 4 em diante com início 0xdf0c: é o CRC do cabeçalho com 0x3692
        assertEquals(0xdf0c, Duml.crc16(bytes("55 15 04 a9"), 0, 4))
    }

    @Test
    fun rotateFramesAreByteIdenticalToOmResearch() {
        // gerados com o gimbal.py do om-research (seq fixa em 1, tipo 0x00)
        assertEquals("55 15 04 a9 02 04 01 00 00 04 0c 00 00 00 00 00 00 80 0a 2c 40",
            Duml.hex(Duml.rotate(1, 0, 0, 0, 10, Duml.Mode.SPEED)))
        assertEquals("55 15 04 a9 02 04 01 00 00 04 0c 2c 01 00 00 00 00 80 03 aa cf",
            Duml.hex(Duml.rotate(1, 300, 0, 0, 3, Duml.Mode.SPEED)))
    }

    @Test
    fun parserReassemblesSplitNotificationsAndSkipsNoise() {
        val a = Duml.build(7, 0x04, 0x57, byteArrayOf(0, 0, 0, 1), type = 0x40, sender = 0x27, receiver = 0x02)
        val b = Duml.build(7, 0x04, 0x0c, byteArrayOf(0), type = 0x80, sender = 0x04, receiver = 0x02)
        val stream = byteArrayOf(1, 2, 0x55, 9) + a + b
        val p = Duml.Parser()
        val out = p.feed(stream.copyOfRange(0, 9)) + p.feed(stream.copyOfRange(9, 20)) + p.feed(stream.copyOfRange(20, stream.size))
        assertEquals(2, out.size)
        assertEquals("04/57", out[0].key)
        assertEquals(0x27, out[0].sender)
        assertTrue(out[1].isResponse)
        assertEquals(7, out[1].seq)
    }

    @Test
    fun corruptedFrameIsRejected() {
        val a = Duml.build(3, 0x05, 0x06, byteArrayOf(80, 0, 1))
        a[12] = (a[12] + 1).toByte()
        val p = Duml.Parser()
        assertEquals(0, p.feed(a).size)
        assertEquals(1L, p.badCrc)
    }
}
