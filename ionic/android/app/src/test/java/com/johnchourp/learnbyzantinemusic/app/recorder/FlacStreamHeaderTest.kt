package com.johnchourp.learnbyzantinemusic.app.recorder

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class FlacStreamHeaderTest {

    /** `fLaC`, a last-block STREAMINFO header, then STREAMINFO for 44.1 kHz, mono, 16-bit, [total] samples. */
    private fun header(total: Long = 0L, withMarker: Boolean = true): ByteArray {
        val streamInfo = ByteArray(34)
        streamInfo[0] = 0x10; streamInfo[1] = 0x00 // min block 4096
        streamInfo[2] = 0x10; streamInfo[3] = 0x00 // max block 4096
        // 20-bit rate 44100 (0x0AC44) · 3-bit channels-1 (0) · 5-bit bps-1 (15) · 36-bit total
        val packed = (44_100L shl 44) or (0L shl 41) or (15L shl 36) or total
        for (i in 0 until 8) streamInfo[10 + i] = (packed ushr (56 - 8 * i)).toByte()
        val block = byteArrayOf(0x80.toByte(), 0x00, 0x00, 34) + streamInfo
        return if (withMarker) FlacStreamHeader.MARKER + block else block
    }

    @Test
    fun theFixtureIsARealStreamInfo() {
        assertTrue(FlacStreamHeader.hasStreamInfo(header()))
        assertEquals(0L, FlacStreamHeader.totalSamples(header()))
        assertEquals(1_234_567L, FlacStreamHeader.totalSamples(header(1_234_567L)))
    }

    @Test
    fun thePatchWritesTheCountAndKeepsBitsPerSample() {
        val original = header(total = 0L)
        for (total in listOf(1L, 88_200L, 158_760_000L, FlacStreamHeader.MAX_TOTAL_SAMPLES)) {
            val patched = original.copyOf()
            val at = FlacStreamHeader.TOTAL_SAMPLES_OFFSET
            FlacStreamHeader.totalSamplesPatch(patched[at], total).copyInto(patched, at)
            assertEquals(total, FlacStreamHeader.totalSamples(patched))
            // Everything but the 36-bit field is untouched: same as a header built with that count.
            assertArrayEquals("total $total", header(total), patched)
        }
    }

    @Test
    fun assembleJoinsSplitConfigAndAddsAMissingMarker() {
        val full = header(total = 0L)
        assertArrayEquals(full, FlacStreamHeader.assemble(listOf(full)))
        assertArrayEquals(full, FlacStreamHeader.assemble(listOf(full.copyOfRange(0, 4), full.copyOfRange(4, full.size))))
        assertArrayEquals(full, FlacStreamHeader.assemble(listOf(header(withMarker = false))))
    }

    @Test
    fun aHeaderMadeForAnEncoderThatGivesNoneIsTheSameStreamInfoAndAnEmptyLastBlock() {
        val made = FlacStreamHeader.streamInfo(blockSize = 4_096, sampleRate = 44_100)
        // An older Android (7) looks for exactly these eight bytes: a STREAMINFO that is not the last block.
        assertArrayEquals(FlacStreamHeader.MARKER + byteArrayOf(0, 0, 0, 34), made.copyOf(8))
        assertArrayEquals(header(total = 0L).drop(8).toByteArray(), made.copyOfRange(8, 42))
        assertArrayEquals(byteArrayOf(0x81.toByte(), 0, 0, 0), made.copyOfRange(42, made.size))
        assertTrue(FlacStreamHeader.hasStreamInfo(made))
    }

    /** The start of a first frame: the sync code, the block size's code, 44.1 kHz, mono 16-bit, number 0, two more bytes. */
    private fun frame(blockSizeCode: Int, fifth: Int = 0, sixth: Int = 0, second: Int = 0xF8) =
        intArrayOf(0xFF, second, (blockSizeCode shl 4) or 9, 8, 0, fifth, sixth).map(Int::toByte).toByteArray()

    @Test
    fun theFirstFrameTellsTheBlockSize() {
        val byCode = mapOf(1 to 192, 2 to 576, 3 to 1_152, 5 to 4_608, 8 to 256, 12 to 4_096, 15 to 32_768)
        byCode.forEach { (code, size) -> assertEquals("code $code", size, FlacStreamHeader.firstBlockSize(frame(code))) }
        assertEquals(4_608, FlacStreamHeader.firstBlockSize(frame(5, second = 0xF9)))
        assertEquals(100, FlacStreamHeader.firstBlockSize(frame(6, fifth = 99)))
        assertEquals(1_000, FlacStreamHeader.firstBlockSize(frame(7, fifth = 0x03, sixth = 0xE7)))
    }

    @Test
    fun whatIsNotAFrameHasNoBlockSize() {
        assertNull(FlacStreamHeader.firstBlockSize(frame(0)))
        assertNull(FlacStreamHeader.firstBlockSize(frame(5, second = 0xE0)))
        assertNull(FlacStreamHeader.firstBlockSize(header()))
        assertNull(FlacStreamHeader.firstBlockSize(frame(5).copyOf(6)))
    }

    @Test
    fun onlyAFullStreamInfoIsConsideredPatchable() {
        assertFalse(FlacStreamHeader.hasStreamInfo(FlacStreamHeader.MARKER))
        assertFalse(FlacStreamHeader.hasStreamInfo(header(withMarker = false)))
        val vorbisFirst = header().copyOf().also { it[4] = 0x84.toByte() } // block type 4
        assertFalse(FlacStreamHeader.hasStreamInfo(vorbisFirst))
    }

    @Test(expected = IllegalArgumentException::class)
    fun aCountBeyond36BitsIsRefused() {
        FlacStreamHeader.totalSamplesPatch(0, FlacStreamHeader.MAX_TOTAL_SAMPLES + 1)
    }
}
