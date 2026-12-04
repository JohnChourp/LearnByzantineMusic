package com.johnchourp.learnbyzantinemusic.app.recorder

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

/**
 * The quick half of ClickUp `869f5x273`: while a recording runs or is paused, the «Ηχογραφήσεις»
 * screen keeps the display on — with it off, the app drops to the background, where Android 9+
 * hands it silence instead of the microphone.
 *
 * The rule is read from the session's state, not from the screen, so a re-created screen keeps it.
 */
class KeepScreenOnTest {

    @get:Rule
    val tmp = TemporaryFolder()

    @Test
    fun theScreenStaysOnWhileRecordingOrPausedAndOnlyThen() {
        assertEquals(
            mapOf(
                RecordingStateUi.IDLE to false,
                RecordingStateUi.RECORDING to true,
                RecordingStateUi.PAUSED to true,
                RecordingStateUi.SAVING to false,
                RecordingStateUi.ERROR to false,
            ),
            RecordingStateUi.entries.associateWith { RecordingSessionState(phase = it).keepsScreenOn },
        )
    }

    @Test
    fun itFollowsARealRecordingFromStartToSaved() {
        val rig = SessionRig(tmp.root)
        try {
            assertFalse(rig.session.state.value.keepsScreenOn)
            rig.session.start(RecordingTarget())
            assertTrue(rig.session.state.value.keepsScreenOn)
            rig.session.pause()
            assertTrue("paused, the recording is still open", rig.session.state.value.keepsScreenOn)
            rig.session.resume()
            rig.session.stop()
            SessionTestKit.awaitPhase(rig.session, RecordingStateUi.IDLE)
            assertFalse(rig.session.state.value.keepsScreenOn)
        } finally {
            rig.close()
        }
    }

    /** The native test read RecordingsActivity; here the plugin applies the rule, for as long as the WebView lives. */
    @Test
    fun thePluginAppliesTheRuleFromTheSessionState() {
        val code = File(
            "src/main/java/com/johnchourp/learnbyzantinemusic/app/recorder/RecorderPlugin.kt",
        ).readText()
        assertTrue("the rule comes from the session's state", code.contains("keepScreenOn(it.keepsScreenOn)"))
        assertTrue(code.contains("addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)"))
        assertTrue(
            "and is lifted again once the recording is over",
            code.contains("clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)"),
        )
    }
}
