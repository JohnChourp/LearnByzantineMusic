package com.johnchourp.learnbyzantinemusic.calendar

import java.time.Duration
import java.time.ZonedDateTime

/**
 * How long from [now] until the next calendar day begins, in [now]'s own time zone (ClickUp
 * `1amndjnuxw8`). Not always up to 24 hours: the day the clocks go back has 25.
 */
internal fun untilNextDay(now: ZonedDateTime): Duration =
    Duration.between(now, now.toLocalDate().plusDays(1).atStartOfDay(now.zone))
