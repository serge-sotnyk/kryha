// A match in the page's address: ?seed=123&rival=4. Anyone who opens it gets
// the same pond, the same first throw and the same rival.

import { RIVALS } from '../core/rivals.ts';
import type { EndCount } from '../core/rules.ts';

export interface SharedMatch {
  seed: number;
  /** From 0; in the address the first rival is 1. */
  rival?: number;
  ends?: EndCount;
}

export function parseAddress(search: string): SharedMatch | null {
  const q = new URLSearchParams(search);
  const raw = q.get('seed');
  if (raw === null || !/^\d{1,10}$/.test(raw) || Number(raw) > 0xffffffff) return null;
  const match: SharedMatch = { seed: Number(raw) };
  const rival = Number(q.get('rival'));
  if (Number.isInteger(rival) && rival >= 1 && rival <= RIVALS.length) match.rival = rival - 1;
  const ends = Number(q.get('ends'));
  if (ends === 2 || ends === 4) match.ends = ends;
  return match;
}

/** Six digits: easy to read out loud, and a million ponds are enough. */
export const randomSeed = (): number => 1 + Math.floor(Math.random() * 999_999);

// ---- The pond of the day ----

/** The day by the clock on the wall, as 2026-12-27. */
export const dayOf = (d: Date): string => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
/** One number for everybody who plays on that day. */
export const daySeed = (day: string): number => Number(day.replace(/-/g, ''));
