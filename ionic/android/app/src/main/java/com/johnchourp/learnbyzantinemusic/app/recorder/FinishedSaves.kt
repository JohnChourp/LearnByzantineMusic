package com.johnchourp.learnbyzantinemusic.app.recorder

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.DateTimeParseException
import java.util.Locale
import java.util.UUID

/**
 * Recordings saved into the folder that the TypeScript side has not yet added to its «πρόσφατες» list
 * (`owned_recordings` of `lbm_device`, which only TypeScript writes). Decision of 2026-12-04: a save can end with no
 * WebView alive (the app swiped away), so the native side queues it here, in `recorder_native`, and the app takes
 * the queue with an event or at its next start, then acknowledges each entry by its `id`.
 *
 * Each entry is the native `OwnedRecordingEntry` (`rootUri`, `uri`, `name`, `mimeType`, `parentUri`,
 * `relativePath`, `parentRelativePath`, `createdTs`, `updatedTs`) plus its `id`. At most [MAX_ENTRIES] are kept,
 * the newest, as the native list keeps 300.
 */
class FinishedSaves(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun add(entry: JSONObject): JSONObject {
        val stored = JSONObject(entry.toString()).put("id", UUID.randomUUID().toString())
        synchronized(LOCK) {
            val all = read()
            all.add(stored)
            write(all.takeLast(MAX_ENTRIES))
        }
        return stored
    }

    fun list(): List<JSONObject> = synchronized(LOCK) { read() }

    fun ack(ids: Collection<String>) {
        if (ids.isEmpty()) return
        synchronized(LOCK) { write(read().filterNot { it.optString("id") in ids }) }
    }

    private fun read(): MutableList<JSONObject> {
        val raw = prefs.getString(KEY, null) ?: return mutableListOf()
        val array = runCatching { JSONArray(raw) }.getOrNull() ?: return mutableListOf()
        return (0 until array.length()).mapNotNull { array.optJSONObject(it) }.toMutableList()
    }

    private fun write(entries: List<JSONObject>) {
        prefs.edit().putString(KEY, JSONArray(entries).toString()).commit()
    }

    companion object {
        const val PREFS = "recorder_native"
        private const val KEY = "finished_saves"
        private const val MAX_ENTRIES = 300
        private val LOCK = Any()

        private val nameFormatter: DateTimeFormatter = DateTimeFormatter.ofPattern("yyyyMMdd_HHmmss", Locale.US)
        private val nameRegex = Regex("^recording_(\\d{8}_\\d{6})\\.[^.]+$")

        /** The time in `recording_yyyyMMdd_HHmmss.<ext>`, as the native `RecordingDocumentOps`. */
        fun creationLikeTimestamp(fileName: String): Long? {
            val token = nameRegex.matchEntire(fileName)?.groupValues?.getOrNull(1) ?: return null
            return try {
                LocalDateTime.parse(token, nameFormatter).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
            } catch (_: DateTimeParseException) {
                null
            }
        }
    }
}
