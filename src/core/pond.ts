// A pond made from a number: the ice with one or two peculiarities, the hour
// and the weather. Every pond is checked with trial throws: the house can
// always be reached.

import { FLAT, Slide, TEE, type Block, type Ice, type Rot, type Snow, type Strip } from './physics.ts';
import { createRng, mix } from './rng.ts';

export type Time = 'morning' | 'day' | 'evening' | 'dusk';
export type Weather = 'clear' | 'snow' | 'mist';
export interface Look {
  time: Time;
  weather: Weather;
  /** Where the sun stands, from the left edge (0) to the right one (1). */
  sun: number;
  /** For everything drawn at random: shores, trees, cracks. */
  seed: number;
}

export type Feature = 'snow' | 'black' | 'slope' | 'islet' | 'log';
export const FEATURES: readonly Feature[] = ['snow', 'black', 'slope', 'islet', 'log'];

export interface Pond {
  seed: number;
  ice: Ice;
  features: Feature[];
  look: Look;
}

const TIMES: readonly Time[] = ['morning', 'day', 'evening', 'dusk'];

function lookOf(seed: number): Look {
  const rng = createRng(mix(seed, 77));
  const w = rng();
  return {
    time: TIMES[Math.floor(rng() * 4)]!,
    weather: w < 0.62 ? 'clear' : w < 0.84 ? 'snow' : 'mist',
    sun: 0.2 + rng() * 0.6,
    seed: mix(seed, 78),
  };
}

/** The even ice of the first match and of the exercises. */
export const evenPond = (seed = 1, look: Partial<Look> = {}): Pond => ({
  seed, ice: FLAT, features: [], look: { ...lookOf(seed), time: 'morning', weather: 'clear', sun: 0.33, ...look },
});

function draft(rng: () => number): { ice: Ice; features: Feature[] } {
  const count = rng() < 0.45 ? 1 : 2;
  const features: Feature[] = [];
  while (features.length < count) {
    const f = FEATURES[Math.floor(rng() * FEATURES.length)]!;
    // One thing to go round is enough.
    if (features.includes(f) || (f === 'islet' && features.includes('log')) || (f === 'log' && features.includes('islet'))) continue;
    features.push(f);
  }
  const between = (a: number, b: number): number => a + rng() * (b - a);
  const side = (): number => (rng() < 0.5 ? -1 : 1);
  const snow: Snow[] = [];
  const black: Strip[] = [];
  const blocks: Block[] = [];
  let slope = 0;
  for (const f of features) {
    if (f === 'snow') {
      snow.push({ x: side() * between(0.1, 1.1), y: between(7, 12), a: between(0.7, 1.15), b: between(0.9, 1.7) });
      if (rng() < 0.3) snow.push({ x: side() * between(0.6, 1.6), y: between(4, 7), a: between(0.4, 0.7), b: between(0.5, 0.9) });
    } else if (f === 'black') black.push({ y: between(6, 11), k: side() * between(0.1, 0.55), w: between(0.6, 1.1) });
    else if (f === 'slope') slope = side() * between(0.003, 0.0064);
    else if (f === 'islet') {
      const x = side() * between(0.35, 1.35);
      const y = between(6, 11.5);
      blocks.push({ x, y, x2: x, y2: y, r: between(0.2, 0.34) });
    } else {
      const s = side();
      const x = s * between(0.7, 1.5);
      const y = between(6, 11.5);
      const a = between(-0.5, 0.5);
      const len = between(0.45, 0.75);
      blocks.push({ x: x - Math.cos(a) * len, y: y - Math.sin(a) * len, x2: x + Math.cos(a) * len, y2: y + Math.sin(a) * len, r: 0.12 });
    }
  }
  return { ice: { snow, black, slope, blocks }, features };
}

/** Where a throw without a brush stops, on empty ice, with rough steps. */
function trial(ice: Ice, aim: number, d: number, rot: Rot): { x: number; y: number; out: boolean } {
  const slide = new Slide([], { aim, d, rot, seed: 1 }, 0, ice, true);
  while (slide.moving && slide.ticks < 3000) slide.tick(0, 0);
  return slide.me;
}

/** The house can be reached: from both sides of the sheet, near the centre and with a margin for a mistake. */
export function reachable(ice: Ice): boolean {
  let good = 0;
  const ways = new Set<string>();
  for (const rot of [-1, 1] as const) {
    for (let aim = -2.1; aim <= 2.11; aim += 0.3) {
      for (const d of [17, 18, 19, 20.5]) {
        const s = trial(ice, aim, d, rot);
        if (s.out || Math.hypot(s.x, s.y - TEE) > 1.2) continue;
        good++;
        if (Math.hypot(s.x, s.y - TEE) < 0.75) ways.add(`${rot}`);
      }
    }
  }
  return good >= 9 && ways.size === 2;
}

export function pondOf(seed: number): Pond {
  for (let attempt = 0; attempt < 40; attempt++) {
    const { ice, features } = draft(createRng(mix(seed, 11, attempt)));
    if (reachable(ice)) return { seed, ice, features, look: lookOf(seed) };
  }
  return { ...evenPond(seed), look: lookOf(seed) };
}
