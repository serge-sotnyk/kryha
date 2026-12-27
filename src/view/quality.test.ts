import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Quality } from './quality.ts';

/** A device whose frames take `cost(i)` ms on a screen of `hz`: a frame is shown at the first beat after it is ready. */
function play(q: Quality, hz: number, cost: (i: number) => number, frames: number, sliding = false): number[] {
  const beat = 1000 / hz;
  const times: number[] = [];
  let at = 0;
  let last = 0;
  for (let i = 0; i < frames; ) {
    at++;
    const ms = (at - last) * beat;
    if (q.rests(ms)) continue;
    q.frame(ms / 1000, sliding);
    times.push(Math.round(ms));
    last = at;
    at += Math.ceil(cost(i++) / beat) - 1;
  }
  return times;
}

describe('the pace of the picture', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
    vi.stubGlobal('window', { devicePixelRatio: 2 });
    vi.stubGlobal('document', { hidden: false });
  });
  afterEach(() => vi.unstubAllGlobals());
  const ragged = (i: number): number => (i % 3 ? 30 : 14);

  it('a TV that cannot keep up goes over to an even 30 with the same picture, already in the menu', () => {
    const q = new Quality(true);
    const size = q.scale(960, 540);
    play(q, 60, ragged, 200);
    expect(new Set(play(q, 60, ragged, 100).slice(1))).toEqual(new Set([33]));
    expect(q.scale(960, 540)).toBe(size);
    // And begins with it next time.
    expect(new Set(play(new Quality(true), 60, ragged, 50))).toEqual(new Set([33]));
  });
  it('a fast TV draws at every beat, a single slip changes nothing', () => {
    const q = new Quality(true);
    play(q, 60, (i) => (i % 40 ? 9 : 60), 600, true);
    expect(q.settle()).toBe(false);
    expect(play(q, 60, () => 9, 5)).toEqual([17, 17, 17, 17, 17]);
  });
  it('the picture gets smaller only when even the calm pace is uneven', () => {
    const q = new Quality(true);
    const size = q.scale(960, 540);
    play(q, 60, ragged, 200);
    play(q, 60, ragged, 200, true);
    expect(q.settle()).toBe(false);
    play(q, 60, (i) => (i % 4 ? 30 : 45), 200, true);
    expect(q.settle()).toBe(true);
    expect(q.scale(960, 540)).toBeLessThan(size);
  });
  it('a phone gives up pixels first', () => {
    const q = new Quality(false);
    const size = q.scale(844, 390);
    play(q, 60, ragged, 200, true);
    expect(q.settle()).toBe(true);
    expect(q.scale(844, 390)).toBeLessThan(size);
    expect(q.rests(17)).toBe(false);
  });
  it.each([[50, 40], [60, 33], [90, 33], [120, 33]])('the calm pace is even on a screen of %i Hz', (hz, ms) => {
    store.set('kryha.steps', '1');
    expect(new Set(play(new Quality(true), hz, () => 6, 60))).toEqual(new Set([ms]));
  });
});
