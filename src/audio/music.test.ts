import { describe, expect, it } from 'vitest';
import { createRng } from '../core/rng.ts';
import { chordOf, midiOf, read, SONGS, TUNE_IDS, TUNES } from './tunes.ts';
import { hertz, VOICES, type Voice } from './voices.ts';

describe('the melodies', () => {
  it.each(TUNE_IDS)('%s: phrases are short, in range, and end with their notes', (id) => {
    const rng = createRng(5);
    const tune = TUNES[id];
    for (let i = 0; i < 200; i++) {
      const { notes, length } = tune.phrase(i % tune.phrases, rng);
      expect(length).toBeGreaterThan(2);
      expect(length).toBeLessThan(12);
      for (const n of notes) {
        expect(n.at).toBeGreaterThanOrEqual(0);
        expect(n.at).toBeLessThan(length);
        expect(n.gain).toBeLessThan(0.8);
        // Not farther than five semitones from a sound that is computed.
        expect(Math.min(...VOICES[n.voice].at.map((m) => Math.abs(m - n.midi)))).toBeLessThanOrEqual(5);
      }
    }
  });
  it('the slow song rests on the first or the fifth', () => {
    const rng = createRng(5);
    for (let i = 0; i < 100; i++) expect([2, 9]).toContain(TUNES.evening.phrase(0, rng).notes.at(-1)!.midi % 12); // D or A
  });
  it.each(Object.entries(SONGS))('%s is written without mistakes: whole bars, strong notes in the chord, home at the end', (_, song) => {
    for (const { tune, chords } of song.lines) {
      const notes = read(tune);
      const under = read(chords).map((c) => ({ ...chordOf(c.name), units: c.units }));
      const sum = (l: readonly { units: number }[]): number => l.reduce((a, b) => a + b.units, 0);
      expect(sum(notes)).toBe(song.bar * 4);
      expect(sum(under)).toBe(song.bar * 4);
      // Every bar line falls between two notes.
      for (const part of tune.split('|')) expect(sum(read(part))).toBe(song.bar);
      let at = 0;
      let outside = 0;
      for (const n of notes) {
        let from = 0;
        const chord = under.find((c) => (from += c.units) > at)!;
        if (at % song.bar === 0 && n.name !== 'r' && !chord.tones.includes(midiOf(n.name) % 12)) outside++;
        at += n.units;
      }
      expect(outside).toBeLessThanOrEqual(1); // one sigh in a line is allowed
    }
    const last = song.lines[song.form.at(-1)!]!;
    const home = chordOf(read(last.chords).at(-1)!.name);
    expect(home.root).toBe(chordOf(read(song.lines[0]!.chords)[0]!.name).root);
    expect(midiOf(read(last.tune).at(-1)!.name) % 12).toBe(home.root);
  });
});

describe('the instruments', () => {
  const rate = 48000;
  it.each(Object.keys(VOICES) as Voice[])('%s sounds at its pitch and is not too loud', (voice) => {
    for (const midi of [VOICES[voice].at[0]!, VOICES[voice].at.at(-1)!]) {
      const s = VOICES[voice].make(midi, rate);
      expect(s.reduce((top, v) => Math.max(top, Math.abs(v)), 0)).toBeLessThanOrEqual(1);
      // The strength of tones around the right one, half a semitone apart: the right one wins.
      const power = (f: number): number => {
        let [a, b] = [0, 0];
        for (let i = 6000; i < 30000; i++) {
          a += s[i]! * Math.cos((2 * Math.PI * f * i) / rate);
          b += s[i]! * Math.sin((2 * Math.PI * f * i) / rate);
        }
        return a * a + b * b;
      };
      const all = [-2, -1, -0.5, 0, 0.5, 1, 2].map((d) => power(hertz(midi + d)));
      expect(all.indexOf(Math.max(...all)), `${voice} ${midi}`).toBe(3);
    }
  });
  it('a string dies away', () => {
    const s = VOICES.string.make(57, rate);
    const loud = (a: number): number => Math.max(...s.slice(a, a + 2000).map(Math.abs));
    expect(loud(100)).toBeGreaterThan(0.9);
    expect(loud(96000)).toBeLessThan(loud(100) * 0.35);
  });
});
