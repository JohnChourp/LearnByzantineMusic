package com.johnchourp.learnbyzantinemusic.modes

import android.media.AudioDeviceInfo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * ClickUp `1amndjnrp3y`: «Πού είμαι» says «βάλε ακουστικά» only while it listens, the ison sounds,
 * and media plays from the phone's own speaker (operator decision 2026-11-30).
 */
class SpeakerIsonHintTest {

    private val phoneOnly = listOf(
        AudioDeviceInfo.TYPE_BUILTIN_EARPIECE,
        AudioDeviceInfo.TYPE_BUILTIN_SPEAKER,
        AudioDeviceInfo.TYPE_TELEPHONY,
    )

    @Test
    fun thePhoneAloneIsTheSpeaker() {
        assertTrue(SpeakerIsonHint.playsFromPhoneSpeaker(phoneOnly))
    }

    @Test
    fun everyHeadphoneKindTakesMediaAwayFromTheSpeaker() {
        val kinds = listOf(
            AudioDeviceInfo.TYPE_WIRED_HEADSET,
            AudioDeviceInfo.TYPE_WIRED_HEADPHONES,
            AudioDeviceInfo.TYPE_BLUETOOTH_A2DP,
            AudioDeviceInfo.TYPE_USB_HEADSET,
            AudioDeviceInfo.TYPE_HEARING_AID,
            AudioDeviceInfo.TYPE_BLE_HEADSET,
            AudioDeviceInfo.TYPE_BLE_SPEAKER,
        )
        // Guards the loop: the constants must be distinct real values, not stubs that all read 0.
        assertEquals(kinds.size, kinds.toSet().size)
        for (kind in kinds) {
            assertFalse("type $kind", SpeakerIsonHint.playsFromPhoneSpeaker(phoneOnly + kind))
        }
    }

    @Test
    fun aCallOnlyBluetoothHeadsetLeavesMediaOnTheSpeaker() {
        // SCO carries calls, not media: the ison still plays from the speaker.
        assertTrue(SpeakerIsonHint.playsFromPhoneSpeaker(phoneOnly + AudioDeviceInfo.TYPE_BLUETOOTH_SCO))
    }

    @Test
    fun theHintNeedsListeningIsonAndSpeakerTogether() {
        assertTrue(SpeakerIsonHint.shows(listening = true, isonOn = true, onPhoneSpeaker = true))
        assertFalse(SpeakerIsonHint.shows(listening = true, isonOn = false, onPhoneSpeaker = true))
        assertFalse(SpeakerIsonHint.shows(listening = false, isonOn = true, onPhoneSpeaker = true))
        assertFalse(SpeakerIsonHint.shows(listening = true, isonOn = true, onPhoneSpeaker = false))
    }
}
