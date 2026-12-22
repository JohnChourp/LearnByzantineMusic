package com.johnchourp.learnbyzantinemusic.calendar

import com.johnchourp.learnbyzantinemusic.docs.KotlinSource
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.time.LocalDate
import java.util.Locale

/** A month beside a day: «9 Δεκεμβρίου 2026» (ClickUp `1amndjnuyf7`). */
class DayMonthYearFormatTest {

    private val greek = Locale.forLanguageTag("el")

    @Test
    fun greekWritesTheMonthInTheGenitiveBesideADay() {
        val format = dayMonthYearFormatter(greek)
        assertEquals(
            listOf(
                "9 Ιανουαρίου 2026",
                "9 Φεβρουαρίου 2026",
                "9 Μαρτίου 2026",
                "9 Απριλίου 2026",
                "9 Μαΐου 2026",
                "9 Ιουνίου 2026",
                "9 Ιουλίου 2026",
                "9 Αυγούστου 2026",
                "9 Σεπτεμβρίου 2026",
                "9 Οκτωβρίου 2026",
                "9 Νοεμβρίου 2026",
                "9 Δεκεμβρίου 2026",
            ),
            (1..12).map { LocalDate.of(2026, it, 9).format(format) },
        )
    }

    @Test
    fun theDayOfTheWeekGoesBeforeIt() {
        val date = LocalDate.of(2026, 12, 9)
        assertEquals("Τετάρτη, 9 Δεκεμβρίου 2026", date.format(dayMonthYearFormatter(greek, beforeDay = "EEEE, ")))
        assertEquals(
            "Wednesday, 9 December 2026",
            date.format(dayMonthYearFormatter(Locale.ENGLISH, beforeDay = "EEEE, ")),
        )
    }

    /**
     * The tests run on the JDK's `java.time`, where `d MMMM` is right, and not on the one the app carries, where it is
     * wrong. So no test of the text can catch the pattern coming back, and this reads the source.
     */
    @Test
    fun theCalendarLeavesNoMonthBesideADayToThePattern() {
        val file = File(KotlinSource.mainRoot, "com/johnchourp/learnbyzantinemusic/calendar/WeeklyModeCalendarActivity.kt")
        val code = KotlinSource.withoutComments(file.readText())
        assertTrue(code.contains("""fullDateFormatter = dayMonthYearFormatter(appLocale, beforeDay = "EEEE, ")"""))
        assertTrue(code.contains("cellDateFormatter = dayMonthYearFormatter(appLocale)"))
        assertFalse("`MMMM` writes «9 Δεκέμβριος» in the app, and `MMM` changes with its library", code.contains("MMM"))
    }
}
