package com.johnchourp.learnbyzantinemusic.app.recorder

import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.time.LocalDateTime
import java.time.ZoneId

/**
 * What the Ionic port changes in the native recorder (ClickUp 1amndjntq9a, PR 2a); the rest is the native tests,
 * copied with their package changed.
 */
class RecorderAdaptationsTest {

    @get:Rule
    val tmp = TemporaryFolder()

    private lateinit var rig: SessionRig

    @Before
    fun setUp() {
        rig = SessionRig(tmp.root)
    }

    @After
    fun tearDown() = rig.close()

    /** The native loop read errors at full speed forever; here a failing microphone stops and saves the recording. */
    @Test
    fun aMicrophoneThatFailsStopsAndSavesInsteadOfSpinning() {
        assertTrue(rig.session.start(RecordingTarget()))
        rig.record(SessionTestKit.pcm(8_000))
        rig.microphone.failing = true

        SessionTestKit.awaitPhase(rig.session, RecordingStateUi.IDLE)
        assertEquals(RecordingEvent.Saved("${SessionRig.baseName}.flac", null), rig.session.state.value.lastEvent)
        assertEquals(listOf("${SessionRig.baseName}.flac"), rig.folder.dir.list()!!.toList())
        assertTrue("the microphone is given back", rig.microphone.released)
        assertEquals(emptyList<java.io.File>(), rig.captureFiles())
    }

    /** Decision 3 of subtask 00: FLAC (default), WAV, AAC and M4A are recorded; MP3 and opus become M4A. */
    @Test
    fun theStoredFormatRecordsAsTheTypeScriptSideSays() {
        assertEquals(RecordingFormatOption.FLAC, RecordingFormatOption.forRecording(null))
        assertEquals(RecordingFormatOption.FLAC, RecordingFormatOption.forRecording(""))
        assertEquals(RecordingFormatOption.FLAC, RecordingFormatOption.forRecording("VORBIS"))
        assertEquals(RecordingFormatOption.WAV, RecordingFormatOption.forRecording("WAV"))
        assertEquals(RecordingFormatOption.AAC, RecordingFormatOption.forRecording("aac"))
        assertEquals(RecordingFormatOption.M4A, RecordingFormatOption.forRecording("M4A"))
        assertEquals(RecordingFormatOption.M4A, RecordingFormatOption.forRecording("MP3"))
        assertEquals(RecordingFormatOption.M4A, RecordingFormatOption.forRecording("OPUS"))
        listOf(21, 29, 36).forEach { sdk ->
            assertFalse(RecordingFormatOption.MP3.isRecordableOn(sdk))
            assertFalse(RecordingFormatOption.OPUS.isRecordableOn(sdk))
            assertTrue(RecordingFormatOption.FLAC.isRecordableOn(sdk))
        }
    }

    /** The «πρόσφατες» entry's createdTs, from the name as the native `RecordingDocumentOps` reads it. */
    @Test
    fun theNameGivesTheCreationTime() {
        val expected = LocalDateTime.of(2026, 12, 4, 9, 5, 7).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
        assertEquals(expected, FinishedSaves.creationLikeTimestamp("recording_20261204_090507.flac"))
        assertNull(FinishedSaves.creationLikeTimestamp("recording_20261204_090507"))
        assertNull(FinishedSaves.creationLikeTimestamp("take_20261204_090507.flac"))
        assertNull(FinishedSaves.creationLikeTimestamp("recording_20261340_090507.flac"))
    }

    /** A tap opens the page; the same intent restored from recents after the process died does not, again. */
    @Test
    fun onlyAFreshTapOpensTheRecordingsPage() {
        assertTrue(RecordingNotification.isFreshTap(android.content.Intent.FLAG_ACTIVITY_NEW_TASK))
        assertFalse(
            RecordingNotification.isFreshTap(
                android.content.Intent.FLAG_ACTIVITY_NEW_TASK or android.content.Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY,
            ),
        )
    }
}
