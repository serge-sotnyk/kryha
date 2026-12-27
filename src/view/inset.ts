// The sheet from above, in the corner. The house is true to scale; the long
// way to it is squeezed, so that snow, black ice and logs fit in too.

import { HALF, HOG, R, RINGS, TEE, type Rest, type Team } from '../core/physics.ts';
import type { Pond } from '../core/pond.ts';
import { canvas, css, rgb, tint, type Ctx } from './canvas.ts';
import { PAINT } from './ground.ts';
import type { Light } from './look.ts';
import { TEAM } from './stones.ts';

export interface Box { x: number; y: number; w: number; h: number }

/** World metres: half of the width, the far edge, the place where squeezing starts, how much. */
const SIDE = HALF + 0.12;
const FAR = 20.7;
const BEND = 12.5;
const NEAR = 1;
const SQUEEZE = 0.36;
/** Squeezing begins softly, so that round things stay round at the bend. */
const squeezed = (u: number): number => SQUEEZE * u + (1 - SQUEEZE) * 1.4 * (1 - Math.exp(-u / 1.4));
const TALL = FAR - BEND + squeezed(BEND - NEAR);
/** Height of the picture for a width of 1. */
export const INSET_RATIO = TALL / (SIDE * 2);

export interface InsetView {
  stones: readonly Rest[];
  trail: readonly (readonly [number, number])[];
  aim: number | null;
  team: Team;
  counting: ReadonlySet<Rest> | null;
  spot: { x: number; y: number } | null;
  /** 0..1: things to notice breathe with it. */
  pulse: number;
  /** A stone that is not on the ice any more, but whose distance has to be beaten. */
  ghost?: Rest | null;
  /** Draw over what is there already. */
  over?: boolean;
}

export class Inset {
  private readonly base: HTMLCanvasElement;
  private readonly m: number;

  constructor(pond: Pond, light: Light, private readonly box: Box) {
    this.m = box.w / (SIDE * 2);
    const { m } = this;
    const [c, g] = canvas(box.w, box.h);
    const { ice } = pond;
    const X = (x: number): number => this.x(x) - box.x;
    const Y = (y: number): number => this.y(y) - box.y;
    rounded(g, 0, 0, c.width, c.height, m * 0.42);
    g.fillStyle = tint(light.ice, light.snow, 0.35);
    g.fill();
    g.save();
    g.clip();
    const poly = (pts: [number, number][], color: string): void => {
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))));
      g.closePath();
      g.fillStyle = color;
      g.fill();
    };
    for (const s of ice.black) poly([[-SIDE, s.y - s.k * SIDE - s.w], [SIDE, s.y + s.k * SIDE - s.w], [SIDE, s.y + s.k * SIDE + s.w], [-SIDE, s.y - s.k * SIDE + s.w]], tint('#23495c', light.ice, 0.12));
    [PAINT.outer, PAINT.white, PAINT.inner, PAINT.white].forEach((color, i) => {
      g.beginPath();
      g.arc(X(0), Y(TEE), RINGS[i]! * m, 0, 7);
      g.fillStyle = tint(color, light.ice, 0.06);
      g.fill();
    });
    g.fillStyle = 'rgba(24,58,76,0.3)';
    g.fillRect(X(-SIDE), Y(TEE), SIDE * 2 * m, Math.max(1, m * 0.04));
    g.fillRect(X(0), 0, Math.max(1, m * 0.04), c.height);
    g.fillStyle = PAINT.line;
    g.fillRect(0, Y(HOG), c.width, Math.max(2, m * 0.1));
    for (const s of ice.snow) {
      const pts = Array.from({ length: 30 }, (_, i): [number, number] => {
        const u = (i / 30) * Math.PI * 2;
        const q = 1 + 0.06 * Math.sin(u * 5 + s.x);
        return [s.x + Math.cos(u) * s.a * q, s.y + Math.sin(u) * s.b * q];
      });
      poly(pts.map(([x, y]) => [x, y - 0.12]), css(rgb(light.shadow), 0.22));
      poly(pts, '#ffffff');
    }
    for (const b of ice.blocks) {
      g.lineCap = 'round';
      const log = b.x !== b.x2;
      for (const [w, color] of [[b.r * 2 * m + 2, 'rgba(24,46,60,0.35)'], [b.r * 2 * m, log ? '#7a5636' : '#b98f4e']] as const) {
        g.beginPath();
        g.moveTo(X(b.x), Y(b.y));
        g.lineTo(X(b.x2) + 0.01, Y(b.y2));
        g.lineWidth = w;
        g.strokeStyle = color;
        g.stroke();
      }
    }
    if (ice.slope !== 0) {
      // Which way the ice leans: little arrows in rows.
      const to = Math.sign(ice.slope);
      const strong = Math.abs(ice.slope) > 0.0047 ? 3 : 2;
      g.strokeStyle = css(rgb(light.shadow), 0.42);
      g.lineWidth = Math.max(1.2, m * 0.075);
      g.lineCap = g.lineJoin = 'round';
      for (const y of [3.5, 6.5, 9.5]) {
        for (const x of [-1.25, 1.25]) {
          for (let i = 0; i < strong; i++) {
            const cx = X(x) + (i - (strong - 1) / 2) * m * 0.34;
            g.beginPath();
            g.moveTo(cx - to * m * 0.11, Y(y) - m * 0.2);
            g.lineTo(cx + to * m * 0.11, Y(y));
            g.lineTo(cx - to * m * 0.11, Y(y) + m * 0.2);
            g.stroke();
          }
        }
      }
    }
    g.restore();
    rounded(g, 0.75, 0.75, c.width - 1.5, c.height - 1.5, m * 0.42);
    g.lineWidth = 1.5;
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.stroke();
    this.base = c;
  }

  private x(x: number): number {
    return this.box.x + (x + SIDE) * this.m;
  }
  private y(y: number): number {
    const up = y >= BEND ? FAR - y : FAR - BEND + squeezed(BEND - y);
    return this.box.y + up * this.m;
  }

  draw(g: Ctx, o: InsetView): void {
    const { box, m } = this;
    if (!o.over) g.drawImage(this.base, box.x, box.y);
    if (o.ghost) {
      // Where the stone of the other side has stopped, and how near one has to come: the warm-up and the draw.
      g.save();
      rounded(g, box.x, box.y, box.w, box.h, m * 0.42);
      g.clip();
      const { x, y, team } = o.ghost;
      g.beginPath();
      g.arc(this.x(0), this.y(TEE), Math.max(2, Math.hypot(x, y - TEE) * m), 0, 7);
      g.setLineDash([m * 0.16, m * 0.13]);
      g.strokeStyle = 'rgba(18,48,62,0.8)';
      g.lineWidth = Math.max(1.2, m * 0.055);
      g.stroke();
      g.setLineDash([]);
      g.globalAlpha = 0.6;
      if (y < FAR) dot(g, this.x(x), this.y(y), Math.max(4.6, R * m * 1.12), team);
      g.restore();
    }
    if (o.trail.length > 1) {
      g.beginPath();
      let first = true;
      for (const [x, y] of o.trail) {
        if (y < NEAR || Math.abs(x) > SIDE || y > FAR) continue;
        if (first) g.moveTo(this.x(x), this.y(y));
        else g.lineTo(this.x(x), this.y(y));
        first = false;
      }
      g.strokeStyle = 'rgba(18,48,62,0.75)';
      g.lineWidth = Math.max(1.2, m * 0.07);
      g.stroke();
    }
    if (o.spot) {
      // A place to think of, from the hints: a ring that breathes.
      g.beginPath();
      g.arc(this.x(o.spot.x), this.y(o.spot.y), m * (0.34 + 0.06 * o.pulse), 0, 7);
      g.strokeStyle = 'rgba(18,48,62,0.9)';
      g.lineWidth = Math.max(1.5, m * 0.07);
      g.stroke();
    }
    for (const s of o.stones) {
      if (s.y < NEAR + 0.2 || s.y > FAR || Math.abs(s.x) > SIDE) continue;
      const x = this.x(s.x);
      const y = this.y(s.y);
      const r = Math.max(4.6, R * m * 1.12);
      dot(g, x, y, r, s.team, o.counting?.has(s) ? o.pulse : null);
    }
    if (o.aim !== null) {
      const x = this.x(Math.max(-SIDE + 0.15, Math.min(SIDE - 0.15, o.aim)));
      const y = this.y(TEE);
      const r = Math.max(5, m * 0.28);
      for (const [w, color] of [[4.5, 'rgba(255,255,255,0.9)'], [2, '#12303e']] as const) {
        g.beginPath();
        g.moveTo(x - r, y);
        g.lineTo(x + r, y);
        g.moveTo(x, y - r);
        g.lineTo(x, y + r);
        g.lineWidth = Math.max(w * 0.6, w * m * 0.045);
        g.strokeStyle = color;
        g.stroke();
      }
    }
  }
}

/** A stone seen from above: the colour, and the shape of the handle for those who do not see the colour. */
export function dot(g: Ctx, x: number, y: number, r: number, team: Team, glow: number | null = null): void {
  if (glow !== null) {
    g.beginPath();
    g.arc(x, y, r * (1.75 + 0.2 * glow), 0, 7);
    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.fill();
  }
  g.beginPath();
  g.arc(x, y, r * 1.18, 0, 7);
  g.fillStyle = 'rgba(255,255,255,0.8)';
  g.fill();
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fillStyle = '#3b464f';
  g.fill();
  g.beginPath();
  g.arc(x, y, r * 0.72, 0, 7);
  g.fillStyle = TEAM[team].main;
  g.fill();
  g.fillStyle = team === 0 ? '#5a3d00' : '#ffffff';
  if (team === 0) {
    g.beginPath();
    g.arc(x, y, r * 0.24, 0, 7);
    g.fill();
  } else g.fillRect(x - r * 0.52, y - r * 0.15, r * 1.04, r * 0.3);
}

/** roundRect came to browsers after Chrome 90. */
export function rounded(g: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const q = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + q, y);
  g.arcTo(x + w, y, x + w, y + h, q);
  g.arcTo(x + w, y + h, x, y + h, q);
  g.arcTo(x, y + h, x, y, q);
  g.arcTo(x, y, x + w, y, q);
  g.closePath();
}
