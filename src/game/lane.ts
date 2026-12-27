// The sheet with its stones while somebody aims and while a stone slides:
// shared by matches, exercises and replays. It knows no screen; the scene
// draws it, the controls move it.

import { moving, PACE, pullOf, R, Slide, Sweeper, TEE, TICK, type Ice, type Rest, type Rot, type Shot, type Sweeping, type Team } from '../core/physics.ts';

/**
 * idle: nobody throws now; aim: a stone waits at the line; kick: the band carries it to the line;
 * slide: it is on its way; still: everything has stopped.
 */
export type LanePhase = 'idle' | 'aim' | 'kick' | 'slide' | 'still';

export type LaneEvent =
  | { type: 'launch'; power: number }
  | { type: 'hit'; speed: number }
  | { type: 'block'; speed: number }
  | { type: 'out' }
  | { type: 'stop' };

const KICK = 0.16;
/** How far back the band is drawn at full strength, metres. */
export const DRAWN = 1.1;

export class Lane {
  phase: LanePhase = 'idle';
  rest: Rest[] = [];
  team: Team = 0;
  aim = -0.6;
  pull = pullOf(18);
  rot: Rot = 1;
  /** How far the band is drawn now, 0..1: only for the eye. */
  drawn = 0;
  slide: Slide | null = null;
  /** The brush in the hand: effort 0..100, slant -100..100. */
  hand = { want: 0, lean: 0 };
  /** 2 while the viewer hurries a bot's throw. */
  haste = 1;
  /** The path of the stone, and the traces of the brush. */
  trail: [number, number][] = [];
  scratches: { x: number; y: number; tilt: number }[] = [];
  /** Seconds on the screen since the stone was let go. */
  since = 0;

  /** The throw that is being made or was made last. */
  shot: Shot | null = null;
  private script: Sweeper | null = null;
  private log: Sweeping = [];
  private kick = 0;
  private from: [number, number] = [0, 0];
  private spare = 0;
  private gone = false;

  constructor(public ice: Ice, private readonly tell: (e: LaneEvent) => void = () => undefined) {}

  /** Puts the stones and, if a team is given, its next stone at the line. */
  set(rest: readonly Rest[], team: Team | null): void {
    this.rest = rest.map((r) => ({ ...r }));
    this.slide = null;
    this.shot = null;
    this.script = null;
    this.trail = [];
    this.scratches = [];
    this.drawn = 0;
    this.hand = { want: 0, lean: 0 };
    this.haste = 1;
    this.phase = team === null ? 'idle' : 'aim';
    if (team !== null) this.team = team;
  }

  /** Lets the stone go. With a script the brush repeats what it says, otherwise it follows the hand. */
  launch(shot: Shot, script: Sweeping | null = null): void {
    this.from = [this.me.x, this.me.y];
    this.shot = shot;
    this.script = script ? new Sweeper(script) : null;
    this.log = [];
    this.kick = this.drawn > 0.02 ? KICK : 0;
    this.phase = 'kick';
    this.since = 0;
    this.spare = 0;
    this.gone = false;
    this.tell({ type: 'launch', power: pullOf(shot.d) });
  }

  /** The stone in play: at the line, on the band, or sliding (a little ahead of the last tick, so that it moves evenly). */
  get me(): { x: number; y: number; ang: number; out: boolean } {
    const s = this.slide?.me;
    if (s) return { x: s.x + s.vx * this.spare, y: s.y + s.vy * this.spare, ang: s.ang, out: s.out };
    if (this.phase === 'kick') {
      const k = Math.max(0, Math.min(1, 1 - this.kick / KICK)) ** 2;
      return { x: this.from[0] * (1 - k), y: this.from[1] * (1 - k), ang: 0, out: false };
    }
    return { x: this.drawn > 0 ? -this.aim * 0.2 * this.drawn : 0, y: -this.drawn * DRAWN, ang: 0, out: false };
  }

  /** The other stones as they are seen now. */
  get others(): readonly Rest[] {
    const s = this.slide;
    if (!s) return this.rest;
    return s.stones.filter((o) => o !== s.me && !o.out).map((o) => ({ x: o.x + o.vx * this.spare, y: o.y + o.vy * this.spare, ang: o.ang, team: o.team }));
  }

  get speed(): number {
    const s = this.slide?.me;
    return s && !s.out && this.phase === 'slide' ? Math.hypot(s.vx, s.vy) : 0;
  }

  /** What the brush did in the last throw. */
  get sweeping(): Sweeping {
    return [...this.log];
  }

  frame(dt: number): void {
    if (this.phase === 'kick') {
      this.kick -= dt;
      if (this.kick > 0) return;
      this.slide = new Slide(this.rest, this.shot!, this.team, this.ice);
      this.drawn = 0;
      this.phase = 'slide';
      return;
    }
    if (this.phase !== 'slide') return;
    const s = this.slide!;
    this.since += dt;
    this.spare += Math.min(dt, 0.12) * PACE * this.haste;
    while (this.spare >= TICK && this.phase === 'slide') {
      this.spare -= TICK;
      this.tick(s);
    }
  }

  private tick(s: Slide): void {
    if (this.script) {
      this.script.seek(s.ticks);
      this.hand = { want: this.script.want, lean: this.script.lean };
    }
    const n = this.log.length;
    if (n === 0 ? this.hand.want !== 0 || this.hand.lean !== 0 : this.log[n - 2] !== this.hand.want || this.log[n - 1] !== this.hand.lean) {
      this.log.push(s.ticks, this.hand.want, this.hand.lean);
    }
    s.tick(this.hand.want, this.hand.lean);
    if (s.hits.stone > 0.02) this.tell({ type: 'hit', speed: s.hits.stone });
    if (s.hits.block > 0.02) this.tell({ type: 'block', speed: s.hits.block });
    const { x, y, out } = s.me;
    if (out && !this.gone) {
      this.gone = true;
      this.tell({ type: 'out' });
    }
    if (!out) {
      const last = this.trail[this.trail.length - 1];
      if (!last || Math.hypot(last[0] - x, last[1] - y) > 0.24) this.trail.push([x, y]);
      const mark = this.scratches[this.scratches.length - 1];
      if (s.sweep > 0.2 && (!mark || y - mark.y > 0.14)) this.scratches.push({ x, y: y + R * 2.4, tilt: s.tilt });
    }
    if (!moving(s.stones) || s.ticks > 6000) {
      this.phase = 'still';
      this.spare = 0;
      this.hand = { want: 0, lean: 0 };
      this.tell({ type: 'stop' });
    }
  }

  /** Runs to the end at once: for tests and for a viewer who does not want to wait. */
  finish(): void {
    for (let i = 0; i < 20000 && (this.phase === 'kick' || this.phase === 'slide'); i++) this.frame(0.02);
  }
}

/** Distance of a stone from the middle of the house. */
export const fromTee = (s: { x: number; y: number }): number => Math.hypot(s.x, s.y - TEE);
