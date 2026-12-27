// The course of a match: whose turn it is, a person's or a rival's throw, a
// look at the house, the score between the ends, a repeat of the throw that
// decided. It draws nothing and stores nothing itself: see `Hooks`.

import type { BotThrow } from '../core/bot.ts';
import { lengthOf, pullOf, round, type Rest, type Rot, type Team } from '../core/physics.ts';
import type { Pond } from '../core/pond.ts';
import { flat, history, pondFor, shotOf, shotSeed, unflat, type MatchRecord } from '../core/record.ts';
import { inPlay, settle, standing, type News, type State } from '../core/rules.ts';
import { Lane, type LaneEvent } from './lane.ts';

/**
 * aim: a person chooses; think: a rival does; throw: the stone is on its way; look: where has it stopped;
 * summary: what the end has brought; over: the match is finished; replay: a throw is shown again.
 */
export type MatchPhase = 'aim' | 'think' | 'throw' | 'look' | 'summary' | 'over' | 'replay';

export interface Hooks {
  tell(e: LaneEvent): void;
  /** After every throw. */
  save(r: MatchRecord): void;
  /** The phase has changed. */
  changed(): void;
  choose(r: MatchRecord): Promise<BotThrow>;
}

/** Seconds: a look at the house, the score of an end (skipped with a press), a rival's aiming, pauses around a repeat. */
export const LOOK = 1.1;
export const SUMMARY = 3;
const AIMING = 0.75;
const BEFORE = 0.7;
const AFTER = 1.2;

interface Habit { aim: number; pull: number; rot: Rot }

export class Match {
  readonly pond: Pond;
  readonly lane: Lane;
  phase: MatchPhase = 'aim';
  states: State[];
  news: (News | null)[];
  /** What a rival is up to in the throw being made. */
  answer: BotThrow | null = null;
  /** The summary waits for a press as long as this is set. */
  hold = false;
  private left = 0;
  /** Seconds in this phase. */
  private spent = 0;
  private asked = 0;
  private back: 'summary' | 'over' = 'over';
  private again = -1;
  private readonly habits: [Habit, Habit];

  constructor(readonly record: MatchRecord, private readonly on: Hooks, habit: Habit = { aim: -0.6, pull: pullOf(18), rot: 1 }) {
    this.pond = pondFor(record);
    this.lane = new Lane(this.pond.ice, (e) => on.tell(e));
    this.habits = [{ ...habit }, { ...habit }];
    const past = history(record);
    this.states = past.states;
    this.news = past.news;
  }

  /** Begins, or goes on from where the record stops. */
  start(): void {
    if (this.state.phase === 'over') {
      this.lane.set(this.last, null);
      this.go('over');
    } else this.turn();
  }

  get state(): State {
    return this.states[this.states.length - 1]!;
  }
  /** What the score has to say now: after the last throw of an end that end stays, with its result. */
  get shown(): State {
    if (this.phase === 'replay') return this.states[this.again]!;
    if (!this.lastNews || this.phase === 'aim' || this.phase === 'think' || this.phase === 'throw') return this.state;
    const s = this.states[this.states.length - 2]!;
    return { ...s, shot: s.shot + 1, stones: this.last, score: this.state.score, ...(this.phase === 'over' ? { phase: 'over' } : {}) };
  }
  /** The first stone of a warm-up or a draw is off the ice, but its distance is to be beaten. */
  get ghost(): Rest | null {
    const s = this.state;
    if ((s.phase !== 'opening' && s.phase !== 'extra') || s.shot !== 1 || this.phase === 'look') return null;
    return this.last[0] ?? null;
  }
  get lastNews(): News | null {
    return this.news[this.news.length - 1] ?? null;
  }
  /** The stones as the last throw has left them. */
  private get last(): Rest[] {
    const t = this.record.throws[this.record.throws.length - 1];
    return t ? unflat(t.after) : [];
  }
  isBot(team: Team): boolean {
    return this.record.sides[team].kind === 'bot';
  }

  // ---- Turns ----

  private go(phase: MatchPhase): void {
    this.phase = phase;
    this.spent = 0;
    this.on.changed();
  }

  private turn(): void {
    const { state, lane } = this;
    lane.set(state.stones, state.turn);
    const bot = this.isBot(state.turn);
    Object.assign(lane, this.habits[state.turn]);
    if (bot && this.asked === 0) this.ask();
    this.go(bot ? 'think' : 'aim');
  }

  private ask(): void {
    const at = this.record.throws.length;
    this.asked = at + 1;
    this.answer = null;
    void this.on.choose(this.record).then((a) => {
      if (this.asked !== at + 1 || this.record.throws.length !== at) return;
      this.answer = a;
      if (this.phase === 'think') this.on.changed();
    });
  }

  /** A person lets the stone go. */
  launch(): void {
    if (this.phase !== 'aim') return;
    const { lane } = this;
    this.habits[lane.team] = { aim: lane.aim, pull: lane.pull, rot: lane.rot };
    lane.launch({ aim: round(lane.aim, 4), d: round(lengthOf(lane.pull), 3), rot: lane.rot, seed: shotSeed(this.record) });
    this.go('throw');
  }

  private settled(): void {
    const { lane, record } = this;
    const shot = lane.shot!;
    const rest = inPlay(lane.slide!.rest());
    record.throws.push({ aim: shot.aim, d: shot.d, rot: shot.rot, brush: lane.sweeping, after: flat(rest) });
    const next = settle(this.state, rest, record.seed, record.ends);
    this.states.push(next.state);
    this.news.push(next.news);
    this.on.save(record);
    this.left = LOOK;
    this.asked = 0;
    // The rival thinks while the stones are still being looked at.
    if (next.state.phase !== 'over' && this.isBot(next.state.turn)) this.ask();
    this.go('look');
  }

  /** Goes on from a pause at once. */
  skip(): void {
    if (this.phase === 'look' || this.phase === 'summary') {
      if (this.spent > 0.25) this.next();
    } else if (this.phase === 'replay' && this.spent > 0.25) this.endReplay();
  }

  private next(): void {
    if (this.phase === 'look' && this.lastNews) {
      this.left = SUMMARY;
      this.lane.set(this.last, null);
      this.go(this.state.phase === 'over' ? 'over' : 'summary');
      return;
    }
    this.hold = false;
    this.turn();
  }

  // ---- The throw that decided ----

  /** The throw that has changed the count most: of one end, or of the whole match. The later one, if there are equals. */
  decisive(end: number | null = null): number {
    let best = -1;
    let most = 0;
    this.record.throws.forEach((t, i) => {
      const s = this.states[i]!;
      if (s.phase === 'extra' && end === null && s.turn === this.state.winner) [best, most] = [i, 99];
      if (s.phase !== 'end' || (end !== null && s.end !== end)) return;
      const value = (stones: State['stones']): number => {
        const c = standing(stones);
        return c.team === null ? 0 : c.team === s.turn ? c.points : -c.points;
      };
      const swing = value(unflat(t.after)) - value(s.stones);
      if (swing > 0 && swing >= most) [best, most] = [i, swing];
    });
    return best;
  }

  /** Shows a throw again; after it everything is as it was. */
  replay(index: number): void {
    if (index < 0 || (this.phase !== 'summary' && this.phase !== 'over')) return;
    this.back = this.phase;
    this.again = index;
    const s = this.states[index]!;
    const shot = shotOf(this.record, index);
    this.lane.set(s.stones, s.turn);
    Object.assign(this.lane, { aim: shot.aim, pull: pullOf(shot.d), rot: shot.rot });
    this.left = AFTER;
    this.go('replay');
  }

  private endReplay(): void {
    this.lane.set(this.last, null);
    this.left = SUMMARY;
    this.go(this.back);
  }

  // ---- Every frame ----

  frame(dt: number): void {
    const { lane } = this;
    this.spent += dt;
    if (this.phase === 'think') this.frameThink(dt);
    else if (this.phase === 'replay') {
      if (lane.phase === 'aim') {
        lane.drawn = lane.pull * Math.min(1, this.spent / BEFORE);
        if (this.spent >= BEFORE) lane.launch(shotOf(this.record, this.again), this.record.throws[this.again]!.brush);
      } else if (lane.phase === 'still') {
        this.left -= dt;
        if (this.left <= 0) this.endReplay();
      } else lane.frame(dt);
    } else if (this.phase === 'throw') {
      lane.frame(dt);
      if (lane.phase === 'still') this.settled();
    } else if (this.phase === 'look' || (this.phase === 'summary' && !this.hold)) {
      this.left -= dt;
      if (this.left <= 0) this.next();
    }
  }

  /** The broom goes to where the rival wants to aim, and the band is drawn. */
  private frameThink(dt: number): void {
    const { lane, answer } = this;
    if (!answer) {
      this.spent = Math.min(this.spent, 0.2);
      return;
    }
    const { plan, shot } = answer;
    lane.rot = shot.rot;
    lane.aim += (plan.aim - lane.aim) * (1 - Math.exp(-dt * 7));
    lane.pull = pullOf(plan.d);
    const t = Math.max(0, Math.min(1, (this.spent - 0.3) / (AIMING - 0.1)));
    lane.drawn = Math.max(0, lane.pull) * t * t * (3 - 2 * t);
    if (this.spent < AIMING + 0.35) return;
    this.habits[lane.team] = { aim: plan.aim, pull: lane.pull, rot: shot.rot };
    lane.launch(shot, answer.brush);
    this.go('throw');
  }

  /** Nothing of this match may happen any more. */
  leave(): void {
    this.asked = -1;
  }
}
