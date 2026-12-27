// The eye behind the stone: it follows the throw and rises over the house.
// The camera never turns aside or rolls, so every row of the screen is one
// line across the ice; the ground is drawn row by row thanks to that.

import { TEE } from '../core/physics.ts';

export interface Point { x: number; y: number; /** Pixels in a metre at that place. */ k: number }

const mixed = (a: number, b: number, t: number): number => a + (b - a) * t;

export class Camera {
  x = 0;
  y = -5.6;
  /** Height over the ice, and how far ahead it looks. */
  h = 2.9;
  l = 13.4;
  /** The canvas and its focal length, in its own pixels. */
  w = 1;
  hh = 1;
  f = 1;
  private cos = 1;
  private sin = 0;
  private cy = 0;
  /** The row of the horizon; negative when it is above the screen. */
  horizon = 0;

  resize(w: number, h: number): void {
    this.w = w;
    this.hh = h;
    this.f = Math.min(h * 1.05, w * 1.5);
    this.cy = h * 0.41;
    this.turn();
  }

  private turn(): void {
    const a = Math.atan2(this.h, this.l);
    this.cos = Math.cos(a);
    this.sin = Math.sin(a);
    this.horizon = this.cy - (this.f * this.sin) / this.cos;
  }

  /** Where the eye wants to be: at rest behind the line, or following a stone at (x, y), `aside` metres off. */
  follow(at: { x: number; y: number } | null, dt: number, jump = false, aside = { x: 0, y: 0 }): void {
    const y = at ? at.y : 0;
    const k = Math.max(0, Math.min(1, (y - 7) / 9));
    const e = k * k * (3 - 2 * k);
    const q = jump ? 1 : 1 - Math.exp(-dt * (at ? 7 : 6));
    this.x = mixed(this.x, (at ? at.x * 0.7 * (1 - e * 0.4) : 0) + aside.x, q);
    this.y = mixed(this.y, Math.min(y, TEE) - 5.6 + e * 1.4 + aside.y, q);
    this.h = mixed(this.h, 2.9 + e * 2.7, q);
    this.l = mixed(this.l, mixed(13.4, 4.8, e), q);
    this.turn();
  }

  project(x: number, y: number, z = 0): Point {
    const dy = Math.max(y - this.y, 0.3);
    const dz = z - this.h;
    const d = Math.max(0.2, dy * this.cos - dz * this.sin);
    const k = this.f / d;
    return { x: this.w / 2 + (x - this.x) * k, y: this.cy - (dy * this.sin + dz * this.cos) * k, k };
  }

  /** The line across the ice seen at a row of the screen (below the horizon): its y and the scale there. */
  ground(row: number): { y: number; k: number } {
    const v = (row - this.cy) / this.f;
    const dy = (this.h * (this.cos - v * this.sin)) / (this.sin + v * this.cos);
    return { y: this.y + dy, k: this.f / (dy * this.cos + this.h * this.sin) };
  }

  /** The angle at which a place on the ice is seen, from the ice up. */
  elevation(y: number): number {
    return Math.atan2(this.h, Math.max(0.3, y - this.y));
  }
}
