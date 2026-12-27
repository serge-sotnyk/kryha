import { describe, expect, it, vi } from 'vitest';
import { createRng } from '../core/rng.ts';
import { Music } from './music.ts';
import { CHOSEN, chordOf, midiOf, read, SONGS, TUNE_IDS, TUNES, type TuneId } from './tunes.ts';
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

describe('the music of a game', () => {
  /** As much of the Web Audio as the music needs: it notes when sounds begin, and when a phrase is faded out. */
  function bench(): { music: Music; starts: number[]; run: (seconds: number, still: boolean, each?: () => void) => void; now: () => number } {
    const starts: number[] = [];
    const param = { value: 0, setTargetAtTime() {}, setValueAtTime() {} };
    const node = (): object => ({ connect: (to: unknown) => to, gain: { ...param }, delayTime: { ...param }, frequency: { ...param }, playbackRate: { ...param }, start: (t: number) => void starts.push(t), stop() {} });
    const ctx = { currentTime: 0, sampleRate: 8000, destination: {}, createGain: node, createDelay: node, createBiquadFilter: node, createBufferSource: node, createBuffer: () => ({ copyToChannel() {} }) };
    vi.spyOn(performance, 'now').mockImplementation(() => ctx.currentTime * 1000);
    const music = new Music(ctx as unknown as AudioContext, 1, CHOSEN);
    const run = (seconds: number, still: boolean, each?: () => void): void => {
      for (const end = ctx.currentTime + seconds; ctx.currentTime < end; ctx.currentTime += 1 / 30) {
        music.frame(still);
        each?.();
      }
    };
    return { music, starts, run, now: () => ctx.currentTime };
  }

  it('plays all the melodies by turns, with a pause between them', () => {
    const { music, starts, run } = bench();
    const heard: TuneId[] = [];
    run(480, true, () => {
      if (music.playing !== heard[heard.length - 1]) heard.push(music.playing);
    });
    expect(new Set(heard.slice(0, CHOSEN.length))).toEqual(new Set(CHOSEN));
    starts.sort((a, b) => a - b);
    const pauses = starts.slice(1).map((t, i) => t - starts[i]!).filter((d) => d > 5);
    expect(pauses.length).toBeGreaterThanOrEqual(CHOSEN.length - 1);
  });
  it('is silent while a stone slides, and comes to every melody in a game with throws too', () => {
    const { music, starts, run, now } = bench();
    const heard = new Set<TuneId>();
    for (let i = 0; i < 90; i++) {
      run(12, true, () => heard.add(music.playing));
      const [count, t] = [starts.length, now()];
      run(8, false);
      expect(starts.length).toBe(count);
      run(0.7, true);
      expect(starts.slice(count).every((s) => s > t + 8)).toBe(true);
    }
    expect(heard).toEqual(new Set(CHOSEN));
  });
});
