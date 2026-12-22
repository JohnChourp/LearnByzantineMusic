package com.johnchourp.learnbyzantinemusic.calendar

import com.johnchourp.learnbyzantinemusic.docs.KotlinSource
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.time.Duration
import java.time.ZoneId
import java.time.ZonedDateTime

/** When the calendar's «σήμερα» moves on (ClickUp `1amndjnuxw8`). */
class NextDayTest {

    private val athens = ZoneId.of("Europe/Athens")

    private fun athens(year: Int, month: Int, day: Int, hour: Int, minute: Int): ZonedDateTime =
        ZonedDateTime.of(year, month, day, hour, minute, 0, 0, athens)

    @Test
    fun theNextDayBeginsAtMidnight() {
        assertEquals(Duration.ofMinutes(1), untilNextDay(athens(2026, 12, 9, 23, 59)))
        assertEquals(Duration.ofHours(12), untilNextDay(athens(2026, 12, 31, 12, 0)))
    }

    @Test
    fun atMidnightItselfTheNextDayIsAWholeDayAway() {
        assertEquals(Duration.ofHours(24), untilNextDay(athens(2026, 12, 10, 0, 0)))
    }

    @Test
    fun theDaysTheClocksChangeAreAnHourShorterOrLonger() {
        assertEquals(Duration.ofHours(23), untilNextDay(athens(2026, 3, 29, 0, 0)))
        assertEquals(Duration.ofHours(25), untilNextDay(athens(2026, 10, 25, 0, 0)))
    }

    /**
     * No unit test here can start an Activity (there is no Robolectric), so this reads its source. The clock is read
     * once, before the day is drawn: read again after it, a midnight in between would leave the old day marked.
     */
    @Test
    fun theCalendarRebuildsWheneverItIsShownAndAtMidnight() {
        val file = File(KotlinSource.mainRoot, "com/johnchourp/learnbyzantinemusic/calendar/WeeklyModeCalendarActivity.kt")
        val code = KotlinSource.withoutComments(file.readText())
        val loop = Regex(
            """repeatOnLifecycle\(Lifecycle\.State\.STARTED\)\s*\{\s*while\s*\(true\)\s*\{\s*val now = ZonedDateTime\.now\(\)\s*rebuildState\(\)\s*delay\(untilNextDay\(now\)""",
        )
        assertTrue("WeeklyModeCalendarActivity no longer follows the day while it is shown", loop.containsMatchIn(code))
    }
}
