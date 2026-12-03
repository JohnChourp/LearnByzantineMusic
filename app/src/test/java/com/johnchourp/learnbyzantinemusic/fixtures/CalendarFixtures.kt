package com.johnchourp.learnbyzantinemusic.fixtures

import com.johnchourp.learnbyzantinemusic.calendar.CalendarCelebration
import com.johnchourp.learnbyzantinemusic.calendar.CalendarCelebrationsRepository
import com.johnchourp.learnbyzantinemusic.calendar.CalendarOpeningSelection
import com.johnchourp.learnbyzantinemusic.calendar.CalendarReadingText
import com.johnchourp.learnbyzantinemusic.calendar.LiturgicalToneCycle
import com.johnchourp.learnbyzantinemusic.calendar.LiturgicalToneKind
import com.johnchourp.learnbyzantinemusic.calendar.OrthodoxPaschaCalculator
import com.johnchourp.learnbyzantinemusic.calendar.WeeklyToneAnnouncement
import com.johnchourp.learnbyzantinemusic.calendar.WeeklyToneResult
import com.johnchourp.learnbyzantinemusic.music.Mode
import com.johnchourp.learnbyzantinemusic.calendar.ParsedDataset
import java.io.File
import java.security.MessageDigest
import java.time.LocalDate
import java.time.LocalTime
import java.time.YearMonth

/**
 * The calendar's golden fixtures (ClickUp `1amndjntq97`, PR 2). Long ranges are written as one string
 * per year, a character per day, so 1900 … 2100 stays small; [toneCode] says what each character means.
 */
internal object CalendarFixtures {
    private val cycle = LiturgicalToneCycle()
    private const val FIRST_YEAR = 1900
    private const val LAST_YEAR = 2100

    fun pascha(): Map<String, Any> = linkedMapOf(
        "dates" to (1583..2300).map { listOf(it, OrthodoxPaschaCalculator.computePaschaDate(it).toString()) },
        "rejected" to listOf(1582, 1, 0, -1).map { year ->
            listOf(year, runCatching { OrthodoxPaschaCalculator.computePaschaDate(year) }.exceptionOrNull()!!.message)
        },
    )

    fun tones(): Map<String, Any> = linkedMapOf(
        "codes" to "0–7 weekly tone; a–h Bright Week day tone 0–7; H Holy Week; P week of Pentecost",
        "years" to (FIRST_YEAR..LAST_YEAR).map { year -> listOf(year, yearCodes(year) { toneCode(cycle.resolveTone(it)) }) },
        "samples" to sampleDates().map { date ->
            val tone = cycle.resolveTone(date)
            linkedMapOf(
                "date" to date.toString(),
                "weekStart" to tone.weekStart.toString(),
                "weekEnd" to tone.weekEnd.toString(),
                "kind" to tone.kind.name,
                "toneIndex" to tone.toneIndex,
                "modeKey" to tone.toneIndex?.let { Mode.ofToneIndex(it).key },
                "cycleStart" to cycle.computeCycleStartForDate(date).toString(),
            )
        },
    )

    fun announcements(): Map<String, Any> {
        val announcer = WeeklyToneAnnouncement()
        val vespers = WeeklyToneAnnouncement.VESPERS
        return linkedMapOf(
            "vespers" to vespers.toString(),
            "codes" to "tonight's tone at the vespers hour, as in calendar-tone; - when nothing is announced",
            "years" to (FIRST_YEAR..LAST_YEAR).map { year ->
                listOf(year, yearCodes(year) { day -> announcer.at(day.atTime(vespers)).fromVespers?.let(::toneCode) ?: "-" })
            },
            "moments" to sampleDates().flatMap { date ->
                listOf(LocalTime.MIDNIGHT, LocalTime.of(11, 59, 59, 999_000_000), vespers, LocalTime.of(23, 59, 59))
                    .map { time ->
                        val announcement = announcer.at(date.atTime(time))
                        listOf(
                            date.toString(),
                            time.toSecondOfDay() + time.nano / 1e9,
                            toneCode(announcement.today),
                            announcement.fromVespers?.let(::toneCode),
                            announcement.currentToneIndex,
                        )
                    }
            },
        )
    }

    fun opening(): Map<String, Any> {
        val dates = listOf(
            null, "2026-06-28", "2026-02-28", "2024-02-29", "2025-02-29", "2025-13-01", "2025-1-01", "",
            "2025-01-01T00:00", " 2025-01-01", "0000-01-01", "-0001-12-31", "+2025-01-01", "+12025-01-01", "12025-01-01",
        )
        val months = listOf(null, "2026-06", "2026-07", "2024-02", "2026-6", "", "+12025-01", "2026-13")
        val todays = listOf(LocalDate.of(2026, 12, 3), LocalDate.of(2024, 2, 29))
        return linkedMapOf(
            "cases" to todays.flatMap { today ->
                dates.flatMap { date ->
                    months.map { month ->
                        val selection = CalendarOpeningSelection.resolve(date, month, today)
                        listOf(date, month, today.toString(), selection.date.toString(), selection.month.toString())
                    }
                }
            },
        )
    }

    fun dataset(): Map<String, Any> = linkedMapOf(
        "cases" to DATASET_CASES.map { (name, raw) ->
            val parsed = runCatching { CalendarCelebrationsRepository.parseDataset(raw) }
            val error = parsed.exceptionOrNull()
            linkedMapOf(
                "name" to name,
                "raw" to raw,
                "error" to error?.let {
                    linkedMapOf(
                        "kind" to if (it is IllegalArgumentException) "argument" else "json",
                        "message" to if (it is IllegalArgumentException) it.message else null,
                    )
                },
                "result" to parsed.getOrNull()?.let { dataset ->
                    val repository = CalendarCelebrationsRepository(dataset.celebrationsByDate, dataset.readingsByDate)
                    linkedMapOf(
                        "days" to dataset.celebrationsByDate.map { (date, list) -> listOf(date.toString(), list.map(::celebration)) },
                        "readings" to dataset.readingsByDate.map { (date, day) ->
                            listOf(date.toString(), day.apostle.map(::reading), day.gospel.map(::reading))
                        },
                        "queries" to queries(repository),
                    )
                },
            )
        },
        "fallback" to celebration(CalendarCelebrationsRepository.defaultNormalDayCelebration()),
    )

    /**
     * The shipped asset as the native parser reads it, small enough to commit: the asset's own hash, the
     * hash of [canonical] (every day and reading the parser keeps), and each month's coverage. The
     * TypeScript spec parses the same file and must reach the same values.
     */
    fun assetDigest(): Map<String, Any> {
        val asset = listOf(File("app/src/main/assets/$ASSET"), File("src/main/assets/$ASSET")).firstOrNull { it.exists() }
            ?: error("$ASSET not found from ${File("").absolutePath}")
        val bytes = asset.readBytes()
        val dataset = CalendarCelebrationsRepository.parseDataset(bytes.toString(Charsets.UTF_8))
        val repository = CalendarCelebrationsRepository(dataset.celebrationsByDate, dataset.readingsByDate)
        val coverageCode = { coverage: com.johnchourp.learnbyzantinemusic.calendar.CalendarMonthCoverage -> coverage.name.take(1) }
        return linkedMapOf(
            "asset" to "app/src/main/assets/$ASSET",
            "assetSha256" to sha256(bytes),
            "canonical" to "D/R lines of every day and reading, fields split by U+001F, entries by U+001E",
            "canonicalSha256" to sha256(canonical(dataset).toByteArray(Charsets.UTF_8)),
            "days" to dataset.celebrationsByDate.size,
            "readingDays" to dataset.readingsByDate.size,
            "coverage" to (FIRST_YEAR..LAST_YEAR).map { year ->
                val months = (1..12).map { YearMonth.of(year, it) }
                listOf(
                    year,
                    months.joinToString("") { coverageCode(repository.getMonthCoverage(it)) },
                    months.joinToString("") { coverageCode(repository.getReadingsCoverage(it)) },
                )
            },
        )
    }

    private fun canonical(dataset: ParsedDataset): String = buildString {
        dataset.celebrationsByDate.forEach { (date, list) ->
            append("D\t").append(date).append('\t')
            append(list.joinToString(RS) { celebration(it).joinToString(US) }).append('\n')
        }
        dataset.readingsByDate.forEach { (date, day) ->
            append("R\t").append(date).append('\t')
            append(day.apostle.joinToString(RS) { reading(it).joinToString(US) }).append('\t')
            append(day.gospel.joinToString(RS) { reading(it).joinToString(US) }).append('\n')
        }
    }

    private fun sha256(bytes: ByteArray): String =
        MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }

    private const val ASSET = "calendar_celebrations_v1.json"
    private const val US = "\u001f"
    private const val RS = "\u001e"

    private fun queries(repository: CalendarCelebrationsRepository): Map<String, Any> {
        val dates = listOf("2025-01-01", "2025-01-02", "2025-02-28", "2024-02-29", "2025-03-15", "2030-07-01")
            .map(LocalDate::parse)
        val months = listOf("2025-01", "2025-02", "2024-02", "2025-03", "2030-07").map(YearMonth::parse)
        val ids = listOf("2025-01-01-apostle-1", "2025-01-01-gospel-1", "2025-01-01-gospel-2", "missing")
        return linkedMapOf(
            "celebrations" to dates.map { listOf(it.toString(), repository.getCelebrations(it).map(::celebration)) },
            "hasSpecial" to dates.map { listOf(it.toString(), repository.hasSpecialCelebration(it)) },
            "ordinaryKnown" to dates.map { listOf(it.toString(), repository.isOrdinaryDayKnown(it)) },
            "dayReadings" to dates.map { date ->
                val day = repository.getDayReadings(date)
                listOf(date.toString(), day.apostle.map(::reading), day.gospel.map(::reading))
            },
            "readingById" to dates.flatMap { date ->
                ids.map { id -> listOf(date.toString(), id, repository.getReadingById(date, id)?.let(::reading)) }
            },
            "coverage" to months.map {
                listOf(it.toString(), repository.getMonthCoverage(it).name, repository.getReadingsCoverage(it).name)
            },
        )
    }

    private fun celebration(c: CalendarCelebration): List<Any> =
        listOf(c.title, c.type.wireValue, c.isOfficialNonWorking, c.isHalfDay, c.description, c.priority)

    private fun reading(r: CalendarReadingText): List<String> = listOf(r.id, r.reference, r.textAncient, r.textModern)

    /** One character per day of [year]. */
    private fun yearCodes(year: Int, code: (LocalDate) -> String): String {
        val first = LocalDate.of(year, 1, 1)
        return (0 until first.lengthOfYear()).joinToString("") { code(first.plusDays(it.toLong())) }
    }

    private fun toneCode(tone: WeeklyToneResult): String = when (tone.kind) {
        LiturgicalToneKind.WEEKLY -> tone.toneIndex!!.toString()
        LiturgicalToneKind.BRIGHT_WEEK_DAY -> ('a' + tone.toneIndex!!).toString()
        LiturgicalToneKind.HOLY_WEEK -> "H"
        LiturgicalToneKind.PENTECOST_WEEK -> "P"
    }

    /** Every boundary of three years' cycles, the first and last supported dates, and some ordinary days. */
    private fun sampleDates(): List<LocalDate> {
        val around = listOf(1901, 2024, 2025, 2026, 2100).flatMap { year ->
            val pascha = OrthodoxPaschaCalculator.computePaschaDate(year)
            listOf(-8L, -7L, -1L, 0L, 1L, 6L, 7L, 8L, 13L, 14L, 48L, 49L, 55L, 56L, 62L, 63L, 64L).map(pascha::plusDays)
        }
        val ends = listOf(LocalDate.of(FIRST_YEAR, 1, 1), LocalDate.of(LAST_YEAR, 12, 31))
        val ordinary = listOf("2024-12-31", "2025-01-01", "2026-02-28", "2026-12-03", "2028-02-29", "2026-10-18")
            .map(LocalDate::parse)
        return (around + ends + ordinary).distinct().sorted()
    }

    private val ENTRY = """{"title":"Α","type":"public_holiday","is_official_non_working":true,"is_half_day":false,""" +
        """"description":"Πρώτη","priority":10}"""

    private val READINGS = """"readings":{"2025-01-01":{"apostle":[{"id":"2025-01-01-apostle-1","reference":"Κολ. β΄ 8-12",""" +
        """"text_ancient":" ἀρχαῖο ","text_modern":"νέο"}],"gospel":[{"id":"2025-01-01-gospel-1","reference":"Λουκ. β΄ 20-21",""" +
        """"text_ancient":"α","text_modern":"β"},{"id":"2025-01-01-gospel-2","reference":"Λουκ. β΄ 40-52",""" +
        """"text_ancient":"γ","text_modern":"δ"}]},"2025-03-15":{"gospel":[{"id":"g","reference":"r",""" +
        """"text_ancient":"a","text_modern":"m"}]}}"""

    private fun fullMonth(month: String, days: Int) =
        (1..days).joinToString(",") { """"$month-${"%02d".format(it)}":[$ENTRY]""" }

    /** Inputs the Kotlin tests use, every leniency of the parser, and every error it raises. */
    private val DATASET_CASES: List<Pair<String, String>> = listOf(
        "sorted by priority" to """{"version":"1","days":{"2025-01-01":[{"title":"Β","type":"religious_observance",""" +
            """"is_official_non_working":false,"is_half_day":false,"description":"Δεύτερη","priority":20},$ENTRY]}}""",
        "equal priorities keep their order" to """{"days":{"2025-01-01":[{"title":"1","priority":5},""" +
            """{"title":"2","priority":5},{"title":"3","priority":1},{"title":"4","priority":5}]}}""",
        "defaults for missing fields" to """{"days":{"2025-01-01":[{"title":"Μόνο τίτλος"}]}}""",
        "unknown or wrong-typed type is a normal day" to """{"days":{"2025-01-01":[{"title":"x","type":"feast"},""" +
            """{"title":"y","type":3},{"title":"z","type":"PUBLIC_HOLIDAY"},{"title":"w","type":"half_holiday"}]}}""",
        "lenient numbers and booleans" to """{"days":{"2025-01-01":[{"title":"a","priority":"7",""" +
            """"is_official_non_working":"TRUE","is_half_day":"yes"},{"title":"b","priority":7.9,"is_half_day":"true"},""" +
            """{"title":"c","priority":-2.5,"is_official_non_working":1},{"title":"d","priority":"x"}]}}""",
        "texts are trimmed the Kotlin way" to "{\"days\":{\"2025-01-01\":[{\"title\":\" \\u00a0Α\\u2003\\n\"," +
            "\"description\":\"\\t δ \\u001f\"},{\"title\":\"\\ufeffΒ\\ufeff\",\"description\":\"\\u2028γ\\u2029\"}]}}",
        "whitespace-only title" to """{"days":{"2025-01-01":[{"title":" \u00a0 "}]}}""",
        "missing title" to """{"days":{"2025-01-01":[{"type":"public_holiday"}]}}""",
        "empty day list" to """{"days":{"2025-01-01":[]}}""",
        "day is not a list" to """{"days":{"2025-01-01":{"title":"x"}}}""",
        "entry is not an object" to """{"days":{"2025-01-01":["x"]}}""",
        "second entry is not an object" to """{"days":{"2025-01-01":[{"title":"x"},null]}}""",
        "missing days" to """{"version":"1"}""",
        "days is a list" to """{"days":[]}""",
        "days is null" to """{"days":null}""",
        "invalid month" to """{"days":{"2025-13-01":[{"title":"x"}]}}""",
        "invalid day" to """{"days":{"2025-02-29":[{"title":"x"}]}}""",
        "short date key" to """{"days":{"2025-1-01":[{"title":"x"}]}}""",
        "signed six-digit year" to """{"days":{"+12025-01-01":[{"title":"x"}]}}""",
        "readings and lookups" to """{"days":{${fullMonth("2025-01", 31)},"2025-03-15":[$ENTRY]},$READINGS}""",
        "february of a leap year" to """{"days":{${fullMonth("2024-02", 29)},${fullMonth("2025-02", 27)}}}""",
        "readings is not an object" to """{"days":{},"readings":[]}""",
        "readings day is not an object" to """{"days":{},"readings":{"2025-01-01":[]}}""",
        "readings day without sections" to """{"days":{},"readings":{"2025-01-01":{}}}""",
        "readings section is not a list" to """{"days":{},"readings":{"2025-01-01":{"apostle":{}}}}""",
        "reading entry is not an object" to """{"days":{},"readings":{"2025-01-01":{"gospel":[1]}}}""",
        "reading with a blank field" to """{"days":{},"readings":{"2025-01-01":{"gospel":[""" +
            """{"id":"g","reference":" ","text_ancient":"a","text_modern":"m"}]}}}""",
        "reading without an id" to """{"days":{},"readings":{"2025-01-01":{"gospel":[""" +
            """{"reference":"r","text_ancient":"a","text_modern":"m"}]}}}""",
        "forbidden key on a readings day" to """{"days":{},"readings":{"2025-01-01":{"source":"x","gospel":[]}}}""",
        "forbidden key on a reading" to """{"days":{},"readings":{"2025-01-01":{"gospel":[""" +
            """{"id":"g","reference":"r","text_ancient":"a","text_modern":"m","url":null}]}}}""",
        "forbidden key with a null value" to """{"days":{},"readings":{"2025-01-01":{"domain":null}}}""",
        "invalid readings date" to """{"days":{},"readings":{"2025-00-10":{}}}""",
        "not JSON" to "not json",
        "a list, not an object" to "[]",
        "empty text" to "",
    )
}
