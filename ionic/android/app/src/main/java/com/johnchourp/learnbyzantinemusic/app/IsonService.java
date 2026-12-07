package com.johnchourp.learnbyzantinemusic.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioFocusRequest;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.os.Build;
import android.os.IBinder;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

/**
 * Plays the ison as a foreground service of type mediaPlayback (gate subtask 02, ClickUp 1amndjntq96),
 * the way the native app's {@code IsonPlaybackService} does, so it keeps sounding with the screen off.
 * Interruptions (audio focus, unplugged headphones, devices coming and going) go back to the page
 * through {@link IsonPlayerPlugin#emit}.
 */
public class IsonService extends Service {
    static final String ACTION_PLAY = "lbm.ison.PLAY";
    static final String ACTION_RETUNE = "lbm.ison.RETUNE";
    static final String ACTION_STOP = "lbm.ison.STOP";
    static final String EXTRA_FREQUENCY = "frequency";
    static final String EXTRA_TIMBRE = "timbre";
    static final String EXTRA_VOLUME = "volume";

    private static final String CHANNEL_ID = "ison";
    private static final int NOTIFICATION_ID = 2;
    private static final int SAMPLE_RATE = 44_100;

    private AudioManager audioManager;
    private AudioFocusRequest focusRequest;
    /** The ison now sounding, or null. Each start gets its own, so an old thread never touches a new tone. */
    private Playback playback;

    /** One run of the ison: its own track, tone, thread and running flag. */
    private static final class Playback {
        final AudioTrack track;
        final IsonTone tone;
        final double volume;
        volatile boolean running = true;
        Thread thread;

        Playback(AudioTrack track, IsonTone tone, double volume) {
            this.track = track;
            this.tone = tone;
            this.volume = volume;
        }
    }

    private final BroadcastReceiver noisyReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(intent.getAction())) {
                IsonPlayerPlugin.emit("becoming-noisy", "headphones unplugged or disconnected");
            }
        }
    };

    private final AudioManager.OnAudioFocusChangeListener focusListener =
            change -> IsonPlayerPlugin.emit("focus", focusName(change));

    private final AudioDeviceCallback deviceCallback = new AudioDeviceCallback() {
        @Override
        public void onAudioDevicesAdded(AudioDeviceInfo[] added) {
            IsonPlayerPlugin.emit("device-added", describe(added));
        }

        @Override
        public void onAudioDevicesRemoved(AudioDeviceInfo[] removed) {
            IsonPlayerPlugin.emit("device-removed", describe(removed));
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        audioManager = getSystemService(AudioManager.class);
        ContextCompat.registerReceiver(
                this, noisyReceiver, new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY),
                ContextCompat.RECEIVER_NOT_EXPORTED);
        audioManager.registerAudioDeviceCallback(deviceCallback, null);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if (ACTION_PLAY.equals(action)) {
            goForeground();
            play(intent.getDoubleExtra(EXTRA_FREQUENCY, 220), intent.getStringExtra(EXTRA_TIMBRE),
                    intent.getDoubleExtra(EXTRA_VOLUME, 1));
        } else if (ACTION_RETUNE.equals(action)) {
            Playback current = playback;
            if (current != null) {
                current.tone.retune(intent.getDoubleExtra(EXTRA_FREQUENCY, 220));
            }
        } else if (ACTION_STOP.equals(action)) {
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        halt();
        unregisterReceiver(noisyReceiver);
        audioManager.unregisterAudioDeviceCallback(deviceCallback);
        abandonFocus();
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void play(double frequency, String timbre, double level) {
        halt();
        requestFocus();
        int minBuffer = AudioTrack.getMinBufferSize(SAMPLE_RATE, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT);
        AudioTrack created = new AudioTrack.Builder()
                .setAudioAttributes(attributes())
                .setAudioFormat(new AudioFormat.Builder()
                        .setSampleRate(SAMPLE_RATE)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .build())
                .setBufferSizeInBytes(Math.max(minBuffer, 4096))
                .setTransferMode(AudioTrack.MODE_STREAM)
                .build();
        Playback run = new Playback(created,
                new IsonTone(frequency, timbre == null ? "SOFT" : timbre, SAMPLE_RATE),
                Math.max(0, Math.min(1, level)));
        playback = run;
        created.play();
        run.thread = new Thread(() -> {
            short[] buffer = new short[1024];
            while (run.running) {
                run.tone.render(buffer, run.volume);
                int written = run.track.write(buffer, 0, buffer.length);
                if (written < 0) {
                    if (run.running) {
                        IsonPlayerPlugin.emit("error", "AudioTrack write failed (" + written + ")");
                    }
                    break;
                }
            }
        }, "ison-player");
        run.thread.start();
    }

    /**
     * Stops the ison now sounding. The track is stopped first, so a blocked write returns, and it is
     * released only once its thread has finished, so no thread ever writes to a released track.
     */
    private void halt() {
        Playback run = playback;
        playback = null;
        if (run == null) {
            return;
        }
        run.running = false;
        try {
            run.track.stop();
        } catch (IllegalStateException ignored) {
            // Already stopped.
        }
        if (run.thread != null) {
            try {
                run.thread.join(1000);
            } catch (InterruptedException ignored) {
                Thread.currentThread().interrupt();
            }
            if (run.thread.isAlive()) {
                // Never seen, but a write still blocked must not be released under it: leave this track.
                IsonPlayerPlugin.emit("error", "ison thread did not stop; its track was left unreleased");
                return;
            }
        }
        run.track.release();
    }

    private void goForeground() {
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && manager.getNotificationChannel(CHANNEL_ID) == null) {
            // The channel BackgroundIsonService also posts on: silent, as every native channel, whichever creates it.
            NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "Ισοκράτημα", NotificationManager.IMPORTANCE_LOW);
            channel.setShowBadge(false);
            channel.setSound(null, null);
            channel.enableVibration(false);
            manager.createNotificationChannel(channel);
        }
        Intent stop = new Intent(this, IsonService.class).setAction(ACTION_STOP);
        PendingIntent stopIntent = PendingIntent.getService(this, 0, stop, PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CHANNEL_ID)
                : new Notification.Builder(this);
        Notification notification = builder
                .setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle("Ισοκράτημα")
                .setContentText("PoC ήχου (02)")
                .setOngoing(true)
                .addAction(new Notification.Action.Builder(null, "Διακοπή", stopIntent).build())
                .build();
        ServiceCompat.startForeground(this, NOTIFICATION_ID, notification,
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK : 0);
    }

    private AudioAttributes attributes() {
        return new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                .build();
    }

    private void requestFocus() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(attributes())
                    .setOnAudioFocusChangeListener(focusListener)
                    .build();
            IsonPlayerPlugin.emit("focus-request", granted(audioManager.requestAudioFocus(focusRequest)));
        } else {
            IsonPlayerPlugin.emit("focus-request", granted(
                    audioManager.requestAudioFocus(focusListener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN)));
        }
    }

    private void abandonFocus() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (focusRequest != null) {
                audioManager.abandonAudioFocusRequest(focusRequest);
            }
        } else {
            audioManager.abandonAudioFocus(focusListener);
        }
    }

    private static String granted(int result) {
        return result == AudioManager.AUDIOFOCUS_REQUEST_GRANTED ? "granted" : "refused (" + result + ")";
    }

    private static String focusName(int change) {
        switch (change) {
            case AudioManager.AUDIOFOCUS_GAIN:
                return "gain";
            case AudioManager.AUDIOFOCUS_LOSS:
                return "loss";
            case AudioManager.AUDIOFOCUS_LOSS_TRANSIENT:
                return "loss-transient";
            case AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK:
                return "loss-transient-can-duck";
            default:
                return String.valueOf(change);
        }
    }

    private static String describe(AudioDeviceInfo[] devices) {
        StringBuilder text = new StringBuilder();
        for (AudioDeviceInfo device : devices) {
            if (text.length() > 0) {
                text.append(", ");
            }
            text.append(device.getType()).append(device.isSink() ? " out" : " in");
        }
        return text.toString();
    }
}
