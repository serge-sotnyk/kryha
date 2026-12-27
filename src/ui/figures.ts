// The small pictures of the rules: the sheet from above with stones on it,
// painted by the same code as the map in the corner.

import { FLAT, TEE, type Rest, type Team } from '../core/physics.ts';
import type { Pond } from '../core/pond.ts';
import { evenPond } from '../core/pond.ts';
import { BACKER, GUARD, standing } from '../core/rules.ts';
import { Inset, INSET_RATIO } from '../view/inset.ts';
import { lightOf } from '../view/look.ts';
import { h } from './dom.ts';

type Trail = [number, number][];
const s = (team: Team, x: number, y: number): Rest => ({ team, x, y, ang: 0 });

interface Figure { stones: Rest[]; trails?: Trail[]; aim?: number; count?: boolean; pond?: Partial<Pond['ice']> }

/** A bent way from the line to the house, by hand: a picture, not a forecast. */
const bent = (aim: number, bend: number, to = TEE): Trail => Array.from({ length: 30 }, (_, i) => {
  const y = 1 + ((to - 1) * i) / 29;
  return [(aim * y) / TEE + bend * (y / TEE) ** 3.2, y];
});

const FIGURES: readonly Figure[] = [
  { stones: [s(0, 0.25, 18.1), s(0, -0.75, 17.7), s(1, 0.9, 18.85), s(1, -0.3, 15.2), s(0, 1.35, 17.1)], count: true },
  { stones: [s(0, 0.02, 18)], trails: [bent(-1.25, 1.27)], aim: -1.25 },
  { stones: [s(0, 0.02, 18.3), s(0, 0.6, 16.2)], trails: [bent(-0.9, 0.92, 18.3), bent(-0.9, 1.7, 16.2)] },
  { stones: [s(0, GUARD.x, GUARD.y), s(1, BACKER.x, BACKER.y)] },
  {
    stones: [],
    pond: { snow: [{ x: 1, y: 10.7, a: 0.95, b: 1.4 }], black: [{ y: 6.2, k: 0.3, w: 0.85 }], slope: 0.0055, blocks: [{ x: -1.5, y: 11.6, x2: -0.5, y2: 11.2, r: 0.12 }] },
  },
];

/** The picture of a page of the rules, `w` CSS pixels wide. */
export function figure(page: number, w: number): HTMLCanvasElement {
  const f = FIGURES[page]!;
  const dpr = Math.min(2, Math.max(1, devicePixelRatio || 1));
  const el = h('canvas.figure', { 'aria-hidden': true });
  const box = { x: 0, y: 0, w: Math.round(w * dpr), h: Math.round(w * INSET_RATIO * dpr) };
  el.width = box.w;
  el.height = box.h;
  el.style.width = `${w}px`;
  el.style.height = `${w * INSET_RATIO}px`;
  const pond = { ...evenPond(1), ice: { ...FLAT, ...f.pond } };
  const g = el.getContext('2d')!;
  const inset = new Inset(pond, lightOf(pond.look), box);
  const counting = f.count ? new Set(standing(f.stones).counting) : null;
  const trails = f.trails ?? [[]];
  trails.forEach((trail, i) => inset.draw(g, { stones: f.stones, trail, aim: f.aim ?? null, team: 0, counting, spot: null, pulse: 0.6, over: i > 0 }));
  return el;
}
