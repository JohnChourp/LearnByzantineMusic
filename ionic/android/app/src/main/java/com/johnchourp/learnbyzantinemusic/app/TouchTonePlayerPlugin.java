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
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;

/**
 * The 8 Ήχοι touch tones (ClickUp 1amndjntq9b, decision of gate 02: in the WebView a touch took ≈ 370 ms to sound).
 * One low-latency stream stays open while the page uses it, so a touch only swaps the voice: the new φθόγγος starts
 * with its own attack, as a fresh {@code PhthongTonePlayer} track did, and the one before fades out under it sample by
 * sample (gate 02's second condition), never in steps. Silent for {@link #IDLE_CLOSE_MS}, the stream closes, as the
 * native player holds no track between tones; the next touch opens a fresh one. Its TypeScript side is
 * {@code src/app/audio/native/touch-tone-player.ts}.
 */
@CapacitorPlugin(name = "TouchTonePlayer")
public class TouchTonePlayerPlugin extends Plugin {
    /** The fade of a released or replaced tone, the length of the native app's five 8 ms steps. */
    private static final int RELEASE_MS = 40;
    private static final int CHUNK = 256;
    /** How long the stream stays open with nothing to sound: a run of touches keeps it, a pause closes it. */
    static final int IDLE_CLOSE_MS = 5_000;

    private final Object lock = new Object();
    private Output output;

    /** The open stream and what it sounds: the held tone, and those still fading out under it. */
    private static final class Output {
        final AudioTrack track;
        final int sampleRate;
        final int releaseSamples;
        volatile boolean running = true;
        Thread thread;
        Voice current;
        /** Every released tone fades to its end: dropping one mid-fade would click on a fast drag. */
        final List<Voice> fading = new ArrayList<>();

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

    /** The held tone starts to fade out, under any still fading: each ends only at the end of its own fade. */
    private void release(Output out) {
        Voice held = out.current;
        out.current = null;
        if (held == null) {
            return;
        }
        held.step = held.gain / out.releaseSamples;
        out.fading.add(held);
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

    /**
     * Feeds the track till the stream closes or the track dies (a route change can invalidate a low-latency track:
     * {@code write} then fails). The thread releases its own track on the way out, so a stalled write never leaks it,
     * and a dead stream is forgotten, so the next touch opens a fresh one instead of feeding nothing.
     */
    private void stream(Output out) {
        Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO);
        try {
            feed(out);
        } finally {
            synchronized (lock) {
                if (output == out) {
                    output = null;
                }
            }
            out.track.release();
        }
    }

    /** Whether [idleSamples] of silence at [sampleRate] are enough to close the stream. */
    static boolean idleLongEnough(long idleSamples, int sampleRate) {
        return idleSamples * 1000L >= (long) IDLE_CLOSE_MS * sampleRate;
    }

    private void feed(Output out) {
        short[] buffer = new short[CHUNK];
        long idleSamples = 0;
        while (out.running) {
            synchronized (lock) {
                // Forgotten under the lock, so a touch either finds this stream still sounding or opens a new one.
                idleSamples = out.current == null && out.fading.isEmpty() ? idleSamples + CHUNK : 0;
                if (idleLongEnough(idleSamples, out.sampleRate)) {
                    out.running = false;
                    if (output == out) {
                        output = null;
                    }
                    return;
                }
                for (int i = 0; i < CHUNK; i++) {
                    double value = 0;
                    if (out.current != null) {
                        value += out.current.tone.next();
                    }
                    for (Iterator<Voice> it = out.fading.iterator(); it.hasNext(); ) {
                        Voice fading = it.next();
                        value += fading.tone.next() * fading.gain;
                        fading.gain -= fading.step;
                        if (fading.gain <= 0) {
                            it.remove();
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
     * Stops the stream. The track is stopped, so a blocked write returns; its thread then releases it, so no thread
     * ever writes to a released track (as {@code IsonService.halt}) and a thread slow to finish still frees it.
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
            // Already stopped, or released by its thread.
        }
        try {
            out.thread.join(500);
        } catch (InterruptedException ignored) {
            Thread.currentThread().interrupt();
        }
    }
}
