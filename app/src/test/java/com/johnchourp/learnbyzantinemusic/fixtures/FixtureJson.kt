package com.johnchourp.learnbyzantinemusic.fixtures

/**
 * A small JSON writer for the golden fixtures (ClickUp `1amndjntq97`). It keeps the order the exporter
 * builds maps in, so a re-export changes a fixture file only where a value changed.
 *
 * Doubles are written with `Double.toString`, which on JDK 19+ is the shortest form that reads back as
 * the same double, the digits JavaScript's `JSON.parse` turns into that very value.
 */
internal object FixtureJson {
    fun write(value: Any?): String = StringBuilder().also { append(it, value, 0) }.append('\n').toString()

    private fun append(out: StringBuilder, value: Any?, depth: Int) {
        when (value) {
            null -> out.append("null")
            is String -> string(out, value)
            is Boolean, is Int, is Long -> out.append(value.toString())
            is Double -> {
                require(value.isFinite()) { "a fixture double must be finite, not $value" }
                out.append(value.toString())
            }
            is Float -> append(out, value.toDouble(), depth)
            is Map<*, *> -> container(out, '{', '}', value.entries.toList(), depth) { entry ->
                string(out, entry.key as String)
                out.append(':')
                append(out, entry.value, depth + 1)
            }
            is Iterable<*> -> container(out, '[', ']', value.toList(), depth) { append(out, it, depth + 1) }
            else -> error("no JSON form for ${value::class}")
        }
    }

    /** The top two levels go one item per line, so a diff shows which case changed. */
    private fun <T> container(
        out: StringBuilder,
        open: Char,
        close: Char,
        items: List<T>,
        depth: Int,
        item: (T) -> Unit,
    ) {
        out.append(open)
        val broken = depth < 2 && items.isNotEmpty()
        items.forEachIndexed { index, it ->
            if (index > 0) out.append(',')
            if (broken) out.append('\n').append("  ".repeat(depth + 1))
            item(it)
        }
        if (broken) out.append('\n').append("  ".repeat(depth))
        out.append(close)
    }

    private fun string(out: StringBuilder, value: String) {
        out.append('"')
        for (c in value) {
            when {
                c == '"' -> out.append("\\\"")
                c == '\\' -> out.append("\\\\")
                c == '\n' -> out.append("\\n")
                c < ' ' -> out.append(String.format("\\u%04x", c.code))
                else -> out.append(c)
            }
        }
        out.append('"')
    }
}
