import {
  BEAT_GROUPINGS,
  type BeatStrength,
  type BeatVibrator,
  DEFAULT_METRONOME_OPTIONS,
  type MetronomeOptions,
  beatEvent,
  beatNumbers,
  chironomyPhase,
  chironomyPosition,
  effectiveOptions,
  nextBeat,
  performBeat,
  showsVibrationOptions,
} from './metronome-beats';
import { beatTime, intervalSeconds, isDownbeat } from './metronome-schedule';

const options = (change: Partial<MetronomeOptions> = {}): MetronomeOptions => ({
  ...DEFAULT_METRONOME_OPTIONS,
  ...change,
});

describe('the groupings (native BeatGroupingTest)', () => {
  it('are δίσημος, τρίσημος, τετράσημος of 2, 3 and 4 χρόνοι, cycling back to 1', () => {
    expect(BEAT_GROUPINGS.map((g) => g.beats)).toEqual([2, 3, 4]);
    expect(beatNumbers(BEAT_GROUPINGS[2])).toEqual([1, 2, 3, 4]);
    expect(nextBeat(BEAT_GROUPINGS[0], 1)).toBe(2);
    expect(nextBeat(BEAT_GROUPINGS[0], 2)).toBe(1);
    expect(nextBeat(BEAT_GROUPINGS[1], 3)).toBe(1);
  });
});

describe('θέση and άρση (native MetronomeAccentPatternTest)', () => {
  const felt = (beats: number, o: MetronomeOptions): string[] =>
    Array.from({ length: beats * 2 }, (_, index) => {
      const vibration = beatEvent(0, 80, beats, index, o).vibration;
      return vibration === 'STRONG' ? 'S' : vibration === 'LIGHT' ? 'l' : '-';
    });

  it('is strong on the θέση and light on the άρσεις, in every grouping', () => {
    expect(felt(2, options())).toEqual(['S', 'l', 'S', 'l']);
    expect(felt(3, options())).toEqual(['S', 'l', 'l', 'S', 'l', 'l']);
    expect(felt(4, options())).toEqual(['S', 'l', 'l', 'l', 'S', 'l', 'l', 'l']);
  });

  it('marks only the θέσεις in «Πόδι», the click too', () => {
    const foot = options({ foot: true });
    expect(felt(2, foot)).toEqual(['S', '-', 'S', '-']);
    expect(felt(3, foot)).toEqual(['S', '-', '-', 'S', '-', '-']);
    expect(felt(4, foot)).toEqual(['S', '-', '-', '-', 'S', '-', '-', '-']);
    for (const grouping of BEAT_GROUPINGS) {
      for (let index = 0; index < grouping.beats * 3; index++) {
        const event = beatEvent(0, 80, grouping.beats, index, foot);
        expect(event.click, `${grouping.id} beat ${index}`).toBe(event.thesis);
      }
    }
  });

  it('still counts every beat in «Πόδι»', () => {
    const shown = Array.from({ length: 6 }, (_, i) => beatEvent(0, 80, 3, i, options({ foot: true })).beatInGrouping);
    expect(shown).toEqual([1, 2, 3, 1, 2, 3]);
  });

  it('accents the same beat with the click and the vibration', () => {
    for (const grouping of BEAT_GROUPINGS) {
      for (let index = 0; index < grouping.beats * 3; index++) {
        const event = beatEvent(0, 80, grouping.beats, index, options());
        expect(event.click).toBe(true);
        expect(event.thesis).toBe(isDownbeat(index, grouping.beats));
        expect(event.vibration === 'STRONG').toBe(event.thesis);
      }
    }
  });

  it('drops the click and keeps the vibration in «Σιωπηλά»', () => {
    const events = Array.from({ length: 8 }, (_, i) => beatEvent(0, 80, 4, i, options({ silent: true })));
    expect(events.some((e) => e.click)).toBe(false);
    expect(events.map((e) => e.vibration === 'STRONG')).toEqual([true, false, false, false, true, false, false, false]);
    expect(events.every((e) => e.vibration !== null)).toBe(true);
  });

  it('leaves the click as it was with the vibration off', () => {
    const events = Array.from({ length: 4 }, (_, i) => beatEvent(0, 80, 2, i, options({ vibrate: false })));
    expect(events.every((e) => e.click && e.vibration === null)).toBe(true);
    expect(events.map((e) => e.thesis)).toEqual([true, false, true, false]);
  });

  it('places every beat at its absolute time on the run clock', () => {
    expect(beatEvent(10, 120, 2, 3, options()).at).toBe(beatTime(10, 120, 3));
  });
});

describe('the vibration switches (native MetronomeVibrationOptionsTest)', () => {
  class FakeVibrator implements BeatVibrator {
    readonly pulses: BeatStrength[] = [];
    constructor(readonly available: boolean) {}
    pulse(strength: BeatStrength): void {
      this.pulses.push(strength);
    }
  }

  const play = (beats: number, count: number, o: MetronomeOptions, vibrator: BeatVibrator): boolean[] => {
    const clicks: boolean[] = [];
    for (let index = 0; index < count; index++) {
      performBeat(beatEvent(0, 80, beats, index, o), (thesis) => clicks.push(thesis), vibrator);
    }
    return clicks;
  };

  it('are hidden without a vibrator', () => {
    expect(showsVibrationOptions(new FakeVibrator(false))).toBe(false);
    expect(showsVibrationOptions(new FakeVibrator(true))).toBe(true);
  });

  it('never ask a missing vibrator to pulse, and the click carries on', () => {
    const none = new FakeVibrator(false);
    expect(play(3, 6, options(), none)).toEqual([true, false, false, true, false, false]);
    expect(none.pulses).toEqual([]);
  });

  it('cannot let a stored «Σιωπηλά» mute a phone that cannot vibrate', () => {
    const effective = effectiveOptions(options({ silent: true }), false);
    expect(effective.vibrate).toBe(false);
    expect(effective.silent).toBe(false);
    expect(play(2, 4, effective, new FakeVibrator(false)).length).toBe(4);
  });

  it('need the vibration on for «Σιωπηλά»', () => {
    expect(effectiveOptions(options({ vibrate: false, silent: true }), true).silent).toBe(false);
    expect(effectiveOptions(options({ silent: true }), true).silent).toBe(true);
  });

  it('feel exactly what each beat says', () => {
    const vibrator = new FakeVibrator(true);
    play(3, 6, options(), vibrator);
    expect(vibrator.pulses).toEqual(['STRONG', 'LIGHT', 'LIGHT', 'STRONG', 'LIGHT', 'LIGHT']);
  });

  it('default to the vibration and the sound the metronome already had', () => {
    expect(DEFAULT_METRONOME_OPTIONS).toEqual({ vibrate: true, silent: false, foot: false });
  });
});

describe('the hand (native ChironomyPhaseTest)', () => {
  const fromTheBottom = (phase: number) => Math.min(phase, 1 - phase);

  it('is at its lowest on every θέση', () => {
    let checked = 0;
    for (const grouping of BEAT_GROUPINGS) {
      for (const bpm of [40, 48, 80, 110, 160]) {
        for (let k = 0; k <= 60; k++) {
          const thesis = beatTime(0, bpm, k * grouping.beats);
          const phase = chironomyPhase(thesis, bpm, grouping.beats);
          expect(fromTheBottom(phase), `${grouping.id} at ${bpm}, θέση ${k}`).toBeLessThan(1e-9);
          const { x, y } = chironomyPosition(phase);
          expect(y).toBeCloseTo(1, 4);
          expect(x).toBeCloseTo(0, 2);
          checked++;
        }
      }
    }
    expect(checked).toBe(3 * 5 * 61);
  });

  it('is further round on the άρσεις', () => {
    for (const grouping of BEAT_GROUPINGS) {
      for (let j = 1; j < grouping.beats; j++) {
        const phase = chironomyPhase(beatTime(0, 80, j), 80, grouping.beats);
        expect(phase).toBeCloseTo(j / grouping.beats, 3);
        expect(chironomyPosition(phase).y).toBeLessThan(0.9);
      }
    }
  });

  it('goes down then up in a δίσημος', () => {
    expect(chironomyPosition(chironomyPhase(beatTime(0, 60, 1), 60, 2)).y).toBeCloseTo(-1, 9);
  });

  it('makes one circle per grouping, then the next', () => {
    const interval = intervalSeconds(80);
    expect(chironomyPhase(interval * 2, 80, 4)).toBeCloseTo(0.5, 9);
    expect(chironomyPhase(interval * 6, 80, 4)).toBeCloseTo(0.5, 9);
  });

  it('waits on the θέση at rest', () => {
    expect(chironomyPhase(0, 80, 3)).toBe(0);
    expect(chironomyPhase(-5, 80, 3)).toBe(0);
    expect(chironomyPhase(1.234, 80, 0)).toBe(0);
  });
});
