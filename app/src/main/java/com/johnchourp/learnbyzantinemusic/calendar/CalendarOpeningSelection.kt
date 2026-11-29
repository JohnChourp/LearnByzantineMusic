package com.johnchourp.learnbyzantinemusic.calendar

import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeParseException

/**
 * Which date and month the calendar shows when it opens (ClickUp `1amndjnkc88`).
 *
 * The screen is recreated on rotation, on a language or theme change and after Android ends the
 * process in the background. Before this, every recreation started again from today and the user
 * lost the week they had chosen — for example on the way back from «Αναστάσιμα του ήχου». The
 * activity now saves the selection in its instance state and this function decides what to show:
 *
 * - a saved, readable selection wins;
 * - otherwise (a fresh open from the home screen, or an unreadable value) the calendar opens on
 *   [today], as before.
 *
 * The selected date always lies inside the visible month, the invariant the activity keeps when the
 * user changes month. A saved pair that breaks it shows the date's own month. The saved month is
 * therefore only a cross-check today: it never changes the result while that invariant holds. It is
 * kept so that a future screen able to show another month than the selected date's has the value
 * saved already — and this function is the one place to relax the check then.
 */
internal data class CalendarSelection(val date: LocalDate, val month: YearMonth)

internal object CalendarOpeningSelection {

    fun resolve(savedDate: String?, savedMonth: String?, today: LocalDate): CalendarSelection {
        val date = savedDate?.let(::parseDate) ?: return CalendarSelection(today, YearMonth.from(today))
        val month = savedMonth?.let(::parseMonth)?.takeIf { it == YearMonth.from(date) }
        return CalendarSelection(date, month ?: YearMonth.from(date))
    }

    private fun parseDate(value: String): LocalDate? =
        try {
            LocalDate.parse(value)
        } catch (_: DateTimeParseException) {
            null
        }

    private fun parseMonth(value: String): YearMonth? =
        try {
            YearMonth.parse(value)
        } catch (_: DateTimeParseException) {
            null
        }
}
