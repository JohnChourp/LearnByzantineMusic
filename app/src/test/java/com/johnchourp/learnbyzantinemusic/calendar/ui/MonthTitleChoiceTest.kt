package com.johnchourp.learnbyzantinemusic.calendar.ui

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.util.Locale

/**
 * ClickUp `1amndjnte66`: at the largest text size the Ημερολόγιο's month title showed «Δεκέμβριος»
 * with the year cut off. The title now falls back to the short month («Δεκ 2026»), and when even
 * that does not fit, «Σήμερα» turns icon-only, so the year always stays.
 */
class MonthTitleChoiceTest {

    private val full = "Δεκέμβριος 2026"
    private val short = "Δεκ 2026"

    @Test
    fun `full label is kept when it fits`() {
        assertEquals(MonthTitleFit(full, compactToday = false), fitMonthTitle(full, short, 150, 80, 150))
    }

    @Test
    fun `short label is used when the full one does not fit`() {
        assertEquals(MonthTitleFit(short, compactToday = false), fitMonthTitle(full, short, 150, 80, 100))
    }

    @Test
    fun `today turns icon-only when even the short label does not fit`() {
        assertEquals(MonthTitleFit(short, compactToday = true), fitMonthTitle(full, short, 150, 80, 45))
    }

    @Test
    fun `missing short label keeps the full one`() {
        assertEquals(MonthTitleFit(full, compactToday = false), fitMonthTitle(full, "", 150, 0, 150))
        assertEquals(MonthTitleFit(full, compactToday = true), fitMonthTitle(full, "", 150, 0, 100))
    }

    @Test
    fun `icon-only today keeps 48 dp, so its text takes back only what it adds`() {
        // Wider than 48 dp either way: the text and its gap.
        assertEquals(56, todayTextRoom(textWidth = 52, iconOnlyWidth = 50, gap = 4, minWidth = 48))
        // 12 + 18 + 12 = 42 dp icon-only, drawn 48 dp wide; with «Σήμερα» (52) and the gap, 98.
        assertEquals(50, todayTextRoom(textWidth = 52, iconOnlyWidth = 42, gap = 4, minWidth = 48))
        assertEquals(0, todayTextRoom(textWidth = 2, iconOnlyWidth = 42, gap = 4, minWidth = 48))
        // No least width: the text and its gap.
        assertEquals(56, todayTextRoom(textWidth = 52, iconOnlyWidth = 42, gap = 4, minWidth = 0))
    }

    @Test
    fun `short pattern keeps the year and is shorter for every month`() {
        for (locale in listOf(Locale.forLanguageTag("el"), Locale.ENGLISH)) {
            val fullFormat = DateTimeFormatter.ofPattern(MONTH_TITLE_PATTERN, locale)
            val shortFormat = DateTimeFormatter.ofPattern(MONTH_TITLE_SHORT_PATTERN, locale)
            for (month in 1..12) {
                val ym = YearMonth.of(2026, month)
                val shortLabel = ym.format(shortFormat)
                assertTrue("$locale $month: $shortLabel", shortLabel.endsWith("2026"))
                assertTrue("$locale $month: $shortLabel", shortLabel.length <= ym.format(fullFormat).length)
            }
        }
    }
}
