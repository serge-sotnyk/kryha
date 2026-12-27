import { describe, expect, it } from 'vitest';
import type { Rest, Team } from '../core/physics.ts';
import { evenPond, pondOf } from '../core/pond.ts';
import { openingState, type State } from '../core/rules.ts';
import { advise, outcome } from './hints.ts';

const s = (team: Team, x: number, y: number): Rest => ({ team, x, y, ang: 0 });
const end = (stones: Rest[], shot = 2): State => ({ ...openingState(7), phase: 'end', shot, turn: (shot % 2) as Team, hammer: 1, stones });
const POND = evenPond(1);

describe('advice', () => {
  it('tells the rules first: the warm-up, what lies on the ice, what the ice is like', () => {
    expect(advise(openingState(7), 0, POND, 0)?.id).toBe('opening');
    expect(advise(end([]), 0, POND, 1)?.id).toBe('lay');
    const pond = pondOf(1005);
    expect(advise(end([]), 0, pond, 2)?.id).toBe(pond.features[0]);
  });
  it('sees who is ahead and what stands in the way', () => {
    expect(advise(end([]), 0, POND, 5)?.id).toBe('empty');
    expect(advise(end([s(0, 0, 14.7)]), 0, POND, 5)?.id).toBe('behind');
    expect(advise(end([s(1, 0.4, 18)]), 0, POND, 5)).toEqual({ id: 'open', spot: { x: 0.4, y: 18 } });
    expect(advise(end([s(1, 0, 18), s(1, 0, 14.7)]), 0, POND, 5)?.id).toBe('hidden');
    expect(advise(end([s(0, 0, 18)]), 0, POND, 5)?.id).toBe('cover');
    expect(advise(end([s(0, 0, 18), s(0, 0, 14.7)]), 0, POND, 5)?.id).toBe('more');
  });
  it('knows the last throw of an end', () => {
    expect(advise(end([], 7), 1, POND, 5)?.id).toBe('lastTake');
    expect(advise(end([s(0, 0, 18)], 7), 1, POND, 5)?.id).toBe('lastBeat');
  });
});

describe('what has become of a throw', () => {
  const at = (x: number, y: number, out = false) => ({ x, y, out });
  it('is told in a word', () => {
    const foe = s(1, 0.5, 18);
    expect(outcome([], [], at(3, 10, true), 0).id).toBe('gone');
    expect(outcome([], [s(0, 0, 11)], at(0, 11), 0).id).toBe('short');
    expect(outcome([], [s(0, 0.1, 18)], at(0.1, 18), 0)).toEqual({ id: 'centre', distance: expect.closeTo(0.1, 5) });
    expect(outcome([foe], [foe, s(0, 0.3, 18)], at(0.3, 18), 0).id).toBe('takes');
    expect(outcome([foe], [foe, s(0, 1, 18)], at(1, 18), 0).id).toBe('inside');
    expect(outcome([foe], [foe, s(0, 0, 15)], at(0, 15), 0).id).toBe('guarding');
    expect(outcome([foe], [foe, s(0, 0, 20.5)], at(0, 20.5), 0).id).toBe('past');
  });
});
