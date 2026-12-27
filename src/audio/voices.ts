// The instruments: every one is a function that computes one sound.

import { createRng } from '../core/rng.ts';

type Sound = Float32Array<ArrayBuffer>;
export const hertz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

/** To the same height, without a click at either end. */
function even(out: Sound, rate: number, fade = 0.3): Sound {
  let top = 0;
  for (const v of out) top = Math.max(top, Math.abs(v));
  const n = out.length;
  const tail = Math.floor(rate * fade);
  for (let i = 0; i < n; i++) out[i] = (out[i]! / (top || 1)) * Math.min(1, (n - i) / tail, i / 40);
  return out;
}

/** Karplus and Strong: noise that runs in a circle and gets softer. `passes` take the metal out of the pluck, `soft` (up to 0.5) dulls it on its way. */
function pluck(f: number, rate: number, seconds: number, passes: number, half: number, seed: number, soft = 0.5): Sound {
  const n = Math.floor(rate * seconds);
  const out = new Float32Array(n);
  const period = rate / f - soft;
  const size = Math.floor(period);
  const part = period - size;
  const line = new Float32Array(size + 1);
  const rng = createRng(seed);
  for (let i = 0; i <= size; i++) line[i] = rng() * 2 - 1;
  for (let k = 0; k < passes; k++) for (let i = 1; i <= size; i++) line[i] = (line[i]! + line[i - 1]!) / 2;
  // Without a mean: it would be heard as a thump.
  const mean = line.reduce((a, b) => a + b, 0) / line.length;
  for (let i = 0; i <= size; i++) line[i] = line[i]! - mean;
  const damp = 0.5 ** (1 / (f * half));
  let at = 0;
  let last = 0;
  for (let i = 0; i < n; i++) {
    const a = line[at]!;
    const b = line[(at + 1) % (size + 1)]!;
    const v = a + (b - a) * (1 - part);
    line[at] = (v * (1 - soft) + last * soft) * damp;
    last = v;
    out[i] = v;
    at = (at + 1) % (size + 1);
  }
  return out;
}

/** A plucked string, softened: near to a bandura heard from the other shore. Half of it is gone after 0.9 s. */
export const string = (midi: number, rate: number, seconds = 2.6): Sound => even(pluck(hertz(midi), rate, seconds, 2, 0.9, midi), rate);

/** Tsymbaly: a little hammer on two strings that are not quite in tune, bright and short. */
export function hammer(midi: number, rate: number, seconds = 1.8): Sound {
  const f = hertz(midi);
  // High strings would be gone at once if they were dulled as much as the low ones.
  const soft = Math.max(0.1, Math.min(0.5, 180 / f));
  const [a, b] = [pluck(f * 1.0009, rate, seconds, 1, 0.42, midi, soft), pluck(f * 0.9991, rate, seconds, 1, 0.42, midi + 500, soft)];
  // The hammer touches the strings one after the other.
  const late = Math.floor(rate * 0.006);
  for (let i = a.length - 1; i >= 0; i--) a[i] = a[i]! + (i >= late ? b[i - late]! : 0);
  return even(a, rate);
}

/** Sopilka: a wooden pipe, nearly a pure tone, with breath in it; the voice begins to tremble when it is held. */
export function pipe(midi: number, rate: number, seconds = 2.4): Sound {
  const f = hertz(midi);
  const n = Math.floor(rate * seconds);
  const out = new Float32Array(n);
  const rng = createRng(midi + 77);
  let phase = 0;
  let [low, band] = [0, 0];
  const w = 2 * Math.sin((Math.PI * Math.min(f * 2, rate / 7)) / rate);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const held = Math.min(1, Math.max(0, (t - 0.22) / 0.35));
    const tremble = Math.sin(2 * Math.PI * 5.1 * t);
    // It comes to its pitch from a little below.
    phase += (2 * Math.PI * f * (1 + 0.0035 * held * tremble - 0.012 * Math.exp(-t / 0.025))) / rate;
    const rise = 1 - Math.exp(-t / 0.028);
    low += w * band;
    band += w * (rng() * 2 - 1 - low - 0.5 * band);
    const breath = band * (0.02 + 0.09 * Math.exp(-t / 0.05));
    out[i] = rise * (1 + 0.07 * held * tremble) * (Math.sin(phase) + 0.2 * Math.sin(2 * phase) + 0.1 * Math.sin(3 * phase) + 0.02 * Math.sin(4 * phase)) + breath;
  }
  return even(out, rate, 0.1);
}

/** An icicle struck with a fingernail: a small bar of glass. */
export function bell(midi: number, rate: number, seconds = 2.6): Sound {
  const f = hertz(midi);
  const n = Math.floor(rate * seconds);
  const out = new Float32Array(n);
  for (const [k, gain, half] of [[1, 1, 0.5], [2.756, 0.22, 0.16], [5.404, 0.08, 0.05], [2.003, 0.1, 0.3]] as const) {
    if (f * k > rate * 0.45) continue;
    const step = (2 * Math.PI * f * k) / rate;
    const fall = 0.5 ** (1 / (rate * half));
    let v = gain;
    for (let i = 0; i < n; i++, v *= fall) out[i] = out[i]! + v * Math.sin(step * i);
  }
  return even(out, rate);
}

export type Voice = 'string' | 'hammer' | 'pipe' | 'bell';
export const VOICES: Record<Voice, { make: (midi: number, rate: number) => Sound; /** The notes that are computed; the others are these, faster or slower. */ at: readonly number[] }> = {
  string: { make: string, at: [43, 49, 55, 61, 67, 73] },
  hammer: { make: hammer, at: [62, 67, 72, 77, 82, 87] },
  pipe: { make: pipe, at: [66, 70, 74, 78, 82] },
  bell: { make: bell, at: [67, 72, 77, 82, 87] },
};
