// How a rival thinks: makes up a few dozen sensible throws, tries each in the
// head, tries the best again with its own unsteady hand, and takes the one
// that turns out best on average. The brush follows the same rules and the
// same strength as a person's.

import {
  FLAT, HOG, MAX_AIM, MAX_D, MIN_D, PACE, R, round, Slide, STAMINA, step, TEE,
  type Ice, type Rest, type Rot, type Shot, type Stone, type Sweeping, type Team,
} from './physics.ts';
import type { Kind, Rival } from './rivals.ts';
import { gauss } from './rng.ts';
import { distance, inHouse, inPlay, other, standing, THROWS, type State } from './rules.ts';

export interface Plan {
  kind: Kind;
  aim: number;
  d: number;
  rot: Rot;
  /** Where the stone should stop, or what it should run through. */
  goal: { x: number; y: number; through: boolean };
}

/** A decided throw: how it really leaves the hand, and what the brush does then. */
export interface BotThrow { shot: Shot; brush: Sweeping; plan: Plan }

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/** The ice as somebody knows it: from flat (0) to exactly as it is (1). Logs and islets are seen by everyone. */
export function known(ice: Ice, k: number): Ice {
  if (k >= 1) return ice;
  if (k <= 0) return { ...FLAT, blocks: ice.blocks };
  const s = Math.sqrt(k);
  return {
    snow: ice.snow.map((p) => ({ ...p, a: p.a * s, b: p.b * s })),
    black: ice.black.map((p) => ({ ...p, w: p.w * k })),
    slope: ice.slope * k,
    blocks: ice.blocks,
  };
}

// ---- One stone on empty ice ----

const ROUGH = 1 / 20;

interface Way { x: number; y: number; /** Aside at the goal's line. */ at: number | null }

/** Lets one stone slide on from where it is, brushed in one way until the strength ends. */
function glide(from: Stone, ice: Ice, want: number, tilt: number, stamina: number, line: number, dt = ROUGH): Way {
  const s: Stone = { ...from };
  const one = [s];
  let left = stamina * STAMINA * PACE; // in the world's seconds
  let at: number | null = null;
  for (let i = 0; i < 700 && (s.vx !== 0 || s.vy !== 0) && !s.out; i++) {
    const on = left > 0 ? want : 0;
    if (on > 0) left -= dt * on;
    const before = s.y;
    const bx = s.x;
    step(one, ice, on, tilt, dt);
    if (at === null && s.y >= line && s.y > before) at = bx + ((s.x - bx) * (line - before)) / (s.y - before);
  }
  return { x: s.x, y: s.y, at };
}

const habitOf = (r: Rival): number => (r.brush === 'always' ? 0.9 : 0);

/** The stone at the line, just let go. */
const atLine = (aim: number, d: number, rot: Rot, team: Team): Stone => new Slide([], { aim, d, rot, seed: -1 }, team, FLAT, true).me;

/** Finds the broom and the length that bring a stone to a stop at (x, y). */
function toStop(ice: Ice, rot: Rot, x: number, y: number, habit: number): { aim: number; d: number } | null {
  let aim = x - rot * 1.2 * (y / TEE) ** 2;
  let d = y - (habit > 0 ? 3 : 0);
  for (let i = 0; i < 5; i++) {
    const w = glide(atLine(aim, d, rot, 0), ice, habit, 0, 1, 99);
    const [dx, dy] = [x - w.x, y - w.y];
    if (Math.abs(dx) < 0.03 && Math.abs(dy) < 0.04) break;
    aim += (dx * TEE) / y;
    d = clamp(d + dy * 0.9, MIN_D, MAX_D);
    if (i === 4 && Math.hypot(dx, dy) > 0.5) return null;
  }
  return Math.abs(aim) > MAX_AIM ? null : { aim, d };
}

/** Finds the broom that leads a stone of the length d through (x, y). */
function toPass(ice: Ice, rot: Rot, x: number, y: number, d: number, habit: number): number | null {
  let aim = x - rot * 0.6;
  for (let i = 0; i < 4; i++) {
    const w = glide(atLine(aim, d, rot, 0), ice, habit, 0, 1, y);
    if (w.at === null) return null;
    const dx = x - w.at;
    if (Math.abs(dx) < 0.012) break;
    aim += (dx * TEE) / y;
  }
  return Math.abs(aim) > MAX_AIM ? null : aim;
}

// ---- What comes to mind ----

function ideas(s: State, team: Team, r: Rival, ice: Ice, rng: () => number): Plan[] {
  const plans: Plan[] = [];
  const habit = habitOf(r);
  const { stones } = s;
  const likes = (k: Kind): boolean => r.likes[k] !== undefined;
  const stop = (kind: Kind, x: number, y: number, rots: readonly Rot[] = [-1, 1]): void => {
    if (!likes(kind)) return;
    for (const rot of rots) {
      const f = toStop(ice, rot, x, y, habit);
      if (f) plans.push({ kind, ...f, rot, goal: { x, y, through: false } });
    }
  };
  const pass = (kind: Kind, x: number, y: number, d: number, rots: readonly Rot[] = [-1, 1]): void => {
    if (!likes(kind)) return;
    for (const rot of rots) {
      const aim = toPass(ice, rot, x, y, d, habit);
      if (aim !== null) plans.push({ kind, aim, d, rot, goal: { x, y, through: true } });
    }
  };

  stop('draw', 0, TEE, [-1, 0, 1]);
  if (s.phase !== 'end') return plans;
  stop('draw', 0, TEE - 0.5);

  const foes = stones.filter((o) => o.team !== team);
  const own = stones.filter((o) => o.team === team);
  const guards = stones.filter((o) => o.y < TEE - 1.9);
  const { team: best, counting } = standing(stones);
  const shot = counting[0];

  // Beside the centre, where it is still free; behind every guard; next to the best stone.
  for (const [x, y] of [[-0.55, TEE - 0.1], [0.55, TEE - 0.1], [-1.1, TEE + 0.2], [1.1, TEE + 0.2]] as const) if (rng() < 0.6) stop('draw', x, y);
  for (const g of guards) if (Math.abs(g.x) < 1.3) stop('hide', g.x * 0.85, TEE - 0.25 + rng() * 0.5);
  if (shot && best !== team) stop('hide', shot.x, shot.y - 2 * R - 0.03);
  // A guard in front of the own best stone, or in the middle.
  if (shot && best === team) stop('guard', shot.x * 0.9, clamp(shot.y - 2.6, HOG + 0.5, TEE - 2.2));
  stop('guard', 0, 15);
  if (rng() < 0.5) stop('guard', rng() < 0.5 ? -0.5 : 0.5, 14.4);
  // Knock every rival stone out: full, or a little to a side so as to roll away.
  for (const f of foes) {
    for (const d of r.power) {
      const aside = [0, (rng() < 0.5 ? -1 : 1) * R * (0.6 + rng() * 0.6)];
      for (const a of aside) pass('hit', f.x + a, f.y - Math.sqrt(Math.max(0, 4 * R * R - a * a)), d);
    }
  }
  // Push an own stone deeper into the house, or bounce off one into a rival's.
  for (const o of own) {
    if (o.y < TEE - 0.4) pass('raise', o.x, o.y - 2 * R, clamp(o.y + (TEE - o.y) * 1.25 + 1.2, MIN_D, 24), [-1, 1]);
    if (likes('bounce')) for (const a of [-1.25, -0.75, 0.75, 1.25]) pass('bounce', o.x + a * R, o.y - Math.sqrt(4 * R * R - (a * R) ** 2), r.power[Math.floor(rng() * r.power.length)]!, [rng() < 0.5 ? -1 : 1]);
  }
  for (const f of foes) if (likes('bounce') && f.y < TEE + 0.6) pass('bounce', f.x, f.y - 2 * R, 21.5, [rng() < 0.5 ? -1 : 1]);
  return plans;
}

// ---- What a position is worth ----

/** Nothing in play blocks the straight way to a stone. */
const open = (t: Rest, stones: readonly Rest[]): boolean =>
  !stones.some((g) => g !== t && g.y < t.y - 0.4 && Math.abs(g.x - (t.x * g.y) / t.y) < 1.7 * R);

/** What can be seen in a position, for one side: the count, the best stone, the rest of the house, the guards. */
export function features(play: readonly Rest[], team: Team): number[] {
  const { team: best, points, counting } = standing(play);
  const mine = best === team;
  const lead = counting[0];
  const free = lead ? open(lead, play) : false;
  const f = [1, best === null ? 0 : mine ? Math.min(points, 4) : 0, best === null || mine ? 0 : Math.min(points, 4), 0, 0, 0, 0, 0, 0, 0, 0];
  if (lead) {
    f[mine ? 3 : 4] = free ? 0 : 1;
    f[mine ? 5 : 6] = 1 - distance(lead) / 2;
  }
  for (const o of play) {
    const own = o.team === team;
    if (inHouse(o)) f[own ? 7 : 8]! += 1 - distance(o) / 2 + (open(o, play) ? 0 : 0.5);
    else if (Math.abs(o.x) < 1.1 && o.y < TEE) f[own ? 9 : 10]! += 1;
  }
  return f;
}

/**
 * What every one of them is worth when the end is over, by the number of throws still to come. Measured, not invented
 * (tools/weights.ts): the other side throws next, and who throws last matters.
 */
export const WEIGHTS: readonly (readonly number[])[] = [
  [],
  [-1.02, 0.16, -0.42, 0.18, 0.36, -0.64, 0.14, 0.37, -0.94, 0.08, 0.1],
  [0.39, 0.62, -0.12, 0.08, 0.09, -0.42, 0.33, 0.12, -0.14, -0.04, -0.1],
  [-1.03, 0.14, -0.26, 0.1, 0.09, -0.36, 0.26, 0.19, -0.62, 0.13, 0.09],
  [0.52, 0.52, -0.09, 0.1, 0, -0.34, 0.33, 0.02, -0.1, -0.01, -0.1],
  [-0.94, 0.11, -0.33, 0.04, 0.1, -0.46, 0.22, 0.22, -0.39, 0.13, 0.19],
  [0.65, 0.41, -0.08, 0.08, -0.03, -0.5, 0.16, 0.09, -0.06, 0, -0.1],
  [-0.79, -0.07, -0.04, 0.13, 0.1, 0.1, -0.28, 0, -0.29, 0.08, 0],
];

/** Points for `team` if the end stopped now, and what the stones promise for the throws still to come. */
export function worth(stones: readonly Rest[], s: State, team: Team, r: Rival): number {
  const play = inPlay(stones);
  if (s.phase !== 'end') {
    const mine = play.find((o) => o.team === team);
    const d = mine ? distance(mine) : 6;
    const rival = s.draws[other(team)];
    return -d + (rival !== null && d < rival ? 1.5 : 0);
  }
  const left = THROWS * 2 - s.shot - 1;
  const { team: best, points } = standing(play);
  const greed = r.greedy && best === team ? points ** 1.2 - points - (points === 1 && s.hammer === team ? 0.25 : 0) : 0;
  if (left === 0) {
    // The last throw of the next end is worth about a quarter of a point.
    const next = best === null ? s.hammer : other(best);
    return (best === null ? 0 : best === team ? points : -points) + greed + (next === team ? 0.28 : -0.28);
  }
  const w = WEIGHTS[left]!;
  return features(play, team).reduce((sum, f, i) => sum + f * w[i]!, greed * (1 - 0.085 * left));
}

// ---- The brush ----

/** Watches the stone as a sweeper does: where will it stop, and would brushing help? */
class Watcher {
  private want = 0;
  private lean = 0;
  private readonly bias: [number, number];
  private readonly far: number;

  constructor(private readonly plan: Plan, private readonly r: Rival, private readonly ice: Ice, rng: () => number, private readonly every: number) {
    // The eye errs in one way for the whole throw, and less and less as the stone comes nearer.
    this.bias = [gauss(rng) * r.eye * 0.35, gauss(rng) * r.eye];
    this.far = Math.max(6, plan.goal.y);
  }

  decide(s: Slide): [want: number, lean: number] {
    const { brush } = this.r;
    if (brush === 'never') return [0, 0];
    if (!s.sweepable || s.me.y > this.plan.goal.y + 1.5) return [0, 0];
    if (brush === 'always') return [90, 0];
    if (s.ticks % this.every !== 0) return [this.want, this.lean];
    if (s.ticks < 24 || s.hits.stone > 0) return [0, 0];
    const { goal } = this.plan;
    const near = clamp((goal.y - s.me.y) / this.far, 0.06, 1);
    const cost = (want: number, tilt: number): number => {
      const w = glide(s.me, this.ice, want, tilt, s.stamina, goal.y, 1 / 12);
      if (goal.through) return w.at === null ? 3 : Math.abs(w.at + this.bias[0] * near - goal.x);
      const [dx, dy] = [w.x + this.bias[0] * near - goal.x, w.y + this.bias[1] * near - goal.y];
      return Math.hypot(dx, dy * 1.15);
    };
    const rest = cost(0, 0);
    const margin = goal.through ? 0.02 : 0.07;
    let best = rest - margin;
    this.want = this.lean = 0;
    const tries: readonly (readonly [number, number])[] = brush === 'slanted' || goal.through ? [[0.9, 0], [0.9, -1], [0.9, 1]] : [[0.9, 0]];
    for (const [w, t] of tries) {
      const c = cost(w, t) + (t !== 0 && brush !== 'slanted' ? 0.02 : 0);
      if (c < best) {
        best = c;
        this.want = w * 100;
        this.lean = t * 100;
      }
    }
    return [this.want, this.lean];
  }
}

// ---- Thinking ----

export interface Thinking {
  state: State;
  ice: Ice;
  rival: Rival;
  /** Throws the rival has already made in this match: it learns the ice. */
  seen: number;
  /** The seed of the stone's own whims. */
  seed: number;
  rng: () => number;
  /** Stop thinking at this moment; without it everything is thought through. */
  until?: () => boolean;
}

const KEEP = 6;
const SAMPLES = 5;

export function think({ state, ice, rival, seen, seed, rng, until = () => false }: Thinking): BotThrow {
  const team = state.turn;
  const mind = known(ice, Math.min(1, rival.knows + rival.learns * seen));
  const plans = ideas(state, team, rival, mind, rng);
  // Something always comes to mind, even on the strangest ice.
  if (plans.length === 0) plans.push({ kind: 'draw', aim: 0, d: TEE, rot: 1, goal: { x: 0, y: TEE, through: false } });

  const after = (aim: number, d: number, p: Plan, sweeper: Watcher | null): Rest[] => {
    const slide = new Slide(state.stones, { aim, d, rot: p.rot, seed: p.rot === 0 ? Math.floor(rng() * 1e9) : -1 }, team, mind, true);
    const always = rival.brush === 'always' ? 90 : 0;
    while (slide.moving && slide.ticks < 2400) {
      const [w, l] = sweeper ? sweeper.decide(slide) : [slide.me.y < TEE ? always : 0, 0];
      slide.tick(w, l);
    }
    return slide.rest();
  };
  const taste = plans.map((p) => (rival.likes[p.kind] ?? 0) + (rng() - 0.5) * 2 * rival.whim);

  const first = plans.map((p, i) => {
    if (i > 0 && until()) return { p, i, v: -99 };
    return { p, i, v: worth(after(p.aim, p.d, p, null), state, team, rival) + taste[i]! };
  });
  first.sort((a, b) => b.v - a.v);
  const top = first.slice(0, KEEP).filter((c) => c.v > -90).map((c) => ({ ...c, sum: 0, n: 0 }));
  // The same slips of the hand for every candidate, so that luck does not choose.
  for (let k = 0; k < SAMPLES && !(k > 0 && until()); k++) {
    const [a, b] = [gauss(rng), gauss(rng)];
    for (const c of top) {
      if (c.n > 0 && until()) break;
      const { p } = c;
      const sweeper = new Watcher(p, rival, mind, rng, 40);
      c.sum += worth(after(p.aim + a * rival.aim, slip(p.d, b, rival), p, sweeper), state, team, rival);
      c.n++;
    }
  }
  let best = top[0]!;
  let most = -Infinity;
  for (const c of top) {
    const v = (c.n > 0 ? c.sum / c.n : c.v) * 0.85 + (c.v - taste[c.i]!) * 0.15 + taste[c.i]!;
    if (v > most) [best, most] = [c, v];
  }

  // The throw as it really leaves the hand; the brush sees the real stone on the real ice.
  const plan = best.p;
  const shot: Shot = {
    aim: round(clamp(plan.aim + gauss(rng) * rival.aim, -MAX_AIM, MAX_AIM), 4), d: round(slip(plan.d, gauss(rng), rival), 3), rot: plan.rot, seed,
  };
  return { shot, brush: sweepFor(state.stones, shot, team, ice, new Watcher(plan, rival, mind, rng, 15)), plan };
}

const slip = (d: number, by: number, r: Rival): number => clamp(d + (by * r.length * d) / TEE, MIN_D, MAX_D);

/** Plays the throw through and writes down what the brush does. */
function sweepFor(rest: readonly Rest[], shot: Shot, team: Team, ice: Ice, sweeper: Watcher): Sweeping {
  const slide = new Slide(rest, shot, team, ice);
  const log: Sweeping = [];
  let [w, l] = [0, 0];
  while (slide.moving && slide.ticks < 6000) {
    const [want, lean] = sweeper.decide(slide);
    if (want !== w || lean !== l) {
      log.push(slide.ticks, want, lean);
      [w, l] = [want, lean];
    }
    slide.tick(want, lean);
  }
  return log;
}
