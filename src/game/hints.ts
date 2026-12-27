// Advice for somebody who does not know curling yet: what matters now and
// where to look. It says what to try, never where the stone will go.

import { HOG, R, TEE, type Rest, type Team } from '../core/physics.ts';
import type { Pond } from '../core/pond.ts';
import { distance, inHouse, inPlay, other, standing, throwsLeft, type State } from '../core/rules.ts';

export type HintId =
  | 'opening' | 'openingBeat' | 'extra'
  | 'lay' | 'snow' | 'black' | 'slope' | 'islet' | 'log'
  | 'cover' | 'more' | 'open' | 'hidden' | 'empty' | 'behind'
  | 'lastTake' | 'lastBeat';

export interface Hint {
  id: HintId;
  /** The place it speaks of. */
  spot: { x: number; y: number } | null;
}

/** A stone stands in the straight way to a place. */
export const covered = (x: number, y: number, stones: readonly Rest[]): Rest | undefined =>
  stones.filter((g) => g.y < y - 0.5 && Math.abs(g.x - (x * g.y) / y) < 1.8 * R).sort((a, b) => b.y - a.y)[0];

/** `known`: how many throws the person has already made in this match. */
export function advise(s: State, me: Team, pond: Pond, known: number): Hint | null {
  const centre = { x: 0, y: TEE };
  if (s.phase === 'over') return null;
  if (s.phase !== 'end') {
    const rival = s.draws[other(me)];
    if (s.phase === 'extra') return { id: 'extra', spot: centre };
    return { id: rival === null || rival === Infinity ? 'opening' : 'openingBeat', spot: centre };
  }
  // The rules and the ice first, each at its own throw.
  if (known === 1) return { id: 'lay', spot: null };
  if (known === 2) {
    const f = pond.features[0];
    if (f) return { id: f, spot: null };
  }
  const { stones } = s;
  const { team, counting } = standing(stones);
  const best = counting[0];
  const last = s.shot === 7;
  if (!best) {
    if (last) return { id: 'lastTake', spot: centre };
    const guard = stones.find((g) => g.y < TEE - 2 && g.y > HOG && Math.abs(g.x) < 0.8);
    return guard ? { id: 'behind', spot: { x: guard.x * 0.9, y: TEE - 0.2 } } : { id: 'empty', spot: centre };
  }
  const cover = covered(best.x, best.y, stones);
  if (team === me) {
    if (last) return { id: 'more', spot: { x: best.x > 0 ? -0.7 : 0.7, y: TEE } };
    if (!cover && throwsLeft(s, other(me)) > 0 && s.shot < 6) return { id: 'cover', spot: { x: best.x * 0.8, y: Math.max(HOG + 0.8, best.y - 2.8) } };
    return { id: 'more', spot: { x: best.x > 0 ? -0.8 : 0.8, y: TEE - 0.2 } };
  }
  return { id: last ? 'lastBeat' : cover ? 'hidden' : 'open', spot: { x: best.x, y: best.y } };
}

export type OutcomeId = 'gone' | 'short' | 'centre' | 'takes' | 'keeps' | 'inside' | 'guarding' | 'past';

/** What has become of the thrown stone, in a word. `me` is where it stopped. */
export function outcome(before: readonly Rest[], after: readonly Rest[], me: { x: number; y: number; out: boolean }, team: Team): { id: OutcomeId; distance: number | null } {
  if (me.out) return { id: 'gone', distance: null };
  if (me.y < HOG) return { id: 'short', distance: null };
  const d = distance(me);
  const was = standing(before);
  const now = standing(inPlay(after));
  if (d < R) return { id: 'centre', distance: d };
  if (now.team === team && was.team !== team) return { id: 'takes', distance: d };
  if (inHouse(me)) return { id: now.team === team ? 'keeps' : 'inside', distance: d };
  return { id: me.y < TEE ? 'guarding' : 'past', distance: d };
}
