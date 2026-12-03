package com.johnchourp.learnbyzantinemusic.calendar.ui

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.util.Locale

/**
 * ClickUp `1amndjnte66`: at the largest text size the Ημερολόγιο's month title showed «Δεκέμβριος»
 * with the year cut off. The title now falls back to the short month («Δεκ 2026») when the full
 * label does not fit, so the year always stays.
 */
class MonthTitleChoiceTest {

    @Test
    fun `full label is kept when it fits`() {
        assertEquals("Δεκέμβριος 2026", chooseMonthTitle("Δεκέμβριος 2026", "Δεκ 2026") { true })
    }

    @Test
    fun `short label is used when the full one does not fit`() {
        assertEquals("Δεκ 2026", chooseMonthTitle("Δεκέμβριος 2026", "Δεκ 2026") { it.length <= 10 })
    }

    @Test
    fun `missing short label keeps the full one`() {
        assertEquals("Δεκέμβριος 2026", chooseMonthTitle("Δεκέμβριος 2026", "") { false })
    }

    @Test
    fun `short pattern keeps the year and is shorter for every month`() {
        for (locale in listOf(Locale.forLanguageTag("el"), Locale.ENGLISH)) {
            val full = DateTimeFormatter.ofPattern("LLLL yyyy", locale)
            val short = DateTimeFormatter.ofPattern("LLL yyyy", locale)
            for (month in 1..12) {
                val ym = YearMonth.of(2026, month)
                val shortLabel = ym.format(short)
                assertTrue("$locale $month: $shortLabel", shortLabel.endsWith("2026"))
                assertTrue("$locale $month: $shortLabel", shortLabel.length <= ym.format(full).length)
            }
        }
    }
}
