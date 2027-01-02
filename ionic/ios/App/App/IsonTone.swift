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
    /// How many samples its attack takes: a tone it replaces fades out in as many (`IsonWithTones`).
    let attackSamples: Int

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

    /// The pitch of the last sample; exactly the requested one once a glide ends.
    var frequencyHz: Double { currentHz }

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

    /// Goes on from where `other`'s wave is, so that two tones at one pitch add up and never cancel each other.
    /// Both are read by one thread at a time (`IsonWithTones`).
    func follow(_ other: IsonTone) {
        phase = other.phase
        vibratoPhase = other.vibratoPhase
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

/// The background ison and the tone over it, as one signal (ClickUp 1amndjnxxwj), the twin of Android's
/// `IsonWithTones`: the απήχημα over an ison that this phone plays, not the page. From two players, a syllable on
/// the ison's φθόγγος came out twice as strong, or the two waves cancelled each other, by the moment it started.
/// Here it goes on from where the ison's wave is. One tone at a time: the one before fades out under the next.
///
/// A tone ends by itself after `longestMs`: the page that should end it may be gone, and the ison plays on for an hour.
///
/// The main queue starts and releases the tones while the audio thread renders: under `lock`.
final class IsonWithTones {
    /// The fade-out of a released tone, as the touch tones'.
    static let releaseMs = 40.0
    /// The longest a tone sounds: more than the longest syllable, 1.1 s in «Αργά».
    static let longestMs = 2_000.0

    private final class Over {
        let tone: IsonTone
        /// The samples it may still be held; once it fades, `gain` ends it.
        var left: Int
        var gain = 1.0
        var step = 0.0

        init(_ tone: IsonTone, left: Int) {
            self.tone = tone
            self.left = left
        }
    }

    private(set) var ison: IsonTone
    private var timbre: String
    private let sampleRate: Double
    private var lock = os_unfair_lock()
    private var current: Over?
    /// Every released tone, and the ison of the timbre before, fades to its end: dropping one mid-fade would click.
    private var fading: [Over] = []

    init(ison: IsonTone, timbre: String, sampleRate: Double) {
        self.ison = ison
        self.timbre = timbre
        self.sampleRate = sampleRate
    }

    /// The ison goes on in a new timbre (ClickUp 1amndjny690), which a glide cannot give it: the tone before it
    /// fades out exactly as the new one comes in, on the same place of the wave, so that neither a click nor a gap is
    /// heard.
    func changeTimbre(frequencyHz: Double, timbre: String) {
        let next = IsonTone(frequencyHz: frequencyHz, timbre: timbre, sampleRate: sampleRate)
        os_unfair_lock_lock(&lock)
        defer { os_unfair_lock_unlock(&lock) }
        let before = Over(ison, left: 0)
        before.step = 1 / Double(before.tone.attackSamples)
        fading.append(before)
        next.follow(ison)
        ison = next
        self.timbre = timbre
    }

    /// Starts a tone over the ison, in the ison's own timbre.
    func start(frequencyHz: Double) {
        let next = Over(IsonTone(frequencyHz: frequencyHz, timbre: timbre, sampleRate: sampleRate),
                        left: Int(sampleRate * IsonWithTones.longestMs / 1000))
        os_unfair_lock_lock(&lock)
        defer { os_unfair_lock_unlock(&lock) }
        releaseHeld()
        if next.tone.frequencyHz == ison.frequencyHz { next.tone.follow(ison) }
        current = next
    }

    /// The tone fades out, and the ison goes on alone.
    func release() {
        os_unfair_lock_lock(&lock)
        defer { os_unfair_lock_unlock(&lock) }
        releaseHeld()
    }

    /// Under the lock.
    private func releaseHeld() {
        guard let held = current else { return }
        current = nil
        held.step = held.gain / max(1, sampleRate * IsonWithTones.releaseMs / 1000)
        fading.append(held)
    }

    /// Writes the next `count` float samples.
    func render(into out: UnsafeMutablePointer<Float>, count: Int) {
        os_unfair_lock_lock(&lock)
        defer { os_unfair_lock_unlock(&lock) }
        for i in 0..<count {
            if let held = current {
                if held.left == 0 { releaseHeld() }
                held.left -= 1
            }
            var value = ison.next() + (current?.tone.next() ?? 0)
            for voice in fading {
                voice.gain -= voice.step
                if voice.gain > 0 { value += voice.tone.next() * voice.gain }
            }
            if fading.contains(where: { $0.gain <= 0 }) { fading.removeAll { $0.gain <= 0 } }
            out[i] = Float(max(-1, min(1, value)))
        }
    }
}
