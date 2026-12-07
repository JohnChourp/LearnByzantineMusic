package com.johnchourp.learnbyzantinemusic.app

import java.util.concurrent.atomic.AtomicInteger

/**
 * The plays the page sent to [BackgroundIsonService] against those an instance received (ClickUp 1amndjntq9b,
 * PR 6b). An instance that ends while a play is still on its way must not mark the service gone: that play starts
 * the next instance, which the page must still be able to stop.
 */
internal class IsonStarts {
    private val sent = AtomicInteger()
    private val received = AtomicInteger()

    /** Counted before the start is sent, so an ending instance always sees it. */
    fun sending() {
        sent.incrementAndGet()
    }

    /** The start was never sent. */
    fun notSent() {
        sent.decrementAndGet()
    }

    /** An instance received a play. */
    fun received() {
        received.incrementAndGet()
    }

    /** No play the page sent is still on its way to an instance. */
    fun allReceived(): Boolean = received.get() == sent.get()
}
