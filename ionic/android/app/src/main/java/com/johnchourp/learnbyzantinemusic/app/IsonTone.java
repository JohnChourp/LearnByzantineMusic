package com.johnchourp.learnbyzantinemusic.app;

/**
 * The ison's samples for the native player (gate subtask 02, ClickUp 1amndjntq96): the same timbres,
 * 12 ms attack and 50 ms glide as the native app's {@code ToneVoice} and the web's
 * {@code src/app/audio/tone-voice.ts}, so the drone sounds the same whichever side plays it.
 */
final class IsonTone {
    static final double AMPLITUDE = 0.18;
    private static final double TWO_PI = 2 * Math.PI;

    private final double sampleRate;
    private final double[][] harmonics;
    private final double harmonicGainSum;
    private final double vibratoIncrement;
    private final double vibratoDepthCents;
    private final int glideSamples;
    /** How many samples its attack takes: a tone it replaces fades out in as many ({@link IsonWithTones}). */
    final int attackSamples;

    private double phase;
    private double increment;
    private double vibratoPhase;
    private long sampleCounter;

    private volatile double requestedHz;
    private double currentHz;
    private double glideFromHz;
    private double glideToHz;
    private int glideSample;

    IsonTone(double frequencyHz, String timbre, int sampleRate) {
        this.sampleRate = sampleRate;
        double vibratoHz = 0;
        double depth = 0;
        switch (timbre) {
            case "SOFT":
                harmonics = new double[][] {{1, 1}, {2, 0.22}, {3, 0.08}};
                break;
            case "CRYSTAL":
                harmonics = new double[][] {{1, 1}, {2, 0.74}, {3, 0.52}, {4, 0.37}, {5, 0.22}, {6, 0.11}};
                vibratoHz = 6.5;
                depth = 3;
                break;
            default:
                harmonics = new double[][] {{1, 1}};
        }
        double sum = 0;
        for (double[] h : harmonics) {
            sum += h[1];
        }
        harmonicGainSum = Math.max(sum, 1e-6);
        vibratoIncrement = vibratoHz <= 0 ? 0 : TWO_PI * vibratoHz / sampleRate;
        vibratoDepthCents = depth;
        glideSamples = (int) Math.round(sampleRate * 50 / 1000.0);
        attackSamples = Math.max(1, (int) Math.round(sampleRate * 12 / 1000.0));
        requestedHz = frequencyHz;
        currentHz = frequencyHz;
        glideFromHz = frequencyHz;
        glideToHz = frequencyHz;
        glideSample = glideSamples;
        increment = TWO_PI * frequencyHz / sampleRate;
    }

    void retune(double frequencyHz) {
        requestedHz = frequencyHz;
    }

    /** The pitch of the last sample; exactly the requested one once a glide ends. */
    double frequencyHz() {
        return currentHz;
    }

    /**
     * Goes on from where {@code other}'s wave is, so that two tones at one pitch add up and never cancel each other. Both
     * are read by one thread at a time ({@link IsonWithTones}).
     */
    void follow(IsonTone other) {
        phase = other.phase;
        vibratoPhase = other.vibratoPhase;
    }

    /** Writes the next {@code out.length} 16-bit samples at {@code level} (0 … 1) of the ison amplitude. */
    void render(short[] out, double level) {
        double amplitude = Short.MAX_VALUE * level;
        for (int i = 0; i < out.length; i++) {
            double value = next() * amplitude;
            out[i] = (short) Math.max(Short.MIN_VALUE, Math.min(Short.MAX_VALUE, Math.round(value)));
        }
    }

    /**
     * The next sample, at the ison amplitude ({@link #AMPLITUDE}) with its attack, for a player that mixes it with
     * others: the touch tones fade one out under the next ({@code TouchTonePlayerPlugin}).
     */
    double next() {
        double requested = requestedHz;
        if (requested != glideToHz) {
            glideFromHz = currentHz;
            glideToHz = requested;
            glideSample = 0;
        }
        if (glideSample < glideSamples) {
            glideSample++;
            currentHz = glideSample == glideSamples
                    ? glideToHz
                    : glideFromHz * Math.pow(glideToHz / glideFromHz, (double) glideSample / glideSamples);
            increment = TWO_PI * currentHz / sampleRate;
        }
        double vibrato = vibratoDepthCents <= 0 ? 1 : Math.pow(2, Math.sin(vibratoPhase) * vibratoDepthCents / 1200);
        phase += increment * vibrato;
        if (phase >= TWO_PI) {
            phase -= TWO_PI;
        }
        double mixed = 0;
        for (double[] h : harmonics) {
            mixed += Math.sin(phase * h[0]) * h[1];
        }
        double attack = sampleCounter < attackSamples ? (double) sampleCounter / attackSamples : 1;
        sampleCounter++;
        vibratoPhase += vibratoIncrement;
        if (vibratoPhase >= TWO_PI) {
            vibratoPhase -= TWO_PI;
        }
        return mixed / harmonicGainSum * AMPLITUDE * attack;
    }
}
