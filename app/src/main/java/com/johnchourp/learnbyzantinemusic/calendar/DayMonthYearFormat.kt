package com.johnchourp.learnbyzantinemusic.calendar

import java.text.DateFormatSymbols
import java.time.format.DateTimeFormatter
import java.time.format.DateTimeFormatterBuilder
import java.time.temporal.ChronoField
import java.util.Locale

/**
 * `d MMMM yyyy` with the name a month has beside a day, after what [beforeDay] adds: «9 Δεκεμβρίου 2026», not
 * «9 Δεκέμβριος 2026» (ClickUp `1amndjnuyf7`).
 *
 * `MMMM` cannot write it. With `minSdk` below 26 the app carries its own `java.time`, and `desugar_jdk_libs` 2.1.5
 * gives `MMMM` the name a month has on its own, as `LLLL`. The phone's [DateFormatSymbols] has the right one. Where
 * that name is wanted, the pattern asks for it (`LLL`), so a library that tells the two apart changes nothing.
 */
internal fun dayMonthYearFormatter(locale: Locale, beforeDay: String = ""): DateTimeFormatter {
    val names = DateFormatSymbols.getInstance(locale).months
    return DateTimeFormatterBuilder()
        .appendPattern("${beforeDay}d ")
        .appendText(ChronoField.MONTH_OF_YEAR, (1L..12L).associateWith { names[it.toInt() - 1] })
        .appendPattern(" yyyy")
        .toFormatter(locale)
}
