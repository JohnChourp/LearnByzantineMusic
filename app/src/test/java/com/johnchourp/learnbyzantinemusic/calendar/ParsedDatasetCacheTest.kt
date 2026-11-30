package com.johnchourp.learnbyzantinemusic.calendar

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.delay
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Assert.fail
import org.junit.Test
import java.util.concurrent.atomic.AtomicInteger

/** The calendar dataset is parsed once per process and shared by every screen (ClickUp `1amndjnrvra`). */
class ParsedDatasetCacheTest {

    private val dataset = ParsedDataset(celebrationsByDate = emptyMap(), readingsByDate = emptyMap())

    @Test
    fun concurrentCallersShareOneParse() = runBlocking {
        val cache = ParsedDatasetCache()
        val parses = AtomicInteger()

        val results = (1..8).map {
            async(Dispatchers.Default) {
                cache.get {
                    parses.incrementAndGet()
                    delay(50)
                    dataset
                }
            }
        }.awaitAll()

        assertEquals(1, parses.get())
        results.forEach { assertSame(dataset, it) }
    }

    @Test
    fun laterCallersReuseTheCachedCopy() = runBlocking {
        val cache = ParsedDatasetCache()
        val first = cache.get { dataset }
        val second = cache.get { fail("must not parse again"); dataset }

        assertSame(first, second)
    }

    @Test
    fun failedParseIsNotCached() = runBlocking {
        val cache = ParsedDatasetCache()
        try {
            cache.get { throw IllegalStateException("broken asset") }
            fail("expected the parse error")
        } catch (expected: IllegalStateException) {
            // The next caller must get a fresh attempt.
        }

        assertSame(dataset, cache.get { dataset })
    }
}
