package com.johnchourp.learnbyzantinemusic.calendar

import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.LocalDate
import java.time.YearMonth

class CalendarOpeningSelectionTest {

    private val today = LocalDate.of(2026, 11, 29)

    @Test
    fun aFreshOpenStartsFromToday() {
        assertEquals(
            CalendarSelection(today, YearMonth.of(2026, 11)),
            CalendarOpeningSelection.resolve(savedDate = null, savedMonth = null, today = today),
        )
    }

    @Test
    fun aRecreationKeepsTheChosenDateAndMonth() {
        // The device check of the ticket: 22/12/2026 chosen, process killed, back to the calendar.
        assertEquals(
            CalendarSelection(LocalDate.of(2026, 12, 22), YearMonth.of(2026, 12)),
            CalendarOpeningSelection.resolve("2026-12-22", "2026-12", today),
        )
    }

    @Test
    fun aMissingMonthFollowsTheSavedDate() {
        assertEquals(
            CalendarSelection(LocalDate.of(2027, 1, 3), YearMonth.of(2027, 1)),
            CalendarOpeningSelection.resolve("2027-01-03", null, today),
        )
    }

    @Test
    fun aMonthThatDoesNotHoldTheDateIsReplacedByTheDatesMonth() {
        assertEquals(
            CalendarSelection(LocalDate.of(2026, 12, 7), YearMonth.of(2026, 12)),
            CalendarOpeningSelection.resolve("2026-12-07", "2027-03", today),
        )
    }

    @Test
    fun anUnreadableDateFallsBackToToday() {
        assertEquals(
            CalendarSelection(today, YearMonth.of(2026, 11)),
            CalendarOpeningSelection.resolve("22/11/2026", "2026-11", today),
        )
    }
}
