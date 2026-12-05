package com.johnchourp.learnbyzantinemusic.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The native `BackgroundIsonTest`, on the request the page sends (ClickUp 1amndjntq9b, PR 6b). */
class BackgroundIsonStateTest {

    private val choices = listOf(IsonChoice("Νη", 196.0), IsonChoice("Πα", 220.0), IsonChoice("Δι", 293.7))
    private val onPa = IsonRequest("first", "Α΄", choices, index = 1, baseIndex = 1)

    @Test
    fun startsFromSilenceRetunesAMoveAndRestartsANewTimbre() {
        val ison = BackgroundIsonState()
        assertEquals(BackgroundIsonState.Sound.START, ison.play(onPa, "CLEAN", 0))
        assertEquals(BackgroundIsonState.Sound.NONE, ison.play(onPa, "CLEAN", 10))
        assertEquals(BackgroundIsonState.Sound.RETUNE, ison.play(onPa.copy(index = 2), "CLEAN", 20))
        assertEquals(BackgroundIsonState.Sound.START, ison.play(onPa.copy(index = 2), "SOFT", 30))
        assertEquals(BackgroundIsonState.Sound.STOP, ison.stop())
        assertEquals(BackgroundIsonState.Sound.NONE, ison.stop())
    }

    @Test
    fun minusAndPlusWalkTheChoicesAndStayAtTheEnds() {
        val ison = BackgroundIsonState()
        ison.play(onPa, "CLEAN", 0)
        assertEquals(BackgroundIsonState.Sound.RETUNE, ison.move(+1))
        assertEquals("Δι", ison.request?.held?.label)
        assertEquals(BackgroundIsonState.Sound.NONE, ison.move(+1))
        ison.move(-1)
        ison.move(-1)
        assertEquals("Νη", ison.request?.held?.label)
        assertEquals(BackgroundIsonState.Sound.NONE, ison.move(-1))
        assertEquals(BackgroundIsonState.Sound.NONE, BackgroundIsonState().move(+1))
    }

    @Test
    fun stopsAfterAnHourFromItsStartNotFromAMove() {
        val ison = BackgroundIsonState(maxPlayMillis = 1_000)
        ison.play(onPa, "CLEAN", 0)
        ison.move(+1)
        ison.play(onPa.copy(index = 0), "CLEAN", 900)
        assertEquals(100L, ison.millisUntilTimeUp(900))
        assertFalse(ison.isTimeUp(999))
        assertTrue(ison.isTimeUp(1_000))
        ison.stop()
        assertNull(ison.millisUntilTimeUp(1_000))
        ison.play(onPa, "CLEAN", 5_000)
        assertFalse(ison.isTimeUp(5_500))
    }

    @Test
    fun unpluggedHeadphonesStopIt() {
        val ison = BackgroundIsonState()
        ison.play(onPa, "CLEAN", 0)
        assertEquals(BackgroundIsonState.Sound.STOP, ison.onBecomingNoisy())
        assertNull(ison.request)
    }
}
