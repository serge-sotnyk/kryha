import { describe, expect, it } from 'vitest';
import { createRng } from '../core/rng.ts';
import { lengthOfPhrase, phrase, string } from './music.ts';

describe('music', () => {
  it('phrases are short, in a singing range, and rest on the first or the fifth', () => {
    const rng = createRng(5);
    for (let i = 0; i < 200; i++) {
      const notes = phrase(rng);
      expect(lengthOfPhrase(notes)).toBeLessThan(12);
      for (const n of notes) {
        expect(n.midi).toBeGreaterThanOrEqual(36);
        expect(n.midi).toBeLessThanOrEqual(76);
        expect(n.gain).toBeLessThan(0.8);
      }
      expect([2, 9]).toContain(notes[notes.length - 1]!.midi % 12); // D or A
    }
  });
  it('a string sounds at its pitch and dies away', () => {
    const rate = 24000;
    const s = string(57, rate); // A3, 220 Hz
    // The best match of the sound with itself, shifted: one period.
    let best = 0;
    let most = -Infinity;
    for (let lag = 60; lag < 200; lag++) {
      let sum = 0;
      for (let i = 4000; i < 8000; i++) sum += s[i]! * s[i + lag]!;
      if (sum > most) [best, most] = [lag, sum];
    }
    expect(rate / best).toBeGreaterThan(216);
    expect(rate / best).toBeLessThan(224);
    const loud = (a: number): number => Math.max(...s.slice(a, a + 2000).map(Math.abs));
    expect(loud(100)).toBeGreaterThan(0.9);
    expect(loud(48000)).toBeLessThan(loud(100) * 0.35);
  });
});
