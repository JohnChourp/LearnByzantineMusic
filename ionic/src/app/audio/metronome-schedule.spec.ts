import {
  beatInGrouping,
  beatsDue,
  beatTime,
  clampBpm,
  intervalSeconds,
  isDownbeat,
  MAX_BPM,
  MIN_BPM,
} from './metronome-schedule';

describe('metronome schedule', () => {
  it('clamps the tempo to the page range', () => {
    expect(MIN_BPM).toBe(40);
    expect(MAX_BPM).toBe(160);
    expect(clampBpm(1)).toBe(MIN_BPM);
    expect(clampBpm(10_000)).toBe(MAX_BPM);
    expect(intervalSeconds(60)).toBe(1);
  });

  it('does not drift over a minute at 110 bpm, where adding rounded intervals did', () => {
    expect(Math.abs(beatTime(0, 110, 110) - 60)).toBeLessThan(1e-9);
    let accumulated = 0;
    for (let i = 0; i < 110; i++) {
      accumulated += Math.floor(intervalSeconds(110) * 1000) / 1000;
    }
    // The old `delay(545)` loop: about 50 ms short every minute.
    expect(60 - accumulated).toBeGreaterThan(0.04);
  });

  it('queues exactly the beats inside the look-ahead window', () => {
    expect(beatsDue(0, 120, 0, 0, 0.1)).toEqual([0]);
    expect(beatsDue(0, 120, 1, 0.45, 0.1)).toEqual([1]);
    expect(beatsDue(0, 120, 2, 0.45, 0.1)).toEqual([]);
    expect(beatsDue(0, 120, 0, 1.2, 0.1)).toEqual([0, 1, 2]);
  });

  it('counts beats inside a grouping and accents once per cycle', () => {
    for (const beats of [2, 3, 4]) {
      let accents = 0;
      for (let index = 0; index < beats * 4; index++) {
        expect(beatInGrouping(index, beats)).toBe((index % beats) + 1);
        if (isDownbeat(index, beats)) {
          accents++;
        }
      }
      expect(accents).toBe(4);
    }
  });
});
