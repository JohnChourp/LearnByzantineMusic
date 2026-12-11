package com.johnchourp.learnbyzantinemusic.app.recorder

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.view.WindowManager
import androidx.activity.result.ActivityResult
import androidx.documentfile.provider.DocumentFile
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import com.johnchourp.learnbyzantinemusic.app.openPicker
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.launch
import org.json.JSONObject

/**
 * The page's handle on the process's [RecordingSession] (ClickUp 1amndjntq9a, PR 2a). Its TypeScript side is
 * `src/app/audio/native/recorder.ts`.
 *
 * The page only shows the session and forwards taps, as the native «Ηχογραφήσεις» screen did: the recording belongs
 * to the process, so a WebView reload or the app leaving the screen neither stops nor deletes it, and the
 * notification's buttons work with no page at all.
 *
 * Events: `state` on every change of the session or of its pending list, `finishedSave` for each recording that
 * reached the folder (also queued in [FinishedSaves] until the page acknowledges it), and `openRecordings` when the
 * notification is tapped (kept until a listener takes it).
 */
@CapacitorPlugin(
    name = "Recorder",
    permissions = [
        Permission(alias = RecorderPlugin.MICROPHONE, strings = [Manifest.permission.RECORD_AUDIO]),
        Permission(alias = RecorderPlugin.NOTIFICATIONS, strings = [Manifest.permission.POST_NOTIFICATIONS]),
    ],
)
class RecorderPlugin : Plugin(), RecordingSessions.Listener {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private lateinit var session: RecordingSession
    private lateinit var finishedSaves: FinishedSaves

    override fun load() {
        session = RecordingSessions.get(context)
        finishedSaves = FinishedSaves(context)
        RecordingSessions.listener = this
        scope.launch {
            session.state.combine(session.pendingState) { state, pending -> snapshot(state, pending) }
                .collect { notifyListeners("state", it) }
        }
        // While recording or paused the screen stays on, as on the native screen: if the foreground service was
        // refused, Android 9+ would hand a backgrounded app silence instead of the microphone (KeepScreenOnTest).
        scope.launch { session.state.collect { keepScreenOn(it.keepsScreenOn) } }
        activity?.intent?.let(::forwardOpenRequest)
    }

    override fun handleOnNewIntent(intent: Intent) {
        super.handleOnNewIntent(intent)
        forwardOpenRequest(intent)
    }

    override fun handleOnDestroy() {
        if (RecordingSessions.listener === this) RecordingSessions.listener = null
        scope.cancel()
        super.handleOnDestroy()
    }

    override fun onFinishedSave(entry: JSONObject) {
        notifyListeners("finishedSave", JSObject.fromJSONObject(entry))
    }

    @PluginMethod
    fun getState(call: PluginCall) {
        call.resolve(snapshot(session.state.value, session.pendingState.value))
    }

    /** The microphone first (refused: rejected with `MIC_DENIED`), then on Android 13+ the notification, asked once. */
    @PluginMethod
    fun start(call: PluginCall) {
        if (getPermissionState(MICROPHONE) != PermissionState.GRANTED) {
            requestPermissionForAlias(MICROPHONE, call, "startAfterMicrophone")
            return
        }
        startAfterMicrophone(call)
    }

    @PermissionCallback
    private fun startAfterMicrophone(call: PluginCall) {
        if (getPermissionState(MICROPHONE) != PermissionState.GRANTED) {
            call.reject("The microphone permission was not granted", "MIC_DENIED")
            return
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            getPermissionState(NOTIFICATIONS) == PermissionState.PROMPT
        ) {
            requestPermissionForAlias(NOTIFICATIONS, call, "startRecording")
            return
        }
        startRecording(call)
    }

    /** Records whether or not notifications are allowed: without them it records, just with no notification. */
    @PermissionCallback
    private fun startRecording(call: PluginCall) {
        val target = RecordingTarget(
            folderSegments = call.getArray("folderSegments")?.toList<Any?>()?.mapNotNull { it as? String }
                ?.filter { it.isNotBlank() }
                .orEmpty(),
            folderMatchPrefix = call.getString("matchPrefix")?.takeIf { it.isNotBlank() },
            label = call.getString("label")?.takeIf { it.isNotBlank() },
        )
        val started = session.start(target)
        // After the session: the service only stays while a recording is active. The page is visible now, which a
        // microphone foreground service needs; a refusal leaves the recording as it is (RecordingService).
        val inForeground = started && RecordingService.start(context)
        call.resolve(JSObject().put("started", started).put("foregroundService", inForeground))
    }

    @PluginMethod
    fun pause(call: PluginCall) {
        session.pause()
        call.resolve()
    }

    @PluginMethod
    fun resume(call: PluginCall) {
        session.resume()
        call.resolve()
    }

    /** Stops and saves; the outcome arrives as the `state` event's lastEvent. */
    @PluginMethod
    fun stop(call: PluginCall) {
        call.resolve(JSObject().put("stopping", session.stop()))
    }

    /** The user's explicit «Απόρριψη», after the page asked to confirm. */
    @PluginMethod
    fun discard(call: PluginCall) {
        call.resolve(JSObject().put("discarded", session.discard()))
    }

    @PluginMethod
    fun savePending(call: PluginCall) {
        val recording = pendingOf(call) ?: return
        call.resolve(JSObject().put("accepted", session.savePending(recording)))
    }

    @PluginMethod
    fun deletePending(call: PluginCall) {
        val recording = pendingOf(call) ?: return
        call.resolve(JSObject().put("accepted", session.deletePending(recording)))
    }

    /** The system folder picker; the page stores the returned `uri` as `recordings_folder_tree_uri`. */
    @PluginMethod
    fun pickFolder(call: PluginCall) {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).addFlags(
            Intent.FLAG_GRANT_READ_URI_PERMISSION or
                Intent.FLAG_GRANT_WRITE_URI_PERMISSION or
                Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION,
        )
        openPicker(call, intent, "folderPicked")
    }

    @ActivityCallback
    private fun folderPicked(call: PluginCall, result: ActivityResult) {
        val uri = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || uri == null) {
            call.resolve(JSObject().put("cancelled", true))
            return
        }
        val taken = runCatching {
            context.contentResolver.takePersistableUriPermission(
                uri,
                Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION,
            )
        }
        if (taken.isFailure) {
            call.reject("The folder permission could not be kept", "FOLDER_PERMISSION")
            return
        }
        call.resolve(folderInfo(uri).put("cancelled", false))
    }

    /** Whether the stored folder can be written now; the folder of `lbm_device`, as a save would use it. */
    @PluginMethod
    fun folderStatus(call: PluginCall) {
        val uri = RecorderAndroid.folderUri(context)
        call.resolve(if (uri == null) JSObject().put("usable", false) else folderInfo(uri))
    }

    /**
     * «Άνοιγμα φακέλου»: the stored folder in another app, as natively ([FolderOpener]); [title] is the chooser's.
     * Resolves `{ opened }`, false when no folder is stored, it is no longer usable (as [folderStatus] judges it: the
     * page then asks for a folder) or nothing could start.
     */
    @PluginMethod
    fun openFolder(call: PluginCall) {
        val uri = RecorderAndroid.folderUri(context)
        if (uri == null || folderInfo(uri).getBoolean("usable", false) != true) {
            call.resolve(JSObject().put("opened", false))
            return
        }
        val title = call.getString("title") ?: ""
        activity.runOnUiThread {
            call.resolve(JSObject().put("opened", FolderOpener.open(activity, uri, title)))
        }
    }

    @PluginMethod
    fun takeFinishedSaves(call: PluginCall) {
        val entries = JSArray()
        finishedSaves.list().forEach { entries.put(it) }
        call.resolve(JSObject().put("entries", entries))
    }

    @PluginMethod
    fun ackFinishedSaves(call: PluginCall) {
        val ids = call.getArray("ids")?.toList<Any?>()?.mapNotNull { it as? String }.orEmpty()
        finishedSaves.ack(ids)
        call.resolve()
    }

    private fun pendingOf(call: PluginCall): PendingRecording? {
        val id = call.getString("id")
        val recording = id?.let { wanted -> session.pendingState.value.recordings.firstOrNull { it.id == wanted } }
        if (recording == null) call.reject("No pending recording $id", "NOT_FOUND")
        return recording
    }

    private fun folderInfo(uri: Uri): JSObject {
        val folder = runCatching { DocumentFile.fromTreeUri(context, uri) }.getOrNull()
        val usable = folder != null && runCatching {
            folder.exists() && folder.isDirectory && folder.canRead() && folder.canWrite()
        }.getOrDefault(false)
        return JSObject()
            .put("uri", uri.toString())
            .put("name", runCatching { folder?.name }.getOrNull())
            .put("usable", usable)
    }

    private fun keepScreenOn(on: Boolean) {
        val window = activity?.window ?: return
        if (on) {
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        } else {
            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
    }

    private fun forwardOpenRequest(intent: Intent) {
        if (!intent.getBooleanExtra(RecordingNotification.EXTRA_OPEN_RECORDINGS, false)) return
        intent.removeExtra(RecordingNotification.EXTRA_OPEN_RECORDINGS)
        // Reopened from recents after the process died, Android hands back the tap's original intent, extra and all:
        // that was an old tap, already answered.
        if (RecordingNotification.isFreshTap(intent.flags)) notifyListeners("openRecordings", JSObject(), true)
    }

    companion object {
        const val MICROPHONE = "microphone"
        const val NOTIFICATIONS = "notifications"

        /** What the page shows; `elapsedMs` is at [android.os.SystemClock.elapsedRealtime] now, `running` while it grows. */
        fun snapshot(state: RecordingSessionState, pending: PendingState): JSObject {
            val now = android.os.SystemClock.elapsedRealtime()
            val result = JSObject()
                .put("phase", state.phase.name)
                .put("elapsedMs", state.elapsedAt(now))
                .put("running", state.recordingSince != null)
                .put("target", state.target?.let(::targetJson) ?: JSONObject.NULL)
                .put("lastEvent", state.lastEvent?.let(::eventJson) ?: JSONObject.NULL)
            val list = JSArray()
            pending.recordings.forEach { recording ->
                list.put(
                    JSONObject()
                        .put("id", recording.id)
                        .put("baseName", recording.baseName)
                        .put("durationMs", recording.durationMs)
                        .put("recordedAt", recording.recordedAtMillis)
                        .put("label", recording.meta.target.label ?: JSONObject.NULL)
                        .put("busy", recording.id in pending.busyIds),
                )
            }
            return result.put("pending", list)
        }

        private fun targetJson(target: RecordingTarget): JSONObject =
            JSONObject()
                .put("folderSegments", JSArray(target.folderSegments))
                .put("matchPrefix", target.folderMatchPrefix ?: JSONObject.NULL)
                .put("label", target.label ?: JSONObject.NULL)

        private fun eventJson(event: RecordingEvent): JSONObject = when (event) {
            is RecordingEvent.Saved -> JSONObject()
                .put("kind", "saved")
                .put("fileName", event.fileName)
                .put("fellBackFrom", event.fellBackFrom?.name ?: JSONObject.NULL)
            is RecordingEvent.KeptInApp -> JSONObject().put("kind", "keptInApp").put("name", event.name)
            RecordingEvent.SaveFailed -> JSONObject().put("kind", "saveFailed")
            RecordingEvent.StartFailed -> JSONObject().put("kind", "startFailed")
        }
    }
}
