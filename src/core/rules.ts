// The rules of a match: who throws, what counts, who won. A state follows
// from the state before and from where the stones came to rest.

import { HOG, R, RINGS, TEE, type Rest, type Team } from './physics.ts';
import { mix } from './rng.ts';

export type EndCount = 2 | 4;
/** Throws of each player in an end. */
export const THROWS = 4;
/** The two stones that already lie on the ice when an end begins. */
export const GUARD = { x: 0, y: 14.7 };
export const BACKER = { x: 0, y: 18.7 };

export const other = (t: Team): Team => (t === 0 ? 1 : 0);
export const distance = (s: { x: number; y: number }): number => Math.hypot(s.x, s.y - TEE);
/** Touching the outer ring is enough. */
export const inHouse = (s: { x: number; y: number }): boolean => distance(s) < RINGS[0] + R;

export interface EndResult { team: Team | null; points: number }

export interface State {
  /** opening: one stone each for the last throw in the first end; extra: the same after a draw. */
  phase: 'opening' | 'end' | 'extra' | 'over';
  /** The end being played, from 0. */
  end: number;
  /** Throws already made in this end (or opening). */
  shot: number;
  turn: Team;
  /** Who throws last in this end. */
  hammer: Team;
  stones: Rest[];
  score: [number, number];
  table: EndResult[];
  /** Opening and extra: distances so far; Infinity for a stone that is gone, null before the throw. */
  draws: [number | null, number | null];
  winner: Team | null;
}

/** What a throw has decided, besides moving stones. */
export type News =
  | { type: 'opening'; draws: [number, number]; hammer: Team }
  | { type: 'end'; end: number; result: EndResult; stones: Rest[]; counting: Rest[]; last: boolean; tied: boolean }
  | { type: 'extra'; draws: [number, number]; winner: Team | null };

/** Stones closer to each other than this, metres, are equally far: neither is nearer. */
const EQUAL = 1e-4;

/** Whose stones count now, and which of them: those that are nearer than the best one of the other side. */
export function standing(stones: readonly Rest[]): EndResult & { counting: Rest[] } {
  const near = stones.filter(inHouse).sort((a, b) => distance(a) - distance(b));
  const best = near[0];
  if (!best) return { team: null, points: 0, counting: [] };
  const foe = near.find((s) => s.team !== best.team);
  const limit = foe ? distance(foe) - EQUAL : Infinity;
  const counting = near.filter((s) => s.team === best.team && distance(s) < limit);
  return { team: counting.length > 0 ? best.team : null, points: counting.length, counting };
}

/** Takes away the stones that have not reached the line. (Those that flew off are gone already.) */
export const inPlay = (stones: readonly Rest[]): Rest[] => stones.filter((s) => s.y >= HOG);

export function openingState(seed: number): State {
  const first = (mix(seed, 1) & 1) as Team;
  return { phase: 'opening', end: 0, shot: 0, turn: first, hammer: other(first), stones: [], score: [0, 0], table: [], draws: [null, null], winner: null };
}

function startEnd(s: State, end: number, hammer: Team): State {
  const first = other(hammer);
  return {
    ...s, phase: 'end', end, shot: 0, turn: first, hammer, draws: [null, null],
    stones: [{ ...GUARD, team: first, ang: 0.5 }, { ...BACKER, team: hammer, ang: -0.4 }],
  };
}

/** The state after a throw that left `rest` on the ice. */
export function settle(s: State, rest: readonly Rest[], seed: number, ends: EndCount): { state: State; news: News | null } {
  if (s.phase === 'over') throw new Error('The match is over');
  const stones = inPlay(rest);
  if (s.phase !== 'end') {
    const mine = stones.find((r) => r.team === s.turn);
    const draws: State['draws'] = [...s.draws];
    draws[s.turn] = mine ? distance(mine) : Infinity;
    if (s.shot === 0) return { state: { ...s, draws, shot: 1, turn: other(s.turn), stones: [] }, news: null };
    const [a, b] = draws as [number, number];
    if (s.phase === 'opening') {
      const hammer: Team = a === b ? ((mix(seed, 2) & 1) as Team) : a < b ? 0 : 1;
      return { state: startEnd(s, 0, hammer), news: { type: 'opening', draws: [a, b], hammer } };
    }
    const winner: Team | null = a === b ? null : a < b ? 0 : 1;
    const news: News = { type: 'extra', draws: [a, b], winner };
    if (winner === null) return { state: { ...s, draws: [null, null], shot: 0, turn: other(s.turn), stones: [] }, news };
    return { state: { ...s, draws, phase: 'over', stones, winner }, news };
  }
  if (s.shot + 1 < THROWS * 2) return { state: { ...s, stones, shot: s.shot + 1, turn: other(s.turn) }, news: null };
  const { team, points, counting } = standing(stones);
  const score: [number, number] = [...s.score];
  if (team !== null) score[team] += points;
  const table = [...s.table, { team, points }];
  const last = s.end + 1 >= ends;
  const tied = score[0] === score[1];
  const news: News = { type: 'end', end: s.end, result: { team, points }, stones, counting, last, tied };
  const next = { ...s, score, table, stones };
  // Who took the points throws first in the next end; after an empty end nothing changes.
  const hammer = team === null ? s.hammer : other(team);
  if (!last) return { state: startEnd(next, s.end + 1, hammer), news };
  if (tied) return { state: { ...next, phase: 'extra', shot: 0, turn: other(hammer), hammer, stones: [], draws: [null, null] }, news };
  return { state: { ...next, phase: 'over', winner: score[0] > score[1] ? 0 : 1 }, news };
}

/** Throws a team still has in this end. */
export function throwsLeft(s: State, team: Team): number {
  if (s.phase === 'over') return 0;
  const total = s.phase === 'end' ? THROWS * 2 : 2;
  const made = s.shot;
  const mine = s.turn === team ? Math.ceil((total - made) / 2) : Math.floor((total - made) / 2);
  return mine;
}
