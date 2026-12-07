import Foundation

/// The ison's samples for the native iOS player (gate subtask 02, ClickUp 1amndjntq96): the same
/// timbres, 12 ms attack and 50 ms glide as the Android app's `ToneVoice` and the web's
/// `src/app/audio/tone-voice.ts`, so the drone sounds the same whichever side plays it.
final class IsonTone {
    static let amplitude = 0.18

    private let sampleRate: Double
    private let harmonics: [(multiplier: Double, gain: Double)]
    private let harmonicGainSum: Double
    private let vibratoIncrement: Double
    private let vibratoDepthCents: Double
    private let glideSamples: Int
    private let attackSamples: Int

    private var phase = 0.0
    private var increment: Double
    private var vibratoPhase = 0.0
    private var sampleCounter = 0

    /// Written from the main thread, read on the audio thread: under [requestLock], so the two never race.
    var requestedHz: Double {
        get {
            os_unfair_lock_lock(&requestLock)
            defer { os_unfair_lock_unlock(&requestLock) }
            return requested
        }
        set {
            os_unfair_lock_lock(&requestLock)
            requested = newValue
            os_unfair_lock_unlock(&requestLock)
        }
    }
    private var requested: Double
    private var requestLock = os_unfair_lock()
    private var currentHz: Double
    private var glideFromHz: Double
    private var glideToHz: Double
    private var glideSample: Int

    init(frequencyHz: Double, timbre: String, sampleRate: Double) {
        self.sampleRate = sampleRate
        var vibratoHz = 0.0
        var depth = 0.0
        switch timbre {
        case "SOFT":
            harmonics = [(1, 1), (2, 0.22), (3, 0.08)]
        case "CRYSTAL":
            harmonics = [(1, 1), (2, 0.74), (3, 0.52), (4, 0.37), (5, 0.22), (6, 0.11)]
            vibratoHz = 6.5
            depth = 3
        default:
            harmonics = [(1, 1)]
        }
        harmonicGainSum = max(harmonics.reduce(0) { $0 + $1.gain }, 1e-6)
        vibratoIncrement = vibratoHz <= 0 ? 0 : 2 * Double.pi * vibratoHz / sampleRate
        vibratoDepthCents = depth
        glideSamples = Int((sampleRate * 50 / 1000).rounded())
        attackSamples = max(1, Int((sampleRate * 12 / 1000).rounded()))
        requested = frequencyHz
        currentHz = frequencyHz
        glideFromHz = frequencyHz
        glideToHz = frequencyHz
        glideSample = glideSamples
        increment = 2 * Double.pi * frequencyHz / sampleRate
    }

    /// Writes `count` float samples at `level` (0 … 1) of the ison amplitude.
    func render(into out: UnsafeMutablePointer<Float>, count: Int, level: Double) {
        for i in 0..<count {
            out[i] = Float(max(-1, min(1, next() * level)))
        }
    }

    /// The next sample, at the ison amplitude with its attack, for a player that mixes it with others:
    /// the touch tones fade one out under the next (`TouchTonePlayerPlugin`).
    func next() -> Double {
        let wanted = requestedHz
        if wanted != glideToHz {
            glideFromHz = currentHz
            glideToHz = wanted
            glideSample = 0
        }
        let twoPi = 2 * Double.pi
        if glideSample < glideSamples {
            glideSample += 1
            currentHz = glideSample == glideSamples
                ? glideToHz
                : glideFromHz * pow(glideToHz / glideFromHz, Double(glideSample) / Double(glideSamples))
            increment = twoPi * currentHz / sampleRate
        }
        let vibrato = vibratoDepthCents <= 0 ? 1 : pow(2, sin(vibratoPhase) * vibratoDepthCents / 1200)
        phase += increment * vibrato
        if phase >= twoPi { phase -= twoPi }
        var mixed = 0.0
        for harmonic in harmonics {
            mixed += sin(phase * harmonic.multiplier) * harmonic.gain
        }
        let attack = sampleCounter < attackSamples ? Double(sampleCounter) / Double(attackSamples) : 1
        sampleCounter += 1
        vibratoPhase += vibratoIncrement
        if vibratoPhase >= twoPi { vibratoPhase -= twoPi }
        return mixed / harmonicGainSum * IsonTone.amplitude * attack
    }
}
