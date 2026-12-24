package com.johnchourp.learnbyzantinemusic.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * Capacitor calls `getDeclaredMethods()` on every plugin as the app opens (`Plugin.initializeActivityLaunchers`). Android
 * then looks up each class named in a signature, private methods included, and closes the app if it does not have one.
 * No `SDK_INT` check helps, and lint does not see it (seen on Android 7, ClickUp 1amndjnxbc1).
 */
class PluginSignaturesTest {

    /** Android classes that a plugin's methods may name: each one is in Android 8.0 (API 26, the app's `minSdk`). */
    private val inAndroid8 = setOf(
        "android.app.NotificationManager",
        "android.app.TimePickerDialog",
        "android.content.Context",
        "android.content.DialogInterface",
        "android.content.Intent",
        "android.content.res.Configuration",
        "android.media.MediaPlayer",
        "android.net.Uri",
        "android.os.Bundle",
        "android.os.Vibrator",
        "android.service.notification.StatusBarNotification",
        "android.view.KeyEvent",
        "android.view.View",
        "android.webkit.WebView",
        "android.widget.TimePicker",
    )

    /** What is checked: Android's classes. */
    private val checked = Regex("""^android\.""")

    /** The plugins that Capacitor's `Bridge.registerAllPlugins` adds by itself. */
    private val builtIn = listOf("CapacitorCookies", "WebView", "CapacitorHttp", "SystemBars").map { "com.getcapacitor.plugin.$it" }

    /** Capacitor's, the app's own, from `MainActivity`, and those of npm, from the list that `cap sync` writes. */
    private val plugins: List<Class<*>> by lazy {
        val source = file("src/main/java/com/johnchourp/learnbyzantinemusic/app/MainActivity.java").readText()
        val own = Regex("""registerPlugin\((\w+)\.class\)""").findAll(source).map { it.groupValues[1] }.map { name ->
            Regex("""import ([\w.]+\.$name);""").find(source)?.groupValues?.get(1)
                ?: "com.johnchourp.learnbyzantinemusic.app.$name"
        }.toList()
        val npm = Regex(""""classpath":\s*"([\w.]+)"""").findAll(file("src/main/assets/capacitor.plugins.json").readText())
            .map { it.groupValues[1] }.toList()
        assertTrue("the plugins of MainActivity: $own", own.size >= 17)
        assertTrue("the plugins of npm: $npm", npm.size >= 5)
        (builtIn + own + npm).map { Class.forName(it, false, javaClass.classLoader) }
    }

    private fun file(path: String) = File(path).takeIf { it.isFile } ?: File("app/$path")

    @Test
    fun noPluginMethodNamesAnAndroidClassThatAndroid8DoesNotHave() {
        // Capacitor walks up to `Object`, so a parent's methods count too.
        val classes = plugins.flatMap { plugin -> generateSequence(plugin) { it.superclass }.filter { it != Any::class.java } }
        val named = classes.distinct().flatMap { plugin ->
            plugin.declaredMethods.flatMap { method ->
                (method.parameterTypes.toList() + method.returnType)
                    .map { it.name.removePrefix("[L").removeSuffix(";") }
                    .filter { checked.containsMatchIn(it) && it !in inAndroid8 }
                    .map { "${plugin.simpleName}.${method.name}: $it" }
            }
        }
        assertEquals("a class newer than Android 8, or one to add to the list", emptyList<String>(), named)
    }
}
