// A match as data: the seed, the settings and every throw. Both what the
// players did and where the stones came to rest are kept: browsers may differ
// in the last digits, and then the recorded places are right.

import { MAX_AIM, MAX_D, MIN_D, type Rest, type Shot, type Sweeping, type Team } from './physics.ts';
import { evenPond, pondOf, type Pond } from './pond.ts';
import { RIVALS } from './rivals.ts';
import { mix } from './rng.ts';
import { openingState, settle, type EndCount, type News, type State } from './rules.ts';

export type Side = { kind: 'human' } | { kind: 'bot'; level: number };

export interface ThrowRecord {
  aim: number;
  d: number;
  rot: -1 | 0 | 1;
  brush: Sweeping;
  /** x, y, team, turn of the handle: four numbers a stone. */
  after: number[];
}

export interface MatchRecord {
  version: 1;
  seed: number;
  ends: EndCount;
  sides: [Side, Side];
  /** The very first match is on even ice. */
  even?: boolean;
  /** The pond of a day: its date. */
  day?: string;
  throws: ThrowRecord[];
}

export const pondFor = (r: Pick<MatchRecord, 'seed' | 'even'>): Pond => (r.even ? evenPond(r.seed) : pondOf(r.seed));

/** The whims of the next stone. */
export const shotSeed = (r: MatchRecord, index = r.throws.length): number => mix(r.seed, 101, index) >>> 1;
export const shotOf = (r: MatchRecord, index: number): Shot => {
  const t = r.throws[index]!;
  return { aim: t.aim, d: t.d, rot: t.rot, seed: shotSeed(r, index) };
};

export const flat = (stones: readonly Rest[]): number[] => stones.flatMap((s) => [s.x, s.y, s.team, s.ang]);
export function unflat(n: readonly number[]): Rest[] {
  const all: Rest[] = [];
  for (let i = 0; i + 3 < n.length; i += 4) all.push({ x: n[i]!, y: n[i + 1]!, team: n[i + 2] as Team, ang: n[i + 3]! });
  return all;
}

/** All the states of a match: [0] before the first throw, [i] after i throws, and what each throw decided. */
export function history(r: MatchRecord): { states: State[]; news: (News | null)[] } {
  const states = [openingState(r.seed)];
  const news: (News | null)[] = [];
  for (const t of r.throws) {
    const next = settle(states[states.length - 1]!, unflat(t.after), r.seed, r.ends);
    states.push(next.state);
    news.push(next.news);
  }
  return { states, news };
}

export const stateOf = (r: MatchRecord): State => history(r).states[r.throws.length]!;

/** Whether `later` is the same match as `earlier`, at the same point or further on. */
export function continues(later: MatchRecord, earlier: MatchRecord): boolean {
  const plan = (r: MatchRecord): string => JSON.stringify([r.seed, r.ends, r.sides, r.even, r.day]);
  return plan(later) === plan(earlier) && later.throws.length >= earlier.throws.length
    && earlier.throws.every((t, i) => JSON.stringify(t.after) === JSON.stringify(later.throws[i]!.after));
}

const isNumber = (v: unknown, a: number, b: number): v is number => typeof v === 'number' && v >= a && v <= b;
const isSide = (v: unknown): v is Side => {
  const s = v as { kind?: unknown; level?: unknown } | null;
  return s?.kind === 'human' || (s?.kind === 'bot' && Number.isInteger(s.level) && isNumber(s.level, 0, RIVALS.length - 1));
};
const isThrow = (v: unknown): v is ThrowRecord => {
  const t = v as Partial<ThrowRecord> | null;
  return !!t && isNumber(t.aim, -MAX_AIM - 2, MAX_AIM + 2) && isNumber(t.d, MIN_D - 6, MAX_D + 10) && (t.rot === -1 || t.rot === 0 || t.rot === 1)
    && Array.isArray(t.brush) && t.brush.length % 3 === 0 && t.brush.every((n) => typeof n === 'number')
    && Array.isArray(t.after) && t.after.length % 4 === 0 && t.after.every((n) => typeof n === 'number');
};

/** Reads a stored record; null if it is damaged or comes from another version. */
export function parseRecord(data: unknown): MatchRecord | null {
  const r = data as Partial<MatchRecord> | null;
  if (typeof r !== 'object' || r === null || r.version !== 1) return null;
  if (!Number.isInteger(r.seed) || (r.ends !== 2 && r.ends !== 4)) return null;
  if (!Array.isArray(r.sides) || r.sides.length !== 2 || !r.sides.every(isSide)) return null;
  if (!Array.isArray(r.throws) || !r.throws.every(isThrow)) return null;
  try {
    history(r as MatchRecord);
  } catch {
    return null;
  }
  return r as MatchRecord;
}
