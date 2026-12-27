// How a stone slides, curls, hits and stops. Metres and seconds, a fixed
// step, no browser: the same throw gives the same result every time.
//
// The numbers were tuned by hand on a test bench (prototype.html) until the
// throw felt right. physics.test.ts holds control throws; keep them passing.

import { createRng } from './rng.ts';

/** The middle of the house, the hog line; the throw starts from (0, 0) towards +y. */
export const TEE = 18;
export const HOG = 12.5;
/** Half of the sheet's width, a stone's radius. */
export const HALF = 2.3;
export const R = 0.16;
export const RINGS = [1.8, 1.2, 0.6, 0.16] as const;
/** Past this line behind the house a stone is gone. */
export const BACK = TEE + RINGS[0] + R * 2 + 0.6;

export const DT = 1 / 240;
/** Time on the screen runs faster than in the world. */
export const PACE = 1.7;
/** One tick of a throw: how often the brush may change. Four steps, or a single rough one for bots that only imagine. */
export const TICK = 1 / 60;

const FRICTION = 0.117255;
const CURL = 0.0138587;
/** Slanted sweeping pushes the path aside; a stone without spin wanders. */
const PUSH = 0.0056;
const WANDER = 0.01;
const BOUNCE = 0.94;
const STOP = 0.012;
/** Seconds of full sweeping in one throw, on the screen's clock. */
export const STAMINA = 4.5;
export const MAX_AIM = 2.6;
export const MIN_D = 8;
export const MAX_D = 40.5;

export type Team = 0 | 1;
export type Rot = -1 | 0 | 1;

export interface Stone {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ang: number;
  spin: number;
  team: Team;
  out: boolean;
  /** The stone being thrown: the only one that can be swept. */
  live: boolean;
  /** Phases of the wandering, for a stone thrown without spin. */
  wander: readonly [number, number] | null;
}

/** A patch of snow: an ellipse that brakes. */
export interface Snow { x: number; y: number; a: number; b: number }
/** Black ice: a smooth strip across the sheet along y = y0 + k·x, `w` wide in each direction. */
export interface Strip { y: number; k: number; w: number }
/** Something frozen into the ice: a round islet (both ends equal) or a log. */
export interface Block { x: number; y: number; x2: number; y2: number; r: number }

export interface Ice {
  snow: readonly Snow[];
  black: readonly Strip[];
  /** Sideways pull, m/s²; positive is to the right. */
  slope: number;
  blocks: readonly Block[];
}
export const FLAT: Ice = { snow: [], black: [], slope: 0, blocks: [] };

/** How much black ice brakes compared with the usual one. */
export const BLACK = 0.62;
const BLOCK_BOUNCE = 0.45;

export const inSnow = (x: number, y: number, s: Snow): boolean => ((x - s.x) / s.a) ** 2 + ((y - s.y) / s.b) ** 2 < 1;
export const onStrip = (x: number, y: number, s: Strip): boolean => Math.abs(y - s.y - s.k * x) < s.w;

export function stone(x: number, y: number, team: Team): Stone {
  return { x, y, vx: 0, vy: 0, ang: 0, spin: 0, team, out: false, live: false, wander: null };
}

/** The strongest collisions of a step: between stones and with something frozen in. */
export interface Hits { stone: number; block: number }

/**
 * One step for all the stones. `sweep` is the effort of the brush (0..1), `tilt` its slant (-1..1, right is positive);
 * both act on the live stone only.
 */
export function step(stones: readonly Stone[], ice: Ice, sweep: number, tilt: number, dt = DT, hits?: Hits): void {
  let movers = 0;
  let mover = -1;
  const n = stones.length;
  for (let i = 0; i < n; i++) {
    const s = stones[i]!;
    const { vx, vy } = s;
    if (s.out || (vx === 0 && vy === 0)) continue;
    const v = Math.sqrt(vx * vx + vy * vy);
    if (v < STOP) {
      s.vx = s.vy = 0;
      s.spin = 0;
      continue;
    }
    movers++;
    mover = i;
    const I = s.live ? sweep : 0;
    const slant = Math.abs(tilt);
    let f = FRICTION * (0.45 + 0.55 / Math.sqrt(Math.max(v, 0.04))) * (1 - 0.3 * I * (1 - 0.4 * slant));
    for (let j = 0; j < ice.snow.length; j++) if (inSnow(s.x, s.y, ice.snow[j]!)) f *= 2.1 - 1.1 * I;
    for (let j = 0; j < ice.black.length; j++) if (onStrip(s.x, s.y, ice.black[j]!)) f *= BLACK;
    let bend = s.spin === 0 ? 0 : ((s.spin > 0 ? -CURL : CURL) * (1 - 0.55 * I * (1 - slant))) / (v + 0.25);
    if (s.wander) bend += WANDER * (1 - 0.5 * I) * (Math.sin(s.y * 0.42 + s.wander[0]) + 0.8 * Math.sin(s.y * 1.1 + s.wander[1]));
    // A turn of less than a thousandth: the first terms of the sine and cosine are exact enough, quick, and the same in
    // every browser.
    const turn = (bend - tilt * I * PUSH) * v * dt;
    const c = 1 - (turn * turn) / 2;
    const k = Math.max(0, v - f * dt) / v;
    s.vx = (vx * c - vy * turn) * k + ice.slope * dt;
    s.vy = (vx * turn + vy * c) * k;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.ang += s.spin * Math.min(1, 0.35 + v * 0.4) * dt;
    for (let j = 0; j < ice.blocks.length; j++) bounce(s, ice.blocks[j]!, hits);
    if (Math.abs(s.x) > HALF + R || s.y > BACK) s.out = true;
  }
  if (movers === 0) return;
  if (movers === 1) {
    // Nearly always only the thrown stone moves.
    const m = stones[mover]!;
    for (let i = 0; i < n && !m.out; i++) {
      if (i < mover) collide(stones[i]!, m, hits);
      else if (i > mover) collide(m, stones[i]!, hits);
    }
    return;
  }
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) collide(stones[i]!, stones[j]!, hits);
}

/** Equal masses: along the line between the centres 0.94 of the difference of speeds passes over. */
function collide(a: Stone, b: Stone, hits?: Hits): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dy >= 2 * R || dy <= -2 * R || a.out || b.out) return;
  const dd = dx * dx + dy * dy;
  if (dd >= 4 * R * R || dd === 0) return;
  const d = Math.sqrt(dd);
  const nx = dx / d;
  const ny = dy / d;
  const p = (2 * R - d) / 2;
  a.x -= nx * p;
  a.y -= ny * p;
  b.x += nx * p;
  b.y += ny * p;
  const vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (vn <= 0) return;
  const q = vn * BOUNCE;
  a.vx -= q * nx;
  a.vy -= q * ny;
  b.vx += q * nx;
  b.vy += q * ny;
  b.spin = b.spin || -a.spin * 0.25;
  if (hits) hits.stone = Math.max(hits.stone, vn);
}

function bounce(s: Stone, b: Block, hits?: Hits): void {
  const ex = b.x2 - b.x;
  const ey = b.y2 - b.y;
  const len = ex * ex + ey * ey;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((s.x - b.x) * ex + (s.y - b.y) * ey) / len));
  const dx = s.x - (b.x + ex * t);
  const dy = s.y - (b.y + ey * t);
  const d = Math.sqrt(dx * dx + dy * dy);
  const reach = R + b.r;
  if (d >= reach || d === 0) return;
  const nx = dx / d;
  const ny = dy / d;
  s.x += nx * (reach - d);
  s.y += ny * (reach - d);
  const vn = s.vx * nx + s.vy * ny;
  if (vn >= 0) return;
  s.vx -= (1 + BLOCK_BOUNCE) * vn * nx;
  s.vy -= (1 + BLOCK_BOUNCE) * vn * ny;
  if (hits) hits.block = Math.max(hits.block, -vn);
}

export function moving(stones: readonly Stone[]): boolean {
  for (let i = 0; i < stones.length; i++) {
    const s = stones[i]!;
    if (!s.out && (s.vx !== 0 || s.vy !== 0)) return true;
  }
  return false;
}

// ---- Length of a slide ----

/** How far a stone without spin, brush and snow slides from the speed v. */
function reach(v: number): number {
  const s = stone(0, 0, 0);
  s.vy = v;
  const one = [s];
  for (let i = 0; i < 24000 && s.vy !== 0; i++) {
    step(one, FLAT, 0, 0);
    s.out = false;
  }
  return s.y;
}

let table: [d: number, v: number][] | null = null;

/** The speed at the line for a slide D metres long. */
export function speedFor(d: number): number {
  if (!table) {
    table = [];
    for (let i = 0; i < 54; i++) table.push([reach(0.9 + i * 0.05), 0.9 + i * 0.05]);
  }
  let i = table.findIndex((t) => t[0] >= d);
  if (i < 1) i = i < 0 ? table.length - 1 : 1;
  const [a, b] = [table[i - 1]!, table[i]!];
  return a[1] + ((b[1] - a[1]) * (d - a[0])) / (b[0] - a[0]);
}

// ---- A throw ----

/** All that a player decides before letting go, and the seed of the stone's own whims. */
export interface Shot {
  /** Where the broom stands on the line through the centre. */
  aim: number;
  /** Length of the slide without spin, brush and snow. */
  d: number;
  rot: Rot;
  /** Negative: a stone without whims, for a plan. */
  seed: number;
}

/**
 * What the brush did: triples of tick, effort (0..100) and slant (-100..100), one for every change. With the shot it
 * repeats the throw exactly.
 */
export type Sweeping = number[];

/** A stone at rest. */
export interface Rest { x: number; y: number; team: Team; ang: number }

export const round = (v: number, digits: number): number => {
  const k = 10 ** digits;
  return Math.round(v * k) / k + 0; // no negative zero
};

/** Ease of the brush and of its slant towards what the hand wants, and the cost, per tick on the screen's clock. */
const SCREEN = TICK / PACE;
const EASE = 1 - Math.exp(-SCREEN * 12);
const LEAN = 1 - Math.exp(-SCREEN * 9);

/** A throw on its way: tick() moves everything on until nothing moves. */
export class Slide {
  readonly stones: Stone[];
  readonly me: Stone;
  readonly hits: Hits = { stone: 0, block: 0 };
  ticks = 0;
  sweep = 0;
  tilt = 0;
  stamina = 1;

  /** `rough`: one step a tick instead of four, for bots; less than a centimetre off. */
  constructor(rest: readonly Rest[], shot: Shot, team: Team, private readonly ice: Ice, private readonly rough = false) {
    this.stones = rest.map((r) => ({ ...stone(r.x, r.y, r.team), ang: r.ang }));
    const me = stone(0, 0, team);
    const v = speedFor(shot.d);
    const a = Math.atan2(shot.aim, TEE);
    me.vx = v * Math.sin(a);
    me.vy = v * Math.cos(a);
    me.spin = shot.rot * 2.2;
    me.live = true;
    if (shot.rot === 0 && shot.seed >= 0) {
      const rng = createRng(shot.seed);
      me.wander = [rng() * 2 * Math.PI, rng() * 2 * Math.PI];
    }
    this.me = me;
    this.stones.push(me);
  }

  get moving(): boolean {
    return moving(this.stones);
  }

  /** Whether the brush can still do anything. */
  get sweepable(): boolean {
    return this.stamina > 0 && !this.me.out && this.me.vy !== 0;
  }

  /** `want`, `lean`: effort 0..100 and slant -100..100. The collisions of this tick are in `hits`. */
  tick(want: number, lean: number): void {
    const effort = this.sweepable ? want / 100 : 0;
    this.tilt += (lean / 100 - this.tilt) * LEAN;
    this.sweep += (effort - this.sweep) * EASE;
    if (this.sweep < 0.02 && effort === 0) this.sweep = 0;
    this.stamina = Math.max(0, this.stamina - (this.sweep * SCREEN) / STAMINA);
    this.hits.stone = this.hits.block = 0;
    if (this.rough) step(this.stones, this.ice, this.sweep, this.tilt, TICK, this.hits);
    else for (let i = 0; i < 4; i++) step(this.stones, this.ice, this.sweep, this.tilt, DT, this.hits);
    this.ticks++;
  }

  /** Where everything lies now, rounded the way a record keeps it. */
  rest(): Rest[] {
    return this.stones.filter((s) => !s.out).map((s) => ({ x: round(s.x, 4), y: round(s.y, 4), team: s.team, ang: round(s.ang % (2 * Math.PI), 2) }));
  }
}

/** Reads a recorded brush tick by tick. */
export class Sweeper {
  private at = 0;
  want = 0;
  lean = 0;
  constructor(private readonly log: Sweeping) {}

  seek(tick: number): void {
    while (this.at < this.log.length && this.log[this.at]! <= tick) {
      this.want = this.log[this.at + 1]!;
      this.lean = this.log[this.at + 2]!;
      this.at += 3;
    }
  }
}

/** Plays a recorded throw to its end. */
export function play(rest: readonly Rest[], shot: Shot, team: Team, sweeping: Sweeping, ice: Ice): Slide {
  const slide = new Slide(rest, shot, team, ice);
  const brush = new Sweeper(sweeping);
  while (slide.moving && slide.ticks < 6000) {
    brush.seek(slide.ticks);
    slide.tick(brush.want, brush.lean);
  }
  return slide;
}

// ---- Strength of the pull ----

/** The first 60% of the pull are the fine lengths around the house, the rest is for knocking out. */
export const lengthOf = (pull: number): number => (pull < 0.6 ? 8 + (pull / 0.6) * 12.5 : 20.5 + ((pull - 0.6) / 0.4) * 20);
export const pullOf = (d: number): number => (d < 20.5 ? ((d - 8) / 12.5) * 0.6 : 0.6 + ((d - 20.5) / 20) * 0.4);
