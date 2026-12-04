package com.johnchourp.learnbyzantinemusic.fixtures

import com.johnchourp.learnbyzantinemusic.learning.LearningPath
import com.johnchourp.learnbyzantinemusic.practice.DailySession
import com.johnchourp.learnbyzantinemusic.practice.PracticeCalendar
import com.johnchourp.learnbyzantinemusic.practice.PracticeLog
import com.johnchourp.learnbyzantinemusic.practice.PracticeLogCodec
import com.johnchourp.learnbyzantinemusic.practice.PracticeReminderPolicy
import com.johnchourp.learnbyzantinemusic.practice.PracticeStep
import com.johnchourp.learnbyzantinemusic.practice.PracticeSummary
import com.johnchourp.learnbyzantinemusic.practice.SessionMove
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.util.Random

/**
 * The practice fixtures (ClickUp `1amndjntq97`, PR 4): the log and its stored JSON, the streak, the weekly
 * chart, the daily session and the learning path. Day sets are drawn from a seeded [Random], so the same
 * cases come out on every run.
 */
internal object PracticeFixtures {
    private val BASE: LocalDate = LocalDate.of(2026, 9, 1)

    private fun log(log: PracticeLog): List<List<Any>> =
        log.days.toSortedMap().map { (date, day) -> listOf(date.toString(), day.sessions, day.minutes) }

    /** Sessions recorded one after another, the log after each; then how long a session counts for. */
    fun log(): Map<String, Any> {
        val records = listOf(
            "2026-09-20" to 5, "2026-09-20" to 0, "2026-09-21" to 30, "2026-09-21" to 31, "2026-09-19" to -4,
            "2026-09-19" to 1000, "2024-02-29" to 7, "2026-09-20" to 12,
        )
        var current = PracticeLog()
        val steps = records.map { (date, minutes) ->
            current = current.record(LocalDate.parse(date), minutes)
            listOf(date, minutes, log(current), current.practisedDays.sorted().map { it.toString() })
        }
        val elapsedMillis = listOf(
            -3_600_000L, -61_000L, -1L, 0L, 1L, 999L, 1_000L, 59_000L, 59_999L, 60_000L, 60_001L, 61_000L,
            119_999L, 120_000L, 299_500L, 1_740_000L, 1_799_999L, 1_800_000L, 1_800_001L, 1_860_000L,
            86_400_000L, 1_000_000_000_000L,
        )
        // Kotlin's Int sums wrap past 2147483647; the port must wrap the same way.
        val full = PracticeLog(mapOf(LocalDate.parse("2026-09-20") to com.johnchourp.learnbyzantinemusic.practice.PracticeDay(Int.MAX_VALUE, Int.MAX_VALUE - 10)))
        val wrapped = full.record(LocalDate.parse("2026-09-20"), 30)
        return linkedMapOf(
            "maxSessionMinutes" to PracticeLog.MAX_SESSION_MINUTES,
            "records" to steps,
            "wrap" to listOf(log(full), 30, log(wrapped), wrapped.practisedDays.map { it.toString() }),
            "sessionMinutes" to elapsedMillis.map { listOf(it, PracticeLog.sessionMinutes(Duration.ofMillis(it))) },
        )
    }

    /**
     * What [PracticeLogCodec.decode] reads from stored text, and what [PracticeLogCodec.encode] writes. The JVM's
     * `org.json` orders keys differently from Android's, so `encode` is compared as parsed JSON; texts where
     * the two `org.json` libraries disagree (duplicate keys, ints past 32 bits, non-standard JSON) are left out.
     */
    fun codec(): Map<String, Any> {
        val texts: List<String?> = listOf(
            null, "", "   ", "not json", "[1,2]", "{}", """{"days":"nope"}""", """{"days":{}}""", """{"days":[]}""",
            """{"schemaVersion":1,"days":[{"date":"2026-09-25","sessions":2,"minutes":9},{"date":"2026-09-23","sessions":1,"minutes":6}]}""",
            """{"schemaVersion":1,"days":[{"date":"2026-09-20","sessions":1,"minutes":5},{"date":"2026-09-20","sessions":2,"minutes":8}]}""",
            """{"schemaVersion":2,"source":"future","days":[{"date":"2026-09-20","sessions":1,"minutes":5,"kind":"cards"}]}""",
            """{"days":[{"date":"2026-02-30","sessions":1,"minutes":5},{"date":"2026-9-20","sessions":1,"minutes":5},{"date":"+2026-09-20","sessions":1,"minutes":5},{"date":"12026-09-20","sessions":1,"minutes":5},{"date":"2024-02-29","sessions":1,"minutes":5}]}""",
            """{"days":[{"date":"+12026-09-20","sessions":1,"minutes":5},{"date":"-0001-01-01","sessions":1,"minutes":5},{"date":"0000-01-01","sessions":1,"minutes":5}]}""",
            """{"days":[{"date":"2026-09-20","sessions":-1,"minutes":5},{"date":"2026-09-21","sessions":1,"minutes":-1},{"date":"2026-09-22","sessions":0,"minutes":0},{"date":"2026-09-23","minutes":4},{"date":"2026-09-24","sessions":1}]}""",
            """{"days":[{"date":"2026-09-20","sessions":"3","minutes":"7"},{"date":"2026-09-21","sessions":2.9,"minutes":4.2},{"date":"2026-09-22","sessions":"x","minutes":1},{"date":"2026-09-23","sessions":true,"minutes":1},{"date":"2026-09-24","sessions":1e1,"minutes":"2.5"}]}""",
            """{"days":[1,"2026-09-20",null,[],{"date":20260920,"sessions":1,"minutes":1},{"date":null,"sessions":1,"minutes":1},{"sessions":1,"minutes":1},{"date":" 2026-09-20","sessions":1,"minutes":1}]}""",
            """  {"days":[{"date":"2026-09-20","sessions":1,"minutes":5}]}  """,
            """{"schemaVersion":1,"days":[{"date":"2026-09-20","sessions":2147483647,"minutes":0},{"date":"2026-09-21","sessions":-2147483648,"minutes":0}]}""",
            """{"schemaVersion":1,"days":[{"date":"2026-09-20","sessions":2147483647,"minutes":2147483647},{"date":"2026-09-20","sessions":1,"minutes":2}]}""",
        )
        val logs = listOf(
            PracticeLog(),
            PracticeLog().record(LocalDate.of(2026, 9, 25), 9).record(LocalDate.of(2026, 9, 23), 6).record(LocalDate.of(2026, 9, 25), 3),
            PracticeLog().record(LocalDate.of(-5, 1, 1), 1).record(LocalDate.of(12026, 1, 1), 2).record(LocalDate.of(999, 12, 31), 3),
        )
        return linkedMapOf(
            "schemaVersion" to PracticeLogCodec.SCHEMA_VERSION,
            "decode" to texts.map { listOf(it, log(PracticeLogCodec.decode(it))) },
            "encode" to logs.map { listOf(log(it), PracticeLogCodec.encode(it)) },
        )
    }

    /** Streak, best run and the weekly chart, for seeded sets of days around each «today». */
    fun summaries(): Map<String, Any> {
        val random = Random(1_048_576L)
        val cases = (0 until 100).map { case ->
            val density = listOf(0.0, 0.3, 0.6, 0.9, 1.0)[case % 5]
            var log = PracticeLog()
            (0 until 40).forEach { offset ->
                if (random.nextDouble() < density) {
                    log = log.record(BASE.plusDays(offset.toLong()), random.nextInt(35))
                }
            }
            if (case % 7 == 0) log = PracticeLog(log.days + (BASE.plusDays(20) to com.johnchourp.learnbyzantinemusic.practice.PracticeDay(0, 0)))
            val today = BASE.plusDays(random.nextInt(46).toLong() - 3)
            val summary = PracticeSummary.of(log, today)
            listOf(
                log(log),
                today.toString(),
                listOf(
                    summary.streak,
                    summary.practisedToday,
                    summary.bestStreak,
                    summary.week.map { listOf(it.date.toString(), it.minutes, it.sessions) },
                ),
            )
        }
        val yearEnds = listOf("2024-12-29" to "2025-01-02", "2024-02-27" to "2024-03-01", "2023-02-27" to "2023-03-01").map { (from, to) ->
            var log = PracticeLog()
            var day = LocalDate.parse(from)
            while (day <= LocalDate.parse(to)) {
                log = log.record(day, 5)
                day = day.plusDays(1)
            }
            val summary = PracticeSummary.of(log, LocalDate.parse(to).plusDays(1))
            listOf(log(log), LocalDate.parse(to).plusDays(1).toString(), listOf(summary.streak, summary.practisedToday, summary.bestStreak, summary.week.map { listOf(it.date.toString(), it.minutes, it.sessions) }))
        }
        return linkedMapOf("weekDays" to com.johnchourp.learnbyzantinemusic.practice.PracticeWeek.DAYS, "cases" to cases + yearEnds)
    }

    /** A session completed on a fixed clock: which day it counts for, and the log after it. */
    fun completions(): Map<String, Any> {
        val before = PracticeLog().record(LocalDate.of(2026, 9, 20), 5)
        val cases = listOf(
            Triple("2026-09-20T10:00:00Z", "2026-09-20T10:05:00Z", "Europe/Athens"),
            Triple("2026-09-20T21:30:00Z", "2026-09-20T21:59:59.500Z", "Europe/Athens"),
            Triple("2026-09-20T22:00:00Z", "2026-09-20T22:00:00.001Z", "UTC"),
            Triple("2026-09-21T10:00:00Z", "2026-09-21T09:00:00Z", "America/New_York"),
            Triple("2026-03-29T00:30:00Z", "2026-03-29T01:30:00Z", "Europe/Athens"),
        )
        return linkedMapOf(
            "before" to log(before),
            "cases" to cases.map { (start, end, zone) ->
                val calendar = PracticeCalendar(Clock.fixed(Instant.parse(end), ZoneId.of(zone)))
                listOf(Instant.parse(start).toEpochMilli(), Instant.parse(end).toEpochMilli(), zone, calendar.today().toString(), log(calendar.complete(before, Instant.parse(start))))
            },
        )
    }

    fun reminder(): Map<String, Any> = linkedMapOf(
        "defaultTime" to PracticeReminderPolicy.DEFAULT_TIME.toString(),
        "shouldNotify" to listOf(false, true).flatMap { enabled ->
            listOf(false, true).map { practised -> listOf(enabled, practised, PracticeReminderPolicy.shouldNotify(enabled, practised)) }
        },
    )

    private fun step(step: PracticeStep): List<Any?> = when (step) {
        is PracticeStep.Apichima -> listOf("Apichima", step.minutes, step.mode.name, step.noToneThisWeek)
        is PracticeStep.Voice -> listOf("Voice", step.minutes, step.mode.name, step.noToneThisWeek)
        PracticeStep.Rhythm -> listOf("Rhythm", step.minutes)
        is PracticeStep.NextLesson -> listOf("NextLesson", step.minutes, step.lessonId)
    }

    private fun move(move: SessionMove): Any = when (move) {
        is SessionMove.GoTo -> listOf("GoTo", move.index)
        SessionMove.Complete -> "Complete"
        SessionMove.Quit -> "Quit"
    }

    fun dailySession(): Map<String, Any> = linkedMapOf(
        "noToneFallback" to DailySession.NO_TONE_FALLBACK.name,
        "plans" to (listOf<Int?>(null) + (0..7)).flatMap { tone ->
            listOf<String?>(null, "ascents", "").map { lesson -> listOf(tone, lesson, DailySession.plan(tone, lesson).map(::step)) }
        },
        "moves" to (-1..5).flatMap { index ->
            (0..5).map { count -> listOf(index, count, move(DailySession.onNext(index, count)), move(DailySession.onEnd(index, count))) }
        },
    )

    fun learningPath(): Map<String, Any> {
        val ids = LearningPath.stepIds
        val subsets = (0 until (1 shl ids.size)).map { mask -> ids.filterIndexed { i, _ -> mask and (1 shl i) != 0 } }
        val probes = ids + listOf("calendar", "", "PHTHONGS_NAMES")
        return linkedMapOf(
            "stepIds" to ids,
            "size" to LearningPath.size,
            "probes" to probes.map { listOf(it, LearningPath.isStep(it), LearningPath.positionOf(it)) },
            "progress" to (subsets + listOf(listOf("calendar", "notes"), ids + "calendar")).map { done ->
                listOf(done, LearningPath.completedCount(done.toSet()), LearningPath.nextStepId(done.toSet()))
            },
        )
    }
}
