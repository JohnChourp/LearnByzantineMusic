package com.johnchourp.learnbyzantinemusic.app.lectern

import java.io.File

/** The page images kept of one PDF (ClickUp 1amndjntq9e): the [limit] last asked for. */
internal class DrawnPages(private val limit: Int) {
    private val files = LinkedHashSet<File>()

    /** True when [file] is kept; it is then the last asked for. */
    fun has(file: File): Boolean = files.remove(file) && files.add(file)

    /** Keeps [file], and returns those that are kept no more. */
    fun add(file: File): List<File> {
        files.remove(file)
        files.add(file)
        val old = files.take((files.size - limit).coerceAtLeast(0))
        files.removeAll(old.toSet())
        return old
    }
}
