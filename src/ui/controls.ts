// Mouse, finger, keyboard and a TV remote, turned into the same few things:
// where the broom stands, how strong the pull is, the spin, and the brush.

import { lengthOf, MAX_AIM, MAX_D, MIN_D, pullOf, type Rot } from '../core/physics.ts';
import type { Lane } from '../game/lane.ts';

export interface Table {
  /** The lane on the screen. */
  lane(): Lane | null;
  /** The person chooses a throw now / may brush now / looks at somebody else's throw. */
  mayAim(): boolean;
  mayBrush(): boolean;
  watching(): boolean;
  launch(): void;
  /** Something of the choice has changed: the spin, the step of the remote, the band is drawn or let go. */
  changed(what: 'spin' | 'step' | 'pull' | 'cancel'): void;
  /** A press while there is nothing to do: skip a pause. */
  skip(): void;
}

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/** A pixel of the pull: metres of the broom; pixels of the full strength. */
const ASIDE = 0.012;
const FULL = 330;
/** A pull weaker than this is taken back. */
const TINY = 0.04;
/** The hand still flies after the throw: its first movements are not brushing. */
const CALM = 0.5;
/** Presses in the first moments of a turn were meant for the turn before. */
const EARLY = 250;

const LETTERS: Record<string, string> = { q: 'KeyQ', й: 'KeyQ', w: 'KeyW', ц: 'KeyW', e: 'KeyE', у: 'KeyE', m: 'KeyM', ь: 'KeyM' };
/** The key by its place, or by its letter where the browser does not say the place. */
export const keyOf = (e: KeyboardEvent): string => (e.code && e.code !== 'Unidentified' ? (e.code === 'NumpadEnter' ? 'Enter' : e.code) : (LETTERS[e.key.toLowerCase()] ?? (e.key === ' ' ? 'Space' : e.key)));

const ARROWS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];

export class Controls {
  /** The remote chooses the spin first, then the broom and the strength. */
  step: 'spin' | 'aim' = 'spin';
  pulling = false;
  private drag: { x: number; y: number; aim: number; pull: number; aim0: number; pull0: number; id: number } | null = null;
  /** Where every finger was: the way from one finger to another is not a movement. */
  private readonly last = new Map<number, { x: number; y: number }>();
  /** Movement since the last frame, and its shape: sums of squares, for the slant of the strokes. */
  private rub = 0;
  private sx = 0;
  private sy = 0;
  private sxy = 0;
  private readonly held = new Map<string, number>();
  /** Keys that were already down when the turn began. */
  private readonly stale = new Set<string>();
  private pressed = false; // a finger or a button is down while watching
  private since = 0;
  private wheelAt = 0;
  private fine = false;

  constructor(private readonly el: HTMLElement, private readonly table: Table, private readonly remote: boolean) {
    el.addEventListener('pointerdown', (e) => this.down(e));
    el.addEventListener('pointermove', (e) => this.move(e));
    el.addEventListener('pointerup', (e) => this.up(e));
    el.addEventListener('pointercancel', (e) => {
      this.pressed = false;
      this.last.delete(e.pointerId);
      if (this.drag?.id === e.pointerId) this.cancel();
    });
    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (this.free()) this.spin(((this.lane!.rot + 2) % 3) - 1 as Rot);
    });
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (e.timeStamp - this.wheelAt < 250 || !this.free()) return;
      this.wheelAt = e.timeStamp;
      this.spin(clamp(this.lane!.rot + (e.deltaY > 0 ? 1 : -1), -1, 1) as Rot);
    }, { passive: false });
    window.addEventListener('keyup', (e) => {
      const k = keyOf(e);
      this.held.delete(k);
      this.stale.delete(k);
      this.fine = e.shiftKey;
    });
    window.addEventListener('blur', () => {
      this.held.clear();
      this.stale.clear();
      this.pressed = false;
      this.cancel();
    });
  }

  private get lane(): Lane | null {
    return this.table.lane();
  }

  private free(): boolean {
    return this.table.mayAim() && this.lane?.phase === 'aim';
  }

  /** A new throw is to be chosen. */
  begin(): void {
    this.step = this.remote ? 'spin' : 'aim';
    this.since = performance.now();
    for (const k of this.held.keys()) this.stale.add(k);
    this.pressed = false;
    this.cancel();
  }

  spin(rot: Rot): void {
    if (!this.free() || this.lane!.rot === rot) return;
    this.lane!.rot = rot;
    this.table.changed('spin');
  }

  // ---- Mouse and finger ----

  private down(e: PointerEvent): void {
    this.last.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (e.button === 2) return;
    if (this.table.watching()) {
      this.pressed = true;
      this.el.setPointerCapture(e.pointerId);
    } else if (this.free() && !this.drag) {
      const lane = this.lane!;
      this.el.setPointerCapture(e.pointerId);
      this.drag = { x: e.clientX, y: e.clientY, aim: 0, pull: 0, aim0: lane.aim, pull0: lane.pull, id: e.pointerId };
      this.pulling = true;
      this.step = 'aim';
      this.table.changed('pull');
    } else if (!this.table.mayBrush()) this.table.skip();
  }

  private move(e: PointerEvent): void {
    const last = this.last.get(e.pointerId) ?? { x: e.clientX, y: e.clientY };
    const mx = e.clientX - last.x;
    const my = e.clientY - last.y;
    this.last.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.table.mayBrush() && this.lane?.phase === 'slide') {
      this.rub += Math.hypot(mx, my);
      this.sx += mx * mx;
      this.sy += my * my;
      this.sxy += mx * my;
      return;
    }
    const { drag } = this;
    if (!drag || drag.id !== e.pointerId) return;
    const k = e.shiftKey ? 1 / 3 : 1;
    drag.aim = clamp(drag.aim - (e.clientX - drag.x) * ASIDE * k, -MAX_AIM, MAX_AIM);
    drag.pull = clamp(drag.pull + ((e.clientY - drag.y) / FULL) * k, 0, 1);
    drag.x = e.clientX;
    drag.y = e.clientY;
    const lane = this.lane!;
    lane.aim = drag.aim;
    lane.pull = lane.drawn = drag.pull;
  }

  private up(e: PointerEvent): void {
    this.pressed = false;
    if (e.pointerType !== 'mouse') this.last.delete(e.pointerId);
    if (!this.drag || this.drag.id !== e.pointerId) return;
    if (this.drag.pull <= TINY) {
      this.cancel();
      return;
    }
    this.go();
  }

  /** Lets the band go back without a throw. True if it was drawn. */
  cancel(): boolean {
    const { drag } = this;
    if (!drag) return false;
    this.drag = null;
    this.pulling = false;
    const lane = this.lane;
    if (lane) {
      lane.aim = drag.aim0;
      lane.pull = drag.pull0;
      lane.drawn = 0;
    }
    this.table.changed('cancel');
    return true;
  }

  private go(): void {
    this.drag = null;
    this.pulling = false;
    this.rub = this.sx = this.sy = this.sxy = 0;
    this.table.launch();
  }

  // ---- Keys ----

  /** True if the key belongs to the game (the page must not use it). */
  key(e: KeyboardEvent): boolean {
    const k = keyOf(e);
    const first = !this.held.has(k);
    if (first) this.held.set(k, performance.now());
    this.fine = e.shiftKey;
    const known = ARROWS.includes(k) || k === 'Enter' || k === 'Space';
    if (this.table.mayBrush() && this.lane?.phase !== 'aim') return known;
    if (this.stale.has(k)) return known;
    if (k === 'KeyQ') this.spin(-1);
    else if (k === 'KeyW') this.spin(0);
    else if (k === 'KeyE') this.spin(1);
    if (!known) return false;
    if (!this.free()) {
      if (first && !this.table.watching() && (k === 'Enter' || k === 'Space')) this.table.skip();
      return true;
    }
    if (e.repeat || !first) return true;
    if (k === 'Enter' || k === 'Space') {
      if (performance.now() - this.since < EARLY) return true;
      if (this.step === 'spin') {
        this.step = 'aim';
        this.table.changed('step');
      } else {
        // The band is drawn back in a blink, so that the throw looks the same as by hand.
        this.lane!.drawn = this.lane!.pull;
        this.go();
      }
    } else if (this.step === 'spin') {
      if (k === 'ArrowLeft' || k === 'ArrowRight') this.spin(clamp(this.lane!.rot + (k === 'ArrowLeft' ? -1 : 1), -1, 1) as Rot);
      else if (k === 'ArrowUp') {
        this.step = 'aim';
        this.table.changed('step');
      }
    } else this.nudge(k, this.remote ? 0.5 : 1);
    return true;
  }

  /** "Back": from the second step of the remote to the first one. True if it was used. */
  back(): boolean {
    if (this.cancel()) return true;
    if (!this.remote || !this.free() || this.step === 'spin') return false;
    this.step = 'spin';
    this.table.changed('step');
    return true;
  }

  /** The smallest step is 2 cm and 1%, with Shift a quarter of that. */
  private nudge(k: string, times: number): void {
    const lane = this.lane!;
    const f = times * (this.fine ? 0.25 : 1);
    if (k === 'ArrowLeft') lane.aim = clamp(lane.aim - 0.02 * f, -MAX_AIM, MAX_AIM);
    if (k === 'ArrowRight') lane.aim = clamp(lane.aim + 0.02 * f, -MAX_AIM, MAX_AIM);
    if (k === 'ArrowUp') lane.pull = clamp(lane.pull + 0.01 * f, 0, 1);
    if (k === 'ArrowDown') lane.pull = clamp(lane.pull - 0.01 * f, 0, 1);
  }

  // ---- Every frame ----

  frame(dt: number): void {
    const lane = this.lane;
    if (!lane) return;
    const now = performance.now();
    lane.haste = this.table.watching() && (this.pressed || this.held.has('Enter') || this.held.has('Space')) ? 2 : 1;
    if (this.free() && this.step === 'aim' && !this.drag) {
      // A held arrow speeds up smoothly.
      for (const [k, at] of this.held) {
        const t = (now - at) / 1000 - 0.32;
        if (t > 0 && ARROWS.includes(k) && !this.stale.has(k)) this.nudge(k, Math.min(70, 14 + t * 34) * dt);
      }
    }
    if (lane.phase !== 'slide' || !this.table.mayBrush()) return;
    const keys = ['ArrowUp', 'ArrowLeft', 'ArrowRight', 'Enter', 'Space'].filter((k) => this.held.has(k));
    if (lane.since < CALM) this.rub = this.sx = this.sy = this.sxy = 0;
    const E = this.sx + this.sy;
    const m = E > 200 ? (-2 * this.sxy) / E : 0;
    const fade = Math.exp(-dt * 5);
    this.sx *= fade;
    this.sy *= fade;
    this.sxy *= fade;
    if (keys.length > 0) lane.hand = { want: 90, lean: (this.held.has('ArrowRight') ? 100 : 0) - (this.held.has('ArrowLeft') ? 100 : 0) };
    else {
      const effort = clamp((this.rub / dt - 150) / 1100, 0, 1);
      const lean = Math.sign(m) * clamp((Math.abs(m) - 0.5) / 0.4, 0, 1);
      lane.hand = { want: Math.round(effort * 10) * 10, lean: effort > 0 ? Math.round(lean * 5) * 20 + 0 : lane.hand.lean };
    }
    this.rub = 0;
  }
}

/** The length of a pull, kept inside of what the bots may use too. */
export const lengthFor = (pull: number): number => clamp(lengthOf(pull), MIN_D, MAX_D);
export { pullOf };
