package com.johnchourp.learnbyzantinemusic.app

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class IsonStartsTest {
    @Test
    fun aReceivedPlayLetsTheServiceEnd() {
        val starts = IsonStarts()
        starts.sending()
        starts.received()
        assertTrue(starts.allReceived())
    }

    @Test
    fun aPlayStillOnItsWayKeepsTheServiceStoppable() {
        val starts = IsonStarts()
        starts.sending()
        starts.received()
        // Off and on again: the old instance ends after the new play was sent, before it arrived.
        starts.sending()
        assertFalse(starts.allReceived())
        starts.received()
        assertTrue(starts.allReceived())
    }

    @Test
    fun aStartNeverSentIsNotWaitedFor() {
        val starts = IsonStarts()
        starts.sending()
        starts.notSent()
        assertTrue(starts.allReceived())
    }
}
