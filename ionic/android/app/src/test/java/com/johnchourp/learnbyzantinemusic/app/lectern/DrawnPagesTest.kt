package com.johnchourp.learnbyzantinemusic.app.lectern

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Which page images stay on the phone while a PDF is open (ClickUp 1amndjntq9e). */
class DrawnPagesTest {

    private fun page(n: Int) = File("page-$n.jpg")

    @Test
    fun `the last pages asked for stay, and the others are given back to delete`() {
        val drawn = DrawnPages(3)
        assertEquals(emptyList<File>(), (1..3).flatMap { drawn.add(page(it)) })
        // Asked for again: it is not the oldest any more.
        assertTrue(drawn.has(page(1)))
        assertEquals(listOf(page(2)), drawn.add(page(4)))
        assertFalse(drawn.has(page(2)))
        assertEquals(listOf(page(3)), drawn.add(page(5)))
        assertTrue(drawn.has(page(1)))
    }
}
