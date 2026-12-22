package com.johnchourp.learnbyzantinemusic.calendar

import android.content.Intent
import android.os.Bundle
import androidx.activity.compose.setContent
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import com.johnchourp.learnbyzantinemusic.BaseActivity
import com.johnchourp.learnbyzantinemusic.R
import com.johnchourp.learnbyzantinemusic.anastasimatarion.AnastasimatarionActivity
import com.johnchourp.learnbyzantinemusic.anastasimatarion.AnastasimatarionWeekMode
import com.johnchourp.learnbyzantinemusic.calendar.ui.CelebrationUi
import com.johnchourp.learnbyzantinemusic.calendar.ui.DayCellUi
import com.johnchourp.learnbyzantinemusic.calendar.ui.MONTH_TITLE_PATTERN
import com.johnchourp.learnbyzantinemusic.calendar.ui.MONTH_TITLE_SHORT_PATTERN
import com.johnchourp.learnbyzantinemusic.calendar.ui.MonthGridUi
import com.johnchourp.learnbyzantinemusic.calendar.ui.ReadingRefUi
import com.johnchourp.learnbyzantinemusic.calendar.ui.WeeklyModeCalendarScreen
import com.johnchourp.learnbyzantinemusic.calendar.ui.WeeklyModeCalendarUiState
import com.johnchourp.learnbyzantinemusic.ui.theme.LbmTheme
import java.time.LocalDate
import java.time.YearMonth
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.min

/**
 * Host for the redesigned «Ημερολόγιο Ήχου Εβδομάδας» screen. Owns the real state (selected date,
 * visible month, repository, tone cycle) and rebuilds an immutable [WeeklyModeCalendarUiState] after
 * every interaction; the Compose [WeeklyModeCalendarScreen] is a pure renderer of it. All locale
 * formatting happens here, where the context is already wrapped with the user's language/font scale.
 *
 * **«Σήμερα» follows the clock, the selection does not** (ClickUp `1amndjnuxw8`): the state is also
 * rebuilt each time the screen is shown and at midnight while it is, so the mark is on the real day.
 * The day the user is looking at is theirs and stays.
 */
class WeeklyModeCalendarActivity : BaseActivity() {

    private val toneCycle = LiturgicalToneCycle()
    /** Null until the shared dataset has been parsed in the background; the screen shows loading until then. */
    private var celebrationsRepository: CalendarCelebrationsRepository? = null

    private lateinit var appLocale: Locale
    private lateinit var monthYearFormatter: DateTimeFormatter
    private lateinit var monthOnlyFormatter: DateTimeFormatter
    private lateinit var monthShortFormatter: DateTimeFormatter
    private lateinit var monthShortYearFormatter: DateTimeFormatter
    private lateinit var fullDateFormatter: DateTimeFormatter
    private lateinit var weekRangeFormatter: DateTimeFormatter
    private lateinit var cellDateFormatter: DateTimeFormatter

    private var selectedDate: LocalDate = LocalDate.now()
    private var visibleMonth: YearMonth = YearMonth.from(selectedDate)

    private var uiState by mutableStateOf(WeeklyModeCalendarUiState())

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        appLocale = resolveCurrentLocale()
        monthYearFormatter = DateTimeFormatter.ofPattern(MONTH_TITLE_PATTERN, appLocale)
        monthOnlyFormatter = DateTimeFormatter.ofPattern("LLLL", appLocale)
        monthShortFormatter = DateTimeFormatter.ofPattern("LLL", appLocale)
        monthShortYearFormatter = DateTimeFormatter.ofPattern(MONTH_TITLE_SHORT_PATTERN, appLocale)
        fullDateFormatter = DateTimeFormatter.ofPattern("EEEE, d MMMM yyyy", appLocale)
        weekRangeFormatter = DateTimeFormatter.ofPattern("d MMM yyyy", appLocale)
        cellDateFormatter = DateTimeFormatter.ofPattern("d MMMM yyyy", appLocale)
        // A recreation (rotation, language or theme change, process death) keeps the chosen date.
        CalendarOpeningSelection.resolve(
            savedDate = savedInstanceState?.getString(STATE_SELECTED_DATE),
            savedMonth = savedInstanceState?.getString(STATE_VISIBLE_MONTH),
            today = LocalDate.now(),
        ).let { opening ->
            selectedDate = opening.date
            visibleMonth = opening.month
        }

        rebuildState()

        setContent {
            LbmTheme(palette = currentPalette()) {
                WeeklyModeCalendarScreen(
                    state = uiState,
                    onBack = ::finish,
                    onPrevMonth = { moveMonth(-1) },
                    onNextMonth = { moveMonth(1) },
                    onToday = ::jumpToToday,
                    onSelectDay = ::selectDay,
                    onPickMonth = ::pickMonth,
                    onOpenReading = ::openReadingTextPage,
                    onOpenAnastasimatarion = ::openAnastasimatarion,
                )
            }
        }

        lifecycleScope.launch {
            celebrationsRepository = CalendarCelebrationsRepository.load(this@WeeklyModeCalendarActivity)
            rebuildState()
        }

        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                while (true) {
                    // Read before the day is drawn: a midnight in between then ends the wait at once, not a day later.
                    val now = ZonedDateTime.now()
                    rebuildState()
                    // The extra millisecond: the wait is cut to whole ones, and must not end before midnight.
                    delay(untilNextDay(now).toMillis() + 1)
                }
            }
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putString(STATE_SELECTED_DATE, selectedDate.toString())
        outState.putString(STATE_VISIBLE_MONTH, visibleMonth.toString())
    }

    private fun moveMonth(deltaMonths: Long) {
        visibleMonth = visibleMonth.plusMonths(deltaMonths)
        val clampedDay = min(selectedDate.dayOfMonth, visibleMonth.lengthOfMonth())
        selectedDate = visibleMonth.atDay(clampedDay)
        rebuildState()
    }

    private fun jumpToToday() {
        selectedDate = LocalDate.now()
        visibleMonth = YearMonth.from(selectedDate)
        rebuildState()
    }

    private fun selectDay(day: Int) {
        val clampedDay = day.coerceIn(1, visibleMonth.lengthOfMonth())
        selectedDate = visibleMonth.atDay(clampedDay)
        rebuildState()
    }

    private fun pickMonth(year: Int, month: Int) {
        visibleMonth = YearMonth.of(year, month)
        val clampedDay = min(selectedDate.dayOfMonth, visibleMonth.lengthOfMonth())
        selectedDate = visibleMonth.atDay(clampedDay)
        rebuildState()
    }

    private fun openAnastasimatarion(modeKey: String) {
        startActivity(AnastasimatarionActivity.intent(this, modeKey))
    }

    private fun openReadingTextPage(readingId: String) {
        val intent = Intent(this, ReadingTextActivity::class.java).apply {
            putExtra(ReadingTextActivity.EXTRA_READING_ID, readingId)
            putExtra(ReadingTextActivity.EXTRA_DATE, selectedDate.toString())
        }
        startActivity(intent)
    }

    private fun rebuildState() {
        val monthLabel = capitalizeLabel(visibleMonth.format(monthYearFormatter))
        val tone = toneCycle.resolveTone(selectedDate)
        val repository = celebrationsRepository
        val celebrations = repository?.getCelebrations(selectedDate)?.sortedBy { it.priority }.orEmpty()
        val primary = celebrations.firstOrNull()
        val extras = celebrations.drop(1)
        val readings = repository?.getDayReadings(selectedDate)
            ?: CalendarDayReadings(apostle = emptyList(), gospel = emptyList())

        uiState = WeeklyModeCalendarUiState(
            monthLabel = monthLabel,
            monthShortLabel = capitalizeLabel(visibleMonth.format(monthShortYearFormatter)),
            monthContentDescription = getString(
                R.string.weekly_mode_calendar_open_picker_content_description,
                monthLabel,
            ),
            visibleYear = visibleMonth.year,
            visibleMonthValue = visibleMonth.monthValue,
            monthNames = (1..12).map { capitalizeLabel(YearMonth.of(2000, it).format(monthOnlyFormatter)) },
            monthShortNames = (1..12).map { capitalizeLabel(YearMonth.of(2000, it).format(monthShortFormatter)) },
            minYear = MIN_PICKER_YEAR,
            maxYear = MAX_PICKER_YEAR,
            monthGrid = buildMonthGrid(repository),
            selectedDay = selectedDate.dayOfMonth,
            toneLabel = toneLabel(tone),
            anastasimatarionModeKey = AnastasimatarionWeekMode.modeKeyOf(tone),
            weekRangeLabel = getString(
                R.string.weekly_mode_calendar_week_range_template,
                tone.weekStart.format(weekRangeFormatter),
                tone.weekEnd.format(weekRangeFormatter),
            ),
            selectedDateLabel = capitalizeLabel(selectedDate.format(fullDateFormatter)),
            datasetLoading = repository == null,
            primaryCelebration = primary?.toUi() ?: CelebrationUi(),
            extraCelebrations = extras.map { it.toUi() },
            apostleReadings = readings.apostle.map { ReadingRefUi(it.id, it.reference) },
            gospelReadings = readings.gospel.map { ReadingRefUi(it.id, it.reference) },
            readingsEmpty = repository != null && readings.apostle.isEmpty() && readings.gospel.isEmpty(),
            coverageNoticeRes = repository?.let(::coverageNoticeRes),
        )
    }

    /**
     * The tone card's headline. The periods without a tone of the week say so by name, rather than
     * leaving the headline empty or showing a tone that is not sung.
     */
    private fun toneLabel(tone: WeeklyToneResult): String {
        val toneName = tone.toneNameRes?.let { getString(it) }.orEmpty()
        return when (tone.kind) {
            LiturgicalToneKind.WEEKLY -> toneName
            LiturgicalToneKind.BRIGHT_WEEK_DAY -> getString(R.string.weekly_mode_calendar_tone_bright_week, toneName)
            LiturgicalToneKind.HOLY_WEEK -> getString(R.string.weekly_mode_calendar_tone_none_holy_week)
            LiturgicalToneKind.PENTECOST_WEEK -> getString(R.string.weekly_mode_calendar_tone_none_pentecost_week)
        }
    }

    /**
     * The notice for the visible month, or null when the dataset covers it fully.
     *
     * Read from the dataset every time rather than cached: filling a month is an asset change, and a
     * cached answer would keep claiming the old coverage until the process restarted.
     */
    private fun coverageNoticeRes(repository: CalendarCelebrationsRepository): Int? =
        when (repository.getMonthCoverage(visibleMonth)) {
            CalendarMonthCoverage.COMPLETE ->
                if (repository.getReadingsCoverage(visibleMonth) == CalendarMonthCoverage.COMPLETE) {
                    null
                } else {
                    R.string.weekly_mode_calendar_coverage_readings_missing
                }
            CalendarMonthCoverage.PARTIAL -> R.string.weekly_mode_calendar_coverage_partial
            CalendarMonthCoverage.NONE -> R.string.weekly_mode_calendar_coverage_none
        }

    /** Day markers appear once [repository] is loaded; until then the grid shows plain days. */
    private fun buildMonthGrid(repository: CalendarCelebrationsRepository?): MonthGridUi {
        val today = LocalDate.now()
        val firstDayOfMonth = visibleMonth.atDay(1)
        val leadingEmptyCells = firstDayOfMonth.dayOfWeek.value % 7

        val cells = ArrayList<DayCellUi?>(leadingEmptyCells + visibleMonth.lengthOfMonth())
        repeat(leadingEmptyCells) { cells.add(null) }
        for (day in 1..visibleMonth.lengthOfMonth()) {
            val date = visibleMonth.atDay(day)
            val markerType = repository?.getCelebrations(date)
                ?.firstOrNull { it.type != CalendarCelebrationType.NORMAL_DAY }
                ?.type
            val baseDescription = date.format(cellDateFormatter)
            val description = if (markerType != null) {
                "$baseDescription, ${getString(typeLabelRes(markerType))}"
            } else {
                baseDescription
            }
            cells.add(
                DayCellUi(
                    day = day,
                    isToday = date == today,
                    markerType = markerType,
                    contentDescription = description,
                ),
            )
        }
        // Pad the final week to a full row of 7 so the grid stays aligned.
        while (cells.size % 7 != 0) cells.add(null)

        return MonthGridUi(
            monthKey = visibleMonth.year * 12 + (visibleMonth.monthValue - 1),
            weeks = cells.chunked(7),
        )
    }

    private fun CalendarCelebration.toUi(): CelebrationUi =
        CelebrationUi(type = type, title = title, description = description)

    private fun typeLabelRes(type: CalendarCelebrationType): Int = when (type) {
        CalendarCelebrationType.PUBLIC_HOLIDAY -> R.string.weekly_mode_calendar_type_public_holiday
        CalendarCelebrationType.HALF_HOLIDAY -> R.string.weekly_mode_calendar_type_half_holiday
        CalendarCelebrationType.RELIGIOUS_OBSERVANCE -> R.string.weekly_mode_calendar_type_religious_observance
        CalendarCelebrationType.NORMAL_DAY -> R.string.weekly_mode_calendar_type_normal_day
    }

    private fun capitalizeLabel(value: String): String = value.replaceFirstChar { char ->
        if (char.isLowerCase()) char.titlecase(appLocale) else char.toString()
    }

    private fun resolveCurrentLocale(): Locale {
        val locales = resources.configuration.locales
        return if (!locales.isEmpty) locales[0] else Locale.getDefault()
    }

    private companion object {
        const val MIN_PICKER_YEAR = 1900
        const val MAX_PICKER_YEAR = 2100
        const val STATE_SELECTED_DATE = "selected_date"
        const val STATE_VISIBLE_MONTH = "visible_month"
    }
}
