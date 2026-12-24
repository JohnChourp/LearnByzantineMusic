package com.johnchourp.learnbyzantinemusic.app.recorder

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Android 7's FLAC encoder refuses an input buffer over 4 608 bytes, and the recording was saved as WAV (1amndjnxbc1). */
class AudioTranscoderInputSizeTest {
    @Test
    fun `FLAC asks for no more than Android 7's encoder takes`() {
        assertTrue(AudioTranscoder.maxInputBytes(RecordingFormatOption.FLAC) <= 4_608)
    }

    @Test
    fun `every format asks for whole 16-bit samples`() {
        RecordingFormatOption.entries.forEach { assertEquals(it.name, 0, AudioTranscoder.maxInputBytes(it) % 2) }
    }

    @Test
    fun `the other formats keep the size they had`() {
        listOf(RecordingFormatOption.M4A, RecordingFormatOption.AAC, RecordingFormatOption.OPUS)
            .forEach { assertEquals(it.name, 8_192, AudioTranscoder.maxInputBytes(it)) }
    }
}
