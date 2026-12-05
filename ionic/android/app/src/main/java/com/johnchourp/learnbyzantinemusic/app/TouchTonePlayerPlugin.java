package com.johnchourp.learnbyzantinemusic.app;

import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.os.Build;
import android.os.Process;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * The 8 Ήχοι touch tones (ClickUp 1amndjntq9b, decision of gate 02: in the WebView a touch took ≈ 370 ms to sound).
 * One low-latency stream stays open while the page uses it, so a touch only swaps the voice: the new φθόγγος starts
 * with its own attack, as a fresh {@code PhthongTonePlayer} track did, and the one before fades out under it sample by
 * sample (gate 02's second condition), never in steps. Its TypeScript side is
 * {@code src/app/audio/native/touch-tone-player.ts}.
 */
@CapacitorPlugin(name = "TouchTonePlayer")
public class TouchTonePlayerPlugin extends Plugin {
    /** The fade of a released or replaced tone, the length of the native app's five 8 ms steps. */
    private static final int RELEASE_MS = 40;
    private static final int CHUNK = 256;

    private final Object lock = new Object();
    private Output output;

    /** The open stream and what it sounds: the held tone, and the one fading out under it. */
    private static final class Output {
        final AudioTrack track;
        final int sampleRate;
        final int releaseSamples;
        volatile boolean running = true;
        Thread thread;
        Voice current;
        Voice fading;

        Output(AudioTrack track, int sampleRate) {
            this.track = track;
            this.sampleRate = sampleRate;
            this.releaseSamples = Math.max(1, sampleRate * RELEASE_MS / 1000);
        }
    }

    private static final class Voice {
        final IsonTone tone;
        double gain = 1;
        double step;

        Voice(IsonTone tone) {
            this.tone = tone;
        }
    }

    @PluginMethod
    public void start(PluginCall call) {
        Double frequency = call.getDouble("frequency");
        if (frequency == null || frequency <= 0 || frequency.isNaN() || frequency.isInfinite()) {
            call.reject("frequency must be a positive number");
            return;
        }
        String timbre = call.getString("timbre", "CLEAN");
        synchronized (lock) {
            Output out = output != null ? output : open();
            if (out == null) {
                call.reject("could not open the audio output");
                return;
            }
            release(out);
            out.current = new Voice(new IsonTone(frequency, timbre, out.sampleRate));
        }
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        synchronized (lock) {
            if (output != null) {
                release(output);
            }
        }
        call.resolve();
    }

    /** Closes the stream: the page has left, or the app went to the background. */
    @PluginMethod
    public void close(PluginCall call) {
        shutDown();
        call.resolve();
    }

    @Override
    protected void handleOnPause() {
        shutDown();
    }

    @Override
    protected void handleOnDestroy() {
        shutDown();
    }

    /** The held tone starts to fade out; a tone already fading under it is dropped (two at most). */
    private void release(Output out) {
        Voice held = out.current;
        out.current = null;
        if (held == null) {
            return;
        }
        held.step = held.gain / out.releaseSamples;
        out.fading = held;
    }

    private Output open() {
        int sampleRate = AudioTrack.getNativeOutputSampleRate(AudioManager.STREAM_MUSIC);
        if (sampleRate <= 0) {
            sampleRate = 48_000;
        }
        int minBuffer = AudioTrack.getMinBufferSize(sampleRate, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT);
        if (minBuffer <= 0) {
            return null;
        }
        AudioTrack.Builder builder = new AudioTrack.Builder()
                .setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                        .build())
                .setAudioFormat(new AudioFormat.Builder()
                        .setSampleRate(sampleRate)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .build())
                .setBufferSizeInBytes(minBuffer)
                .setTransferMode(AudioTrack.MODE_STREAM);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            builder.setPerformanceMode(AudioTrack.PERFORMANCE_MODE_LOW_LATENCY);
        }
        AudioTrack track;
        try {
            track = builder.build();
            track.play();
        } catch (RuntimeException e) {
            return null;
        }
        Output out = new Output(track, sampleRate);
        out.thread = new Thread(() -> stream(out), "touch-tone-player");
        out.thread.start();
        output = out;
        return out;
    }

    private void stream(Output out) {
        Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO);
        short[] buffer = new short[CHUNK];
        while (out.running) {
            synchronized (lock) {
                for (int i = 0; i < CHUNK; i++) {
                    double value = 0;
                    if (out.current != null) {
                        value += out.current.tone.next();
                    }
                    Voice fading = out.fading;
                    if (fading != null) {
                        value += fading.tone.next() * fading.gain;
                        fading.gain -= fading.step;
                        if (fading.gain <= 0) {
                            out.fading = null;
                        }
                    }
                    buffer[i] = (short) Math.max(Short.MIN_VALUE, Math.min(Short.MAX_VALUE, Math.round(value * Short.MAX_VALUE)));
                }
            }
            if (out.track.write(buffer, 0, CHUNK) < 0) {
                break;
            }
        }
    }

    /**
     * Stops the stream. The track is stopped first, so a blocked write returns, and released only once its thread has
     * finished, so no thread writes to a released track (as {@code IsonService.halt}).
     */
    private void shutDown() {
        Output out;
        synchronized (lock) {
            out = output;
            output = null;
        }
        if (out == null) {
            return;
        }
        out.running = false;
        try {
            out.track.pause();
            out.track.flush();
            out.track.stop();
        } catch (IllegalStateException ignored) {
            // Already stopped.
        }
        if (out.thread != null) {
            try {
                out.thread.join(500);
            } catch (InterruptedException ignored) {
                Thread.currentThread().interrupt();
            }
            if (out.thread.isAlive()) {
                return;
            }
        }
        out.track.release();
    }
}
