import { describe, expect, it } from 'vitest';
import type { Rest, Team } from './physics.ts';
import { BACKER, GUARD, inHouse, openingState, settle, standing, throwsLeft, type State } from './rules.ts';

const s = (team: Team, x: number, y: number): Rest => ({ team, x, y, ang: 0 });
const SEED = 7;
const go = (state: State, rest: Rest[], ends: 2 | 4 = 4) => settle(state, rest, SEED, ends);

/** An end is over with these stones; it began with this last thrower. */
function endWith(rest: Rest[], over: Partial<State> = {}, ends: 2 | 4 = 4) {
  return go({ ...openingState(SEED), phase: 'end', shot: 7, turn: 1, hammer: 1, ...over }, rest, ends);
}

describe('counting', () => {
  it('gives points to one side only: a stone for every one nearer than the best of the other', () => {
    expect(standing([])).toMatchObject({ team: null, points: 0 });
    expect(standing([s(0, 0, 18.2), s(0, 0.5, 18), s(1, 1, 18), s(0, 1.2, 18)])).toMatchObject({ team: 0, points: 2 });
    expect(standing([s(0, 0, 18.5), s(1, 0.1, 18)])).toMatchObject({ team: 1, points: 1 });
    // Equally far: neither is nearer. And a second stone level with the other side's best one does not count.
    expect(standing([s(0, 0.6791, 17.9687), s(1, -0.6791, 17.9687)])).toMatchObject({ team: null, points: 0 });
    expect(standing([s(0, 0.1, 18), s(0, 0.3, 18), s(1, 0, 18.3)])).toMatchObject({ team: 0, points: 1 });
  });
  it('counts a stone that touches the outer ring, and no farther one', () => {
    expect(inHouse(s(0, 1.95, 18))).toBe(true);
    expect(inHouse(s(0, 1.97, 18))).toBe(false);
    expect(standing([s(0, 0, 14.7)]).team).toBeNull();
  });
});

describe('the course of a match', () => {
  it('opens with a stone each; the nearer one throws last in the first end', () => {
    const a = openingState(SEED);
    const b = go(a, [s(a.turn, 0.5, 18)]).state;
    expect(b).toMatchObject({ phase: 'opening', shot: 1, stones: [] });
    expect(b.turn).not.toBe(a.turn);
    const { state, news } = go(b, [s(b.turn, 0.2, 18)]);
    expect(news).toMatchObject({ type: 'opening', hammer: b.turn });
    expect(state).toMatchObject({ phase: 'end', end: 0, turn: a.turn, hammer: b.turn });
    // The guard belongs to the one who throws first, the stone in the house to the one who throws last.
    expect(state.stones).toEqual([expect.objectContaining({ ...GUARD, team: a.turn }), expect.objectContaining({ ...BACKER, team: b.turn })]);
  });
  it('a stone short of the line is worth nothing', () => {
    const a = openingState(SEED);
    const b = go(a, [s(a.turn, 0, 12.4)]).state;
    expect(b.draws[a.turn]).toBe(Infinity);
    expect(go(b, [s(b.turn, 2, 13)]).state.hammer).toBe(b.turn);
  });
  it('takes turns and removes stones that are short', () => {
    const start: State = { ...openingState(SEED), phase: 'end', turn: 0, hammer: 1 };
    const { state, news } = go(start, [s(0, 0, 12.49), s(1, 0, 12.5)]);
    expect(news).toBeNull();
    expect(state).toMatchObject({ shot: 1, turn: 1, stones: [s(1, 0, 12.5)] });
    expect([throwsLeft(start, 0), throwsLeft(start, 1), throwsLeft(state, 0), throwsLeft(state, 1)]).toEqual([4, 4, 3, 4]);
  });
  it('who took the points throws first; after an empty end nothing changes', () => {
    expect(endWith([s(1, 0, 18), s(1, 0.4, 18)]).state).toMatchObject({ score: [0, 2], end: 1, turn: 1, hammer: 0 });
    expect(endWith([s(0, 0, 18)]).state).toMatchObject({ score: [1, 0], turn: 0, hammer: 1 });
    expect(endWith([]).state).toMatchObject({ score: [0, 0], turn: 0, hammer: 1 });
  });
  it('ends after the last end, or goes on with a stone each', () => {
    expect(endWith([s(0, 0, 18)], { end: 3, score: [1, 1] })).toMatchObject({ state: { phase: 'over', winner: 0, score: [2, 1] }, news: { last: true, tied: false } });
    expect(endWith([s(0, 0, 18)], { end: 1 }, 2).state.phase).toBe('over');
    let x = endWith([s(0, 0, 18)], { end: 3, score: [0, 1] }).state;
    expect(x).toMatchObject({ phase: 'extra', shot: 0, winner: null });
    // Both miss: again; then the nearer one wins.
    x = go(go(x, []).state, []).state;
    expect(x).toMatchObject({ phase: 'extra', shot: 0, draws: [null, null] });
    const first = x.turn;
    x = go(go(x, [s(first, 1, 18)]).state, []).state;
    expect(x).toMatchObject({ phase: 'over', winner: first });
  });
});
