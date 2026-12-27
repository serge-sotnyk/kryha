import { describe, expect, it } from 'vitest';
import { FLAT, lengthOf, moving, play, pullOf, Slide, speedFor, step, stone, TEE, type Ice, type Rot, type Shot, type Stone } from './physics.ts';

/** A throw with a constant brush between y = 5 and y = 14, as the control throws were measured. */
function control(d: number, aim: number, rot: Rot, o: { tilt?: number; ice?: Ice; others?: Stone[] } = {}): Stone {
  const slide = new Slide([], { d, aim, rot, seed: 1 }, 0, FLAT);
  const me = slide.me;
  const all = [...(o.others ?? []), me];
  for (let i = 0; i < 24000 && moving(all); i++) {
    const on = o.tilt !== undefined && me.y > 5 && me.y < 14;
    step(all, o.ice ?? FLAT, on ? 0.9 : 0, on ? o.tilt! : 0);
  }
  return me;
}

const near = (s: Stone, x: number, y: number): void => {
  expect(Math.abs(s.x - x), `x ${s.x}`).toBeLessThan(0.01);
  expect(Math.abs(s.y - y), `y ${s.y}`).toBeLessThan(0.01);
};

describe('control throws (TASK.md, section 4)', () => {
  it('finds the speed for a length', () => {
    for (const [d, v] of [[8, 1.399], [18, 2], [28, 2.433], [40.5, 2.869]] as const) expect(speedFor(d)).toBeCloseTo(v, 3);
  });
  it('curls to the side of the spin', () => {
    near(control(18, -1.2, 1), 0.032, 17.981);
    near(control(18, 1.2, -1), -0.032, 17.981);
    near(control(14.6, -0.8, 1), 0.226, 14.583);
  });
  it('goes farther and straighter with the brush, or aside with a slanted one', () => {
    near(control(16, -1.2, 1, { tilt: 0 }), -0.214, 18.419);
    near(control(16, -1.2, 1, { tilt: 1 }), 0.41, 17.419);
    near(control(16, -1.2, 1, { tilt: -1 }), -0.311, 17.449);
  });
  it('is held back by snow', () => {
    near(control(18, -0.9, 1, { ice: { ...FLAT, snow: [{ x: 0.1, y: 12, a: 1.05, b: 1.5 }] } }), 0.056, 14.746);
  });
  it('knocks a stone out', () => {
    const other = stone(0.1, 18, 1);
    const me = control(28, -0.55, 1, { others: [other] });
    expect(me.out).toBe(true);
    near(other, -1.111, 18.74);
  });
});

describe('without spin', () => {
  it('goes straight on average and wanders by about 0.28 m', () => {
    const ends = Array.from({ length: 400 }, (_, seed) => {
      const slide = play([], { d: 18, aim: 0, rot: 0, seed }, 0, [], FLAT);
      return slide.me.x;
    });
    const mean = ends.reduce((s, x) => s + x, 0) / ends.length;
    const spread = Math.sqrt(ends.reduce((s, x) => s + (x - mean) ** 2, 0) / ends.length);
    expect(Math.abs(mean)).toBeLessThan(0.05);
    expect(spread).toBeGreaterThan(0.2);
    expect(spread).toBeLessThan(0.34);
    expect(Math.max(...ends.map(Math.abs))).toBeLessThan(0.65);
  });
});

describe('a throw as data', () => {
  const shot: Shot = { d: 16, aim: -1, rot: 1, seed: 5 };
  const rest = [{ x: 0, y: 14.7, team: 1 as const, ang: 0 }, { x: 0, y: 18.7, team: 0 as const, ang: 0 }];
  it('repeats exactly', () => {
    const sweeping = [100, 90, 0, 400, 90, 100, 500, 0, 0];
    const a = play(rest, shot, 0, sweeping, FLAT).rest();
    expect(play(rest, shot, 0, sweeping, FLAT).rest()).toEqual(a);
    expect(play(rest, shot, 0, [], FLAT).rest()).not.toEqual(a);
  });
  it('has the brush tire after 4.5 seconds of the screen', () => {
    const slide = new Slide([], { d: 20, aim: 0, rot: 1, seed: 1 }, 0, FLAT);
    let ticks = 0;
    while (slide.stamina > 0 && slide.moving) {
      slide.tick(100, 0);
      ticks++;
    }
    expect(slide.stamina).toBe(0);
    expect(ticks / 60 / 1.7).toBeGreaterThan(4.4);
    expect(ticks / 60 / 1.7).toBeLessThan(4.8);
  });
  it('is nearly the same with the rough step', () => {
    for (const d of [14, 18, 20]) {
      const [a, b] = [false, true].map((rough) => {
        const s = new Slide([], { d, aim: -1, rot: 1, seed: 1 }, 0, FLAT, rough);
        while (s.moving) s.tick(0, 0);
        return s.me;
      }) as [Stone, Stone];
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(0.03);
    }
  });
});

describe('the other ice', () => {
  const end = (ice: Partial<Ice>, d = 18, aim = 0): Stone => play([], { d, aim, rot: 1, seed: 1 }, 0, [], { ...FLAT, ...ice }).me;
  it('black ice lets a stone go farther', () => {
    const more = end({ black: [{ y: 9, k: 0.2, w: 0.8 }] }).y - end({}).y;
    expect(more).toBeGreaterThan(0.4);
    expect(more).toBeLessThan(1.6);
  });
  it('a slope carries it aside by 0.2 to 0.5 m', () => {
    for (const slope of [0.003, -0.0062]) {
      const aside = Math.abs(end({ slope }).x - end({}).x);
      expect(aside).toBeGreaterThan(0.2);
      expect(aside).toBeLessThan(0.5);
    }
  });
  it('a log turns it back', () => {
    const s = end({ blocks: [{ x: -1, y: 9, x2: 1, y2: 9, r: 0.12 }] });
    expect(s.y).toBeLessThan(9);
  });
});

it('gives the pull and the length back and forth', () => {
  for (const p of [0, 0.3, 0.6, 0.8, 1]) expect(pullOf(lengthOf(p))).toBeCloseTo(p, 9);
  expect(lengthOf(1)).toBe(40.5);
  expect(TEE).toBe(18);
});
