package com.johnchourp.learnbyzantinemusic.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.drawable.Icon
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import org.json.JSONObject

/**
 * «Συνέχισε στο παρασκήνιο» (ClickUp 1amndjntq9b, PR 6b), ported from the native `IsonPlaybackService`: the ison
 * playing on with the screen off, or over a book or a PDF in another app.
 *
 * **Flow.** With the option on, the «8 Ήχοι» page never sounds the ison itself: it hands every change here from the
 * first moment ([play], [stop]), so leaving the page hands nothing over and nothing clicks. A foreground service of
 * type `mediaPlayback` owns one [IsonStream] and a media-style notification: φθόγγος −/+, «Στάση», the mode's name,
 * and a tap that opens the page. The page follows what plays here through [Listener.changed].
 *
 * **Decisions** are [BackgroundIsonState]'s: −/+ walk «Ίσον σε…»'s choices, and the ison stops by itself after an
 * hour or when the headphones come out. A stop from the notification, the hour or the headphones leaves a quiet
 * notification whose «Αναπαραγωγή» reopens the page with the same ison sounding.
 *
 * **Never a trap.** It asks for no audio focus and never touches the microphone. It is started with a plain
 * `startService` from the visible page, never `startForegroundService`, whose failure to reach the foreground gets
 * the process killed, and «Αναπαραγωγή» goes through the page for the same reason. A refused `startForeground` is
 * logged and reported through [Listener.refused], and the page plays the ison itself.
 */
class BackgroundIsonService : Service() {

    /** The page's side, through `BackgroundIsonPlugin`; called on the main thread. */
    interface Listener {
        fun changed(playing: BackgroundIsonCall?)

        fun refused()
    }

    private val ison = BackgroundIsonState()
    private val stream = IsonStream()
    private val handler = Handler(Looper.getMainLooper())
    private val timeUpCheck = Runnable { checkTimeUp() }

    /** The last call played, so a stopped notification can name it and play it again. */
    private var last: BackgroundIsonCall? = null
    private var inForeground = false
    private var lastStartId = 0
    /** The channel's name and description as last set, so it is renamed only for a new language. */
    private var channelWords: Pair<String, String>? = null

    private val becomingNoisy = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action != AudioManager.ACTION_AUDIO_BECOMING_NOISY) return
            if (ison.onBecomingNoisy() == BackgroundIsonState.Sound.STOP) pause()
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        live = stream
        ContextCompat.registerReceiver(
            this,
            becomingNoisy,
            IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY),
            ContextCompat.RECEIVER_NOT_EXPORTED,
        )
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        lastStartId = startId
        if (intent?.action == ACTION_PLAY) starts.received()
        when (intent?.action) {
            ACTION_PLAY -> {
                val call = intent.getStringExtra(EXTRA_CALL)
                    ?.let { runCatching { BackgroundIsonJson.read(JSONObject(it)) }.getOrNull() }
                if (call == null) finish() else play(call)
            }
            ACTION_MOVE -> move(intent.getIntExtra(EXTRA_DIRECTION, 0))
            ACTION_PAUSE -> pause()
            else -> finish()
        }
        // A killed service stays down: an ison must never come back by itself.
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        handler.removeCallbacks(timeUpCheck)
        runCatching { unregisterReceiver(becomingNoisy) }
        if (live === stream) live = null
        stream.stop()
        publish(null)
        // Not while a play the page sent is still on its way: it starts the next instance, which must stay stoppable.
        if (starts.allReceived()) active = false
        super.onDestroy()
    }

    private fun play(call: BackgroundIsonCall) {
        val now = SystemClock.elapsedRealtime()
        val sound = ison.play(call.request, call.timbre, now)
        val promoted = inForeground
        if (!(promoted || goForeground(call))) return refuse()
        last = call
        if (promoted) {
            // A new language renames the channel too.
            ensureChannel(call.texts)
            show(notification(call, playing = true))
        }
        val hz = call.request.held.frequencyHz
        val sounding = when (sound) {
            BackgroundIsonState.Sound.START -> stream.start(hz, call.timbre)
            BackgroundIsonState.Sound.TIMBRE -> stream.changeTimbre(hz, call.timbre) || stream.start(hz, call.timbre)
            BackgroundIsonState.Sound.RETUNE -> stream.retune(hz) || stream.start(hz, call.timbre)
            // The same ison again: still sounding, unless its track died meanwhile.
            BackgroundIsonState.Sound.NONE -> stream.sounding || stream.start(hz, call.timbre)
            BackgroundIsonState.Sound.STOP -> true
        }
        if (!sounding) return refuse()
        publish(call)
        scheduleTimeUp(now)
    }

    private fun move(direction: Int) {
        val sound = ison.move(direction)
        // A button of a notification that has just stopped: nothing to move, so the service goes.
        val request = ison.request ?: return finish()
        val call = (last ?: return finish()).copy(request = request)
        val hz = request.held.frequencyHz
        if (sound == BackgroundIsonState.Sound.RETUNE && !stream.retune(hz) && !stream.start(hz, call.timbre)) {
            return refuse()
        }
        last = call
        show(notification(call, playing = true))
        publish(call)
    }

    /** Stops the sound but leaves a quiet notification that plays it again; the service itself goes. */
    private fun pause() {
        handler.removeCallbacks(timeUpCheck)
        ison.stop()
        stream.stop()
        publish(null)
        val call = last ?: return finish()
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_DETACH)
        inForeground = false
        show(notification(call, playing = false))
        stopSelf(lastStartId)
    }

    /** The platform would not let it play: the page plays the ison itself, and the service goes. */
    private fun refuse() {
        ison.stop()
        listener?.refused()
        finish()
    }

    /** Silence, no notification, no service. */
    private fun finish() {
        handler.removeCallbacks(timeUpCheck)
        ison.stop()
        stream.stop()
        publish(null)
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        inForeground = false
        // Only if no newer start arrived meanwhile: the page's next «play», racing this exit.
        stopSelf(lastStartId)
    }

    private fun scheduleTimeUp(nowMillis: Long) {
        handler.removeCallbacks(timeUpCheck)
        ison.millisUntilTimeUp(nowMillis)?.let { handler.postDelayed(timeUpCheck, it) }
    }

    private fun checkTimeUp() {
        val now = SystemClock.elapsedRealtime()
        if (ison.isTimeUp(now)) pause() else scheduleTimeUp(now)
    }

    /** False when the platform refuses the foreground: logged, and the page plays the ison itself. */
    private fun goForeground(call: BackgroundIsonCall): Boolean =
        try {
            ensureChannel(call.texts)
            ServiceCompat.startForeground(
                this,
                NOTIFICATION_ID,
                notification(call, playing = true),
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK else 0,
            )
            inForeground = true
            true
        } catch (failure: Exception) {
            Log.w(TAG, "could not put the ison in the foreground; the page plays it instead", failure)
            false
        }

    private fun ensureChannel(texts: IsonTexts) {
        val words = texts.channel to texts.channelDescription
        if (words == channelWords) return
        val manager = getSystemService(NotificationManager::class.java) ?: return
        channelWords = words
        val channel = NotificationChannel(CHANNEL_ID, texts.channel, NotificationManager.IMPORTANCE_LOW)
        channel.description = texts.channelDescription
        channel.setShowBadge(false)
        // Silent, as every native channel: it must never sound over the ison it controls.
        channel.setSound(null, null)
        channel.enableVibration(false)
        // Creating it again only renames it, in the language the page shows now.
        manager.createNotificationChannel(channel)
    }

    /** Re-posts. Without the Android 13+ permission it would not be shown: nothing to do. */
    @SuppressLint("MissingPermission")
    private fun show(notification: Notification) {
        if (!canPost(this)) return
        getSystemService(NotificationManager::class.java)?.notify(NOTIFICATION_ID, notification)
    }

    // ---- the notification ---------------------------------------------------------------------------

    private fun notification(call: BackgroundIsonCall, playing: Boolean): Notification {
        val builder = Notification.Builder(this, CHANNEL_ID)
        val texts = call.texts
        val held = call.request.held.label
        builder
            .setSmallIcon(R.drawable.ic_notification_ison)
            .setContentTitle(texts.format(texts.title, call.request.modeName))
            .setContentText(texts.format(if (playing) texts.playing else texts.stopped, held))
            .setContentIntent(openPage(call, play = false))
            .setOngoing(playing)
            .setShowWhen(false)
            .setOnlyAlertOnce(true)
            .setCategory(Notification.CATEGORY_TRANSPORT)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
        if (playing) {
            builder
                .addAction(action(android.R.drawable.ic_media_previous, texts.lower, moveIntent(-1)))
                .addAction(action(android.R.drawable.ic_media_pause, texts.stop, pauseIntent()))
                .addAction(action(android.R.drawable.ic_media_next, texts.higher, moveIntent(+1)))
                .setStyle(Notification.MediaStyle().setShowActionsInCompactView(0, 1, 2))
        } else {
            builder
                .addAction(action(android.R.drawable.ic_media_play, texts.play, openPage(call, play = true)))
                .setStyle(Notification.MediaStyle().setShowActionsInCompactView(0))
        }
        return builder.build()
    }

    private fun action(icon: Int, title: String, intent: PendingIntent): Notification.Action =
        Notification.Action.Builder(Icon.createWithResource(this, icon), title, intent).build()

    /** While it plays the service is in the foreground, so its own buttons may start it. */
    private fun moveIntent(direction: Int): PendingIntent =
        PendingIntent.getService(
            this,
            if (direction > 0) REQUEST_HIGHER else REQUEST_LOWER,
            Intent(this, BackgroundIsonService::class.java).setAction(ACTION_MOVE).putExtra(EXTRA_DIRECTION, direction),
            PENDING_FLAGS,
        )

    private fun pauseIntent(): PendingIntent =
        PendingIntent.getService(
            this,
            REQUEST_PAUSE,
            Intent(this, BackgroundIsonService::class.java).setAction(ACTION_PAUSE),
            PENDING_FLAGS,
        )

    /**
     * The page, on the mode that sounds, for this opening only; with [play], sounding that same ison again: after a
     * stop the service is gone, and only a visible page may start it.
     */
    private fun openPage(call: BackgroundIsonCall, play: Boolean): PendingIntent {
        val intent = Intent(this, MainActivity::class.java)
            .putExtra(EXTRA_OPEN_MODE, call.request.modeKey)
            .putExtra(EXTRA_OPEN_INDEX, call.request.index)
            .putExtra(EXTRA_OPEN_PLAY, play)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        return PendingIntent.getActivity(this, if (play) REQUEST_PLAY else REQUEST_OPEN, intent, PENDING_FLAGS)
    }

    companion object {
        private const val TAG = "LbmBackgroundIson"
        /**
         * The native `AppNotifications.Channel.ISON` id (ClickUp 1amndjntq9b), so that after the update from Play
         * (subtask 13) the channel, and whatever the user set on it, stays the same.
         */
        private const val CHANNEL_ID = "ison"
        private const val NOTIFICATION_ID = 7

        private const val ACTION_PLAY = "com.johnchourp.learnbyzantinemusic.ison.PLAY"
        private const val ACTION_MOVE = "com.johnchourp.learnbyzantinemusic.ison.MOVE"
        private const val ACTION_PAUSE = "com.johnchourp.learnbyzantinemusic.ison.PAUSE"
        private const val ACTION_STOP = "com.johnchourp.learnbyzantinemusic.ison.STOP"
        private const val EXTRA_CALL = "call"
        private const val EXTRA_DIRECTION = "direction"

        /** The notification's way into the page: its mode, the φθόγγος held, and whether to sound it again. */
        const val EXTRA_OPEN_MODE = "com.johnchourp.learnbyzantinemusic.ison.OPEN_MODE"
        const val EXTRA_OPEN_INDEX = "com.johnchourp.learnbyzantinemusic.ison.OPEN_INDEX"
        const val EXTRA_OPEN_PLAY = "com.johnchourp.learnbyzantinemusic.ison.OPEN_PLAY"

        private const val REQUEST_OPEN = 1
        private const val REQUEST_LOWER = 2
        private const val REQUEST_PAUSE = 3
        private const val REQUEST_HIGHER = 4
        private const val REQUEST_PLAY = 5
        private const val PENDING_FLAGS = PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT

        /** The page's listener; set by the plugin while it lives. */
        @Volatile
        var listener: Listener? = null

        /** What sounds now, or null: for a page that opens over it. */
        @Volatile
        var playing: BackgroundIsonCall? = null
            private set

        /** True from a [play] until the service is gone, so [stop] knows there is something to stop. */
        @Volatile
        private var active = false

        private val starts = IsonStarts()

        /** The stream of the service that lives now, for the tones over its ison. */
        @Volatile
        private var live: IsonStream? = null

        /** A tone over the ison, in its own stream; null when no ison sounds ([IsonStream.tone]). */
        fun tone(frequencyHz: Double): Double? = live?.tone(frequencyHz)

        fun endTone() {
            live?.endTone()
        }

        private fun publish(call: BackgroundIsonCall?) {
            playing = call
            listener?.changed(call)
        }

        /** From the visible page: starts the ison or moves it. False when it could not even start. */
        fun play(context: Context, call: JSONObject): Boolean =
            try {
                starts.sending()
                active = true
                context.startService(
                    Intent(context, BackgroundIsonService::class.java)
                        .setAction(ACTION_PLAY)
                        .putExtra(EXTRA_CALL, call.toString()),
                )
                true
            } catch (failure: RuntimeException) {
                // [active] stays as it was: a stop then only reaches a service that may still be there.
                starts.notSent()
                Log.w(TAG, "could not start the ison service; the page plays it instead", failure)
                false
            }

        /** Silences a sounding ison and removes its notification; a stopped one keeps its «Αναπαραγωγή». */
        fun stop(context: Context) {
            if (!active) return
            // Through the service, in order behind the start it follows.
            runCatching {
                context.startService(Intent(context, BackgroundIsonService::class.java).setAction(ACTION_STOP))
            }
        }

        /** «Συνέχισε στο παρασκήνιο» turned off: stops it, and clears even a stopped notification. */
        fun forget(context: Context) {
            stop(context)
            context.getSystemService(NotificationManager::class.java)?.cancel(NOTIFICATION_ID)
        }

        fun canPost(context: Context): Boolean {
            val granted = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
                ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
                PackageManager.PERMISSION_GRANTED
            return granted && (context.getSystemService(NotificationManager::class.java)?.areNotificationsEnabled() ?: false)
        }
    }
}
