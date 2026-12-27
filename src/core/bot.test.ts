import { describe, expect, it } from 'vitest';
import { think } from './bot.ts';
import { MAX_AIM, play, STAMINA, type Sweeping } from './physics.ts';
import { pondOf } from './pond.ts';
import { continues, flat, history, parseRecord, shotOf, shotSeed, stateOf, unflat, type MatchRecord } from './record.ts';
import { RIVALS } from './rivals.ts';
import { createRng, mix } from './rng.ts';

/** A whole short match between two rivals, kept the way the game keeps it. */
function played(seed: number, a: number, b: number): MatchRecord {
  const r: MatchRecord = { version: 1, seed, ends: 2, sides: [{ kind: 'bot', level: a }, { kind: 'bot', level: b }], throws: [] };
  const { ice } = pondOf(seed);
  for (let i = 0; i < 60; i++) {
    const state = stateOf(r);
    if (state.phase === 'over') break;
    const side = r.sides[state.turn] as { level: number };
    const t = think({ state, ice, rival: RIVALS[side.level]!, seen: i >> 1, seed: shotSeed(r), rng: createRng(mix(seed, 202, i)) });
    const { aim, d, rot } = t.shot;
    r.throws.push({ aim, d, rot, brush: t.brush, after: flat(play(state.stones, t.shot, state.turn, t.brush, ice).rest()) });
  }
  return r;
}

/** Strength spent by a brush log, as a share of what there is. */
const spent = (log: Sweeping, ticks: number): number => {
  let sum = 0;
  for (let i = 0; i < log.length; i += 3) sum += ((log[i + 3] ?? ticks) - log[i]!) * (log[i + 1]! / 100);
  return sum / 60 / 1.7 / STAMINA;
};

describe('rivals', () => {
  const r = played(41, 7, 2);
  it('finish a match with allowed throws', () => {
    expect(stateOf(r).phase).toBe('over');
    for (const t of r.throws) expect(Math.abs(t.aim)).toBeLessThan(MAX_AIM + 2);
  });
  it('are repeated exactly by the record: the throw and the brush', () => {
    const { states } = history(r);
    const { ice } = pondOf(r.seed);
    r.throws.forEach((t, i) => {
      const s = states[i]!;
      expect(flat(play(s.stones, shotOf(r, i), s.turn, t.brush, ice).rest())).toEqual(t.after);
    });
  });
  it('think of a throw even when there is no time', () => {
    const state = stateOf({ ...r, throws: r.throws.slice(0, 5) });
    const t = think({ state, ice: pondOf(41).ice, rival: RIVALS[6]!, seen: 2, seed: 5, rng: createRng(1), until: () => true });
    expect(t.shot.d).toBeGreaterThan(0);
  });
  it('Tymko never brushes, Olia always does, nobody has more strength than a person', () => {
    const q = played(43, 0, 1);
    const { states } = history(q);
    q.throws.forEach((t, i) => {
      if (states[i]!.turn === 0) expect(t.brush).toEqual([]);
      else expect(t.brush.length).toBeGreaterThan(0);
    });
    for (const t of r.throws) expect(spent(t.brush, 1000)).toBeLessThan(1.35);
  });
});

describe('the record', () => {
  const r = played(44, 3, 4);
  it('comes back from storage as it was', () => {
    expect(parseRecord(JSON.parse(JSON.stringify(r)))).toEqual(r);
    expect(unflat(flat([{ x: 1, y: 2, team: 1, ang: 0.5 }]))).toEqual([{ x: 1, y: 2, team: 1, ang: 0.5 }]);
  });
  it('is refused when damaged', () => {
    for (const bad of [null, 5, {}, { ...r, version: 2 }, { ...r, ends: 3 }, { ...r, sides: [{ kind: 'bot', level: 9 }, { kind: 'human' }] },
      { ...r, throws: [{ aim: 'x' }] }, { ...r, throws: [...r.throws, ...r.throws] }]) expect(parseRecord(bad)).toBeNull();
  });
  it('knows its own continuation', () => {
    const early = { ...r, throws: r.throws.slice(0, 4) };
    expect(continues(r, early)).toBe(true);
    expect(continues(early, r)).toBe(false);
    expect(continues({ ...r, seed: 1 }, early)).toBe(false);
  });
});
