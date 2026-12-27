// A little music for the quiet between throws: short phrases on a plucked
// string, with long silences. It is made up on the spot, so it never repeats;
// while a stone slides there is none.

import { createRng } from '../core/rng.ts';

export interface Note {
  /** Seconds from the start of the phrase. */
  at: number;
  midi: number;
  /** 0..1 */
  gain: number;
}

/** D, in the Dorian mode, now and then with the raised fourth of the old songs. */
const TONIC = 50;
const MODE = [0, 2, 3, 5, 7, 9, 10];
export const pitch = (degree: number): number => {
  const octave = Math.floor(degree / MODE.length);
  return TONIC + octave * 12 + MODE[degree - octave * MODE.length]!;
};

const BEAT = 0.62;
/** Lengths of notes in beats. */
const RHYTHMS: readonly (readonly number[])[] = [
  [1, 1, 2, 1, 3], [1.5, 0.5, 1, 1, 3], [2, 1, 1, 2, 3], [1, 0.5, 0.5, 2, 1, 1, 3], [3, 1, 2, 3], [1, 1, 1, 1, 2, 3],
];
/** Degrees where a phrase may come to rest: the first and the fifth. */
const REST = [7, 4, 11, 7];

/** One phrase of a slow song: it moves by steps, comes to rest, and its end is often sung in two voices, a third apart. */
export function phrase(rng: () => number): Note[] {
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rng() * list.length)]!;
  const rhythm = pick(RHYTHMS);
  const end = pick(REST);
  let at = pick([7, 9, 11, 8]);
  let time = 0;
  const notes: Note[] = [{ at: 0, midi: pitch(end - 7), gain: 0.5 }];
  const two = rng() < 0.55;
  rhythm.forEach((beats, i) => {
    const left = rhythm.length - 1 - i;
    if (left === 0) at = end;
    else if (left === 1) at = end + pick([1, -1, 1, 2]);
    else if (i > 0) at += pick([-1, -1, 1, 1, -2, 2]);
    at = Math.max(4, Math.min(13, at));
    const sharp = at % 7 === 3 && left > 1 && rng() < 0.3 ? 1 : 0;
    const gain = (i === 0 || beats > 1.5 ? 0.62 : 0.48) + rng() * 0.1;
    notes.push({ at: time + rng() * 0.02, midi: pitch(at) + sharp, gain });
    if (two && i >= rhythm.length / 2) notes.push({ at: time + 0.035, midi: pitch(at - 2), gain: gain * 0.62 });
    time += beats * BEAT;
  });
  notes.push({ at: time - 2 * BEAT, midi: pitch(rng() < 0.5 ? 0 : -3), gain: 0.36 });
  return notes;
}

export const lengthOfPhrase = (notes: readonly Note[]): number => Math.max(...notes.map((n) => n.at)) + 2.4;

/** A plucked string (Karplus and Strong), softened: near to a bandura heard from the other shore. */
export function string(midi: number, rate: number, seconds = 2.6): Float32Array<ArrayBuffer> {
  const f = 440 * 2 ** ((midi - 69) / 12);
  const n = Math.floor(rate * seconds);
  const out = new Float32Array(n);
  const period = rate / f - 0.5;
  const size = Math.floor(period);
  const part = period - size;
  const line = new Float32Array(size + 1);
  const rng = createRng(midi);
  // Two passes over the noise take the metal out of the pluck.
  for (let i = 0; i <= size; i++) line[i] = rng() * 2 - 1;
  for (let k = 0; k < 2; k++) for (let i = 1; i <= size; i++) line[i] = (line[i]! + line[i - 1]!) / 2;
  const damp = 0.5 ** (1 / (f * 0.9)); // half of the sound is gone after 0.9 s
  let at = 0;
  let last = 0;
  for (let i = 0; i < n; i++) {
    const a = line[at]!;
    const b = line[(at + 1) % (size + 1)]!;
    const v = a + (b - a) * (1 - part);
    line[at] = ((v + last) / 2) * damp;
    last = v;
    out[i] = v;
    at = (at + 1) % (size + 1);
  }
  let top = 0;
  for (const v of out) top = Math.max(top, Math.abs(v));
  const fade = Math.floor(rate * 0.3);
  for (let i = 0; i < n; i++) out[i] = (out[i]! / (top || 1)) * Math.min(1, (n - i) / fade, i / 40);
  return out;
}

/** Strings are computed at these notes; the ones between are shifted by three semitones at most. */
const SAMPLED = [43, 49, 55, 61, 67, 73];

export class Music {
  private readonly out: GainNode;
  private readonly rng = createRng(Date.now() % 1e9);
  private readonly buffers = new Map<number, AudioBuffer>();
  private now: { gain: GainNode; until: number } | null = null;
  /** When the next phrase may begin; null while something slides. */
  private next: number | null = null;

  constructor(private readonly ctx: AudioContext, volume: number) {
    this.out = ctx.createGain();
    this.out.gain.value = volume;
    // The far shore answers: a soft echo.
    const echo = ctx.createDelay(1);
    echo.delayTime.value = 0.41;
    const back = ctx.createGain();
    back.gain.value = 0.26;
    const soft = ctx.createBiquadFilter();
    soft.type = 'lowpass';
    soft.frequency.value = 1500;
    this.out.connect(ctx.destination);
    this.out.connect(echo);
    echo.connect(soft).connect(back).connect(ctx.destination);
    back.connect(echo);
    // One string at a time, between frames: a slow TV must not stumble.
    const jobs = [...SAMPLED];
    const work = (): void => {
      const m = jobs.shift();
      if (m === undefined) return;
      this.buffer(m);
      setTimeout(work, 60);
    };
    setTimeout(work, 400);
  }

  set volume(v: number) {
    this.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  private buffer(midi: number): AudioBuffer {
    let b = this.buffers.get(midi);
    if (!b) {
      const data = string(midi, this.ctx.sampleRate);
      b = this.ctx.createBuffer(1, data.length, this.ctx.sampleRate);
      b.copyToChannel(data, 0);
      this.buffers.set(midi, b);
    }
    return b;
  }

  /** Every frame: whether nothing slides now. */
  frame(still: boolean): void {
    const t = this.ctx.currentTime;
    if (!still) {
      this.next = null;
      if (this.now) {
        this.now.gain.gain.setTargetAtTime(0, t, 0.12);
        this.now = null;
      }
      return;
    }
    this.next ??= t + 1 + this.rng() * 2.5;
    if (t < this.next) return;
    const notes = phrase(this.rng);
    const gain = this.ctx.createGain();
    gain.connect(this.out);
    for (const n of notes) {
      const s = this.ctx.createBufferSource();
      const v = this.ctx.createGain();
      const base = SAMPLED.reduce((a, b) => (Math.abs(b - n.midi) < Math.abs(a - n.midi) ? b : a));
      s.buffer = this.buffer(base);
      s.playbackRate.value = 2 ** ((n.midi - base) / 12);
      v.gain.value = n.gain;
      s.connect(v).connect(gain);
      s.start(t + 0.05 + n.at);
    }
    const until = t + lengthOfPhrase(notes);
    this.now = { gain, until };
    this.next = until + 2.5 + this.rng() * 5;
  }
}
