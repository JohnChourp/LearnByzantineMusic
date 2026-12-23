package com.johnchourp.learnbyzantinemusic

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * Locks the pure language-code helpers the redesigned Settings language picker relies on:
 * normalization to a supported code and the native display name. It also keeps the texts of both
 * languages in what Google Play installs, because the picker can only show texts that are there.
 */
class AppLanguageTest {

    @Test
    fun supported_codes_are_el_and_en() {
        assertEquals("el", AppLanguage.languageGreek)
        assertEquals("en", AppLanguage.languageEnglish)
    }

    @Test
    fun normalizeLanguageCode_keeps_supported_codes() {
        assertEquals("el", AppLanguage.normalizeLanguageCode("el"))
        assertEquals("en", AppLanguage.normalizeLanguageCode("en"))
    }

    @Test
    fun normalizeLanguageCode_falls_back_to_greek() {
        assertEquals("el", AppLanguage.normalizeLanguageCode(null))
        assertEquals("el", AppLanguage.normalizeLanguageCode(""))
        assertEquals("el", AppLanguage.normalizeLanguageCode("fr"))
        // Case-sensitive set membership: an upper-case code is not supported, so it falls back.
        assertEquals("el", AppLanguage.normalizeLanguageCode("EN"))
    }

    @Test
    fun getNativeLanguageName_returns_native_label() {
        assertEquals("English", AppLanguage.getNativeLanguageName("en"))
        assertEquals("Ελληνικά", AppLanguage.getNativeLanguageName("el"))
        // Unsupported codes normalize to Greek first.
        assertEquals("Ελληνικά", AppLanguage.getNativeLanguageName("fr"))
    }

    /**
     * By default Google Play installs only the texts of the languages the phone uses. On a phone without
     * English, «English» then showed Greek, up to v1.19.5 (ClickUp `1amndjnxemx`). An APK always has both
     * languages, so no build or test of an APK can see this.
     */
    @Test
    fun the_play_bundle_keeps_both_languages() {
        val build = listOf(File("build.gradle.kts"), File("app/build.gradle.kts"))
            .first { it.isFile && "applicationId" in it.readText() }
        val code = build.readLines().joinToString("\n") { it.substringBefore("//") }

        assertTrue(
            "bundle { language { enableSplit = false } } is missing from ${build.absolutePath}",
            Regex("""\bbundle\s*\{\s*language\s*\{\s*enableSplit\s*=\s*false\s*\}""").containsMatchIn(code),
        )
    }
}
