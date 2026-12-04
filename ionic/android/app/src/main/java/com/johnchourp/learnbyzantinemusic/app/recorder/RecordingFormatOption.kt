package com.johnchourp.learnbyzantinemusic.app.recorder

/**
 * The audio formats, from the native `RecordingFormatOption` (ClickUp 1amndjntq9a); the TypeScript side is
 * `src/app/logic/recordings/recording-format.ts`.
 *
 * Every one is recognised; FLAC, WAV, AAC and M4A are recorded, on every Android version. Decision 3 of
 * subtask 00: MP3 and opus are not recorded here, so a stored choice of either records as M4A, as the native
 * app already did below Android 10; an unknown or blank one records as FLAC. The opus encoder of
 * [AudioTranscoder] stays as the native app has it and is never asked for.
 */
enum class RecordingFormatOption(
    val extension: String,
    val mimeType: String,
    private val recordable: Boolean,
) {
    FLAC("flac", "audio/flac", true),
    MP3("mp3", "audio/mpeg", false),
    WAV("wav", "audio/wav", true),
    AAC("aac", "audio/aac", true),
    M4A("m4a", "audio/mp4", true),
    OPUS("opus", "audio/ogg", false);

    /** Whether this app records to it. The SDK is kept from the native signature; no format depends on it. */
    @Suppress("UNUSED_PARAMETER")
    fun isRecordableOn(sdkInt: Int): Boolean = recordable

    companion object {
        /** What a format the app does not record to is recorded as instead. */
        val RECORDING_REPLACEMENT = M4A

        /** The stored choice as a format to record to: blank or unknown is FLAC, MP3 and opus are M4A. */
        fun forRecording(rawValue: String?): RecordingFormatOption {
            if (rawValue.isNullOrBlank()) return FLAC
            val stored = entries.firstOrNull { it.name == rawValue.uppercase() } ?: return FLAC
            return if (stored.recordable) stored else RECORDING_REPLACEMENT
        }

        /** The MIME type of a file by its extension, for opening and sharing it (the native helper, PR 4a). */
        fun resolveMimeTypeByFileName(fileName: String?): String? {
            val extension = fileName?.substringAfterLast('.', "")?.trim()?.lowercase() ?: return null
            return entries.firstOrNull { it.extension == extension }?.mimeType
        }
    }
}
