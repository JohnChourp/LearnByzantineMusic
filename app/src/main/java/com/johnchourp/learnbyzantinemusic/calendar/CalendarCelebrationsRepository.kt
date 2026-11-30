package com.johnchourp.learnbyzantinemusic.calendar

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeParseException

/**
 * Reads the offline εορτολόγιο dataset and answers per-day and per-month questions about it.
 *
 * **The dataset's schema is written down** in `CalendarDatasetSchema` (test sources), together with
 * the `_vN` versioning rule and a validator that fails the build on a broken asset — ClickUp
 * `869f4tpzk`.
 *
 * This parser is deliberately **more lenient** than that schema: an unknown celebration `type` falls
 * back to `normal_day`, absent booleans default, and a missing `readings` section is simply empty.
 * That split is intentional. A dataset mistake should be caught at build time, where someone can fix
 * it; at runtime a user with a slightly odd asset should still get a working calendar rather than a
 * crash. The one thing the runtime refuses outright is provenance
 * ([FORBIDDEN_READING_KEYS]) — that is a policy violation, not a data quirk.
 *
 * The asset is 5.6 MB. Screens get a repository through [load], which parses it once per process,
 * off the main thread, and shares that copy (ClickUp `1amndjnrvra`).
 */
class CalendarCelebrationsRepository internal constructor(
    celebrationEntries: Map<LocalDate, List<CalendarCelebration>>,
    readingEntries: Map<LocalDate, CalendarDayReadings> = emptyMap(),
) {
    private val celebrationsByDate: Map<LocalDate, List<CalendarCelebration>> = celebrationEntries
    private val readingsByDate: Map<LocalDate, CalendarDayReadings> = readingEntries

    private constructor(parsed: ParsedDataset) : this(parsed.celebrationsByDate, parsed.readingsByDate)

    fun getCelebrations(date: LocalDate): List<CalendarCelebration> {
        val entries = celebrationsByDate[date].orEmpty()
        return if (entries.isNotEmpty()) {
            entries.sortedBy { it.priority }
        } else {
            listOf(defaultNormalDayCelebration())
        }
    }

    fun hasSpecialCelebration(date: LocalDate): Boolean {
        return celebrationsByDate[date].orEmpty().any { it.type != CalendarCelebrationType.NORMAL_DAY }
    }

    fun getDayReadings(date: LocalDate): CalendarDayReadings {
        return readingsByDate[date] ?: CalendarDayReadings(
            apostle = emptyList(),
            gospel = emptyList(),
        )
    }

    /**
     * How much of [yearMonth] the dataset covers, derived from the dataset itself by counting the
     * days of that month that carry an entry — never from a hard-coded list of filled months.
     *
     * The caller needs this before it can claim a day is ordinary: outside the filled range the
     * dataset still holds the seeded immovable feasts, so a day with no entry there means "unknown",
     * not "nothing happens".
     */
    fun getMonthCoverage(yearMonth: YearMonth): CalendarMonthCoverage {
        val daysInMonth = yearMonth.lengthOfMonth()
        val covered = (1..daysInMonth).count { day ->
            celebrationsByDate.containsKey(yearMonth.atDay(day))
        }
        return when {
            covered == 0 -> CalendarMonthCoverage.NONE
            covered >= daysInMonth -> CalendarMonthCoverage.COMPLETE
            else -> CalendarMonthCoverage.PARTIAL
        }
    }

    /** Coverage of the daily readings, which are filled separately from the celebrations. */
    fun getReadingsCoverage(yearMonth: YearMonth): CalendarMonthCoverage {
        val daysInMonth = yearMonth.lengthOfMonth()
        val covered = (1..daysInMonth).count { day -> readingsByDate.containsKey(yearMonth.atDay(day)) }
        return when {
            covered == 0 -> CalendarMonthCoverage.NONE
            covered >= daysInMonth -> CalendarMonthCoverage.COMPLETE
            else -> CalendarMonthCoverage.PARTIAL
        }
    }

    /**
     * True when an absent celebration for [date] may be reported to the user as an ordinary day.
     * False when the month is only partially filled, because then absence is missing data.
     */
    fun isOrdinaryDayKnown(date: LocalDate): Boolean =
        getMonthCoverage(YearMonth.from(date)) == CalendarMonthCoverage.COMPLETE

    fun getReadingById(date: LocalDate, readingId: String): CalendarReadingText? {
        val dayReadings = getDayReadings(date)
        return (dayReadings.apostle + dayReadings.gospel).firstOrNull { it.id == readingId }
    }

    companion object {
        private const val DATASET_ASSET_FILE = "calendar_celebrations_v1.json"
        private val FORBIDDEN_READING_KEYS = setOf("source", "source_url", "source_label", "url", "domain")

        private val datasetCache = ParsedDatasetCache()

        /** The shared repository, parsed from the asset on [Dispatchers.IO] the first time only. */
        suspend fun load(context: Context): CalendarCelebrationsRepository {
            val appContext = context.applicationContext
            return CalendarCelebrationsRepository(
                datasetCache.get {
                    withContext(Dispatchers.IO) {
                        val rawJson = appContext.assets.open(DATASET_ASSET_FILE)
                            .bufferedReader()
                            .use { it.readText() }
                        parseDataset(rawJson)
                    }
                },
            )
        }

        fun parseDataset(rawJson: String): ParsedDataset {
            val rootObject = JSONObject(rawJson)
            val celebrations = parseCelebrations(rootObject)
            val readings = parseReadings(rootObject)
            return ParsedDataset(
                celebrationsByDate = celebrations,
                readingsByDate = readings,
            )
        }

        fun parseCelebrationsJson(rawJson: String): Map<LocalDate, List<CalendarCelebration>> {
            return parseDataset(rawJson).celebrationsByDate
        }

        private fun parseCelebrations(rootObject: JSONObject): Map<LocalDate, List<CalendarCelebration>> {
            val daysObject = rootObject.optJSONObject("days")
                ?: throw IllegalArgumentException("Missing required field: days")
            val result = mutableMapOf<LocalDate, List<CalendarCelebration>>()
            val dayKeys = daysObject.keys()
            while (dayKeys.hasNext()) {
                val dayKey = dayKeys.next()
                val date = parseDate(dayKey)
                val entriesArray = daysObject.optJSONArray(dayKey)
                    ?: throw IllegalArgumentException("Day $dayKey must contain a JSON array.")
                result[date] = parseCelebrationEntries(entriesArray)
            }
            return result.toSortedMap()
        }

        private fun parseReadings(rootObject: JSONObject): Map<LocalDate, CalendarDayReadings> {
            val readingsObject = rootObject.optJSONObject("readings") ?: return emptyMap()
            val result = mutableMapOf<LocalDate, CalendarDayReadings>()
            val dayKeys = readingsObject.keys()
            while (dayKeys.hasNext()) {
                val dayKey = dayKeys.next()
                val date = parseDate(dayKey)
                val dayObject = readingsObject.optJSONObject(dayKey)
                    ?: throw IllegalArgumentException("Readings for $dayKey must be an object.")
                validateForbiddenReadingFields(dayObject)
                val apostleEntries = parseReadingEntries(dayObject.optJSONArray("apostle"))
                val gospelEntries = parseReadingEntries(dayObject.optJSONArray("gospel"))
                result[date] = CalendarDayReadings(
                    apostle = apostleEntries,
                    gospel = gospelEntries,
                )
            }
            return result.toSortedMap()
        }

        private fun parseCelebrationEntries(entriesArray: JSONArray): List<CalendarCelebration> {
            val entries = mutableListOf<CalendarCelebration>()
            for (index in 0 until entriesArray.length()) {
                val entryObject = entriesArray.optJSONObject(index)
                    ?: throw IllegalArgumentException("Entry at index $index is not a JSON object.")
                val title = entryObject.optString("title", "").trim()
                if (title.isEmpty()) {
                    throw IllegalArgumentException("Entry at index $index has empty title.")
                }
                val type = CalendarCelebrationType.fromWireValue(
                    entryObject.optString("type", CalendarCelebrationType.NORMAL_DAY.wireValue)
                )
                entries.add(
                    CalendarCelebration(
                        title = title,
                        type = type,
                        isOfficialNonWorking = entryObject.optBoolean("is_official_non_working", false),
                        isHalfDay = entryObject.optBoolean("is_half_day", false),
                        description = entryObject.optString("description", "").trim(),
                        priority = entryObject.optInt("priority", 100),
                    )
                )
            }
            if (entries.isEmpty()) {
                throw IllegalArgumentException("Day entries list cannot be empty.")
            }
            return entries.sortedBy { it.priority }
        }

        private fun parseReadingEntries(entriesArray: JSONArray?): List<CalendarReadingText> {
            if (entriesArray == null) {
                return emptyList()
            }
            val result = mutableListOf<CalendarReadingText>()
            for (index in 0 until entriesArray.length()) {
                val entryObject = entriesArray.optJSONObject(index)
                    ?: throw IllegalArgumentException("Reading entry at index $index is not a JSON object.")
                validateForbiddenReadingFields(entryObject)
                val id = entryObject.optString("id", "").trim()
                val reference = entryObject.optString("reference", "").trim()
                val textAncient = entryObject.optString("text_ancient", "").trim()
                val textModern = entryObject.optString("text_modern", "").trim()

                if (id.isEmpty() || reference.isEmpty() || textAncient.isEmpty() || textModern.isEmpty()) {
                    throw IllegalArgumentException("Reading entry at index $index is missing required fields.")
                }

                result.add(
                    CalendarReadingText(
                        id = id,
                        reference = reference,
                        textAncient = textAncient,
                        textModern = textModern,
                    )
                )
            }
            return result
        }

        private fun validateForbiddenReadingFields(obj: JSONObject) {
            FORBIDDEN_READING_KEYS.forEach { key ->
                if (obj.has(key)) {
                    throw IllegalArgumentException("Forbidden field '$key' is not allowed in readings dataset.")
                }
            }
        }

        private fun parseDate(value: String): LocalDate {
            return try {
                LocalDate.parse(value)
            } catch (ex: DateTimeParseException) {
                throw IllegalArgumentException("Invalid date key in celebrations dataset: $value", ex)
            }
        }

        fun defaultNormalDayCelebration(): CalendarCelebration {
            return CalendarCelebration(
                title = "Δεν υπάρχει καταχωρημένη εορτή",
                type = CalendarCelebrationType.NORMAL_DAY,
                isOfficialNonWorking = false,
                isHalfDay = false,
                description = "Δεν βρέθηκε ειδική αργία ή βασική θρησκευτική εορτή για αυτή την ημέρα.",
                priority = 1000
            )
        }
    }
}

data class ParsedDataset(
    val celebrationsByDate: Map<LocalDate, List<CalendarCelebration>>,
    val readingsByDate: Map<LocalDate, CalendarDayReadings>,
)

/**
 * Holds one parsed dataset for the whole process. Callers that arrive while the first parse runs wait
 * for it instead of starting their own; a failed parse is not cached, so the next caller retries.
 */
internal class ParsedDatasetCache {
    private val mutex = Mutex()

    @Volatile
    private var cached: ParsedDataset? = null

    suspend fun get(parse: suspend () -> ParsedDataset): ParsedDataset =
        cached ?: mutex.withLock { cached ?: parse().also { cached = it } }
}
