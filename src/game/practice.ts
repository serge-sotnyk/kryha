// Exercises on even ice: one throw at a time, a goal, and a word about how it
// went. They are also the lesson for the first visit.

import { HOG, R, RINGS, TEE, type Ice, type Rest } from '../core/physics.ts';
import { FLAT } from '../core/physics.ts';
import { evenPond, type Pond } from '../core/pond.ts';
import { fromTee, Lane, type LaneEvent } from './lane.ts';

export type TaskId = 'draw' | 'guard' | 'hit' | 'snow' | 'slant';
export type ReportId =
  | 'out' | 'short' | 'centre' | 'good' | 'near'
  | 'hidden' | 'touched' | 'open' | 'past'
  | 'cleared' | 'bothGone' | 'stays'
  | 'steered' | 'notSteered' | 'missedSpot';

export interface Task {
  id: TaskId;
  stones: [number, number][];
  snow?: { x: number; y: number; a: number; b: number };
  /** A place to come to. */
  spot?: { x: number; y: number };
}

export const TASKS: readonly Task[] = [
  { id: 'draw', stones: [] },
  { id: 'guard', stones: [[0, 14.6]] },
  { id: 'hit', stones: [[0.25, 18.3]] },
  { id: 'snow', stones: [], snow: { x: 0.1, y: 12, a: 1.05, b: 1.5 } },
  { id: 'slant', stones: [[0, 15.2]], spot: { x: 0.95, y: 17.6 } },
];

export interface Report {
  id: ReportId;
  ok: boolean;
  /** Metres to the middle of the house. */
  distance: number;
}

export function judge(task: Task, me: { x: number; y: number; out: boolean }, others: readonly { x: number; y: number }[], slanted: number): Report {
  const distance = fromTee(me);
  const inside = distance < RINGS[0] + R;
  const say = (id: ReportId, ok = false): Report => ({ id, ok, distance });
  const foe = others[0];
  if (task.id === 'hit') {
    const gone = !foe || fromTee(foe) > RINGS[0] + R;
    if (gone && !me.out && inside) return say('cleared', true);
    return say(gone ? 'bothGone' : me.out ? 'out' : me.y < HOG ? 'short' : 'stays');
  }
  if (me.out) return say('out');
  if (me.y < HOG) return say('short');
  if (task.id === 'guard') {
    const [gx, gy] = task.stones[0]!;
    if (!foe || Math.hypot(foe.x - gx, foe.y - gy) > 0.05) return say('touched');
    if (!inside) return say('past');
    return Math.abs(foe.x - me.x) < 0.36 && me.y > foe.y ? say('hidden', true) : say('open');
  }
  if (task.id === 'slant') {
    const { x, y } = task.spot!;
    const there = Math.hypot(me.x - x, me.y - y) < 0.65;
    return there ? (slanted > 0.12 ? say('steered', true) : say('notSteered')) : say('missedSpot');
  }
  return distance < R ? say('centre', true) : distance < RINGS[2] ? say('good', true) : say('near');
}

export class Practice {
  readonly pond: Pond;
  readonly lane: Lane;
  report: Report | null = null;
  tries = 0;
  /** Share of the brush's strength that went into slanted strokes. */
  private slanted = 0;

  constructor(readonly index: number, tell: (e: LaneEvent) => void, from?: Lane) {
    const { snow } = this.task;
    const ice: Ice = snow ? { ...FLAT, snow: [snow] } : FLAT;
    this.pond = { ...evenPond(1), ice, features: snow ? ['snow'] : [] };
    this.lane = new Lane(ice, tell);
    if (from) Object.assign(this.lane, { aim: from.aim, pull: from.pull, rot: from.rot });
    this.rack();
  }

  get task(): Task {
    return TASKS[this.index]!;
  }

  rack(): void {
    const stones: Rest[] = this.task.stones.map(([x, y]) => ({ x, y, team: 1, ang: 0.4 }));
    this.lane.set(stones, 0);
    this.report = null;
    this.slanted = 0;
  }

  frame(dt: number): void {
    const before = this.lane.slide?.stamina ?? 1;
    this.lane.frame(dt);
    const slide = this.lane.slide;
    if (slide) this.slanted += (before - slide.stamina) * Math.abs(slide.tilt);
    if (this.lane.phase === 'still' && !this.report && slide) {
      this.tries++;
      this.report = judge(this.task, slide.me, slide.stones.filter((s) => s !== slide.me && !s.out), this.slanted);
    }
  }
}

export { TEE };
