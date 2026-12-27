// Reeds along the banks: a few clumps drawn once and placed many times.

import type { Look } from '../core/pond.ts';
import { createRng, mix } from '../core/rng.ts';
import type { Camera } from './camera.ts';
import { canvas, css, rgb, tint, type Ctx } from './canvas.ts';
import { shore } from './ground.ts';
import type { Light } from './look.ts';

/** A clump's picture: metres wide and high. */
const W = 2.1;
const H = 2;
const KINDS = 7;

interface Clump { x: number; y: number; size: number; kind: number; flip: boolean }

function clump(ppm: number, light: Light, rng: () => number): HTMLCanvasElement {
  const [c, g] = canvas(W * ppm, H * ppm);
  g.lineCap = 'round';
  const base = c.height - ppm * 0.08;
  const [pale, dark] = light.reed;
  const wind = 0.12 + rng() * 0.16;
  const stems = Array.from({ length: 15 }, () => ({ x: W / 2 + (rng() - 0.5) * 0.75 - 0.12, h: 0.7 + rng() * 1.05, lean: wind + (rng() - 0.5) * 0.28, back: rng() })).sort((a, b) => b.back - a.back);
  // Their shade on the snow and ice.
  g.save();
  g.translate(c.width / 2, base);
  g.scale(1, 0.16);
  const shade = g.createRadialGradient(0, 0, 0, 0, 0, ppm * 0.6);
  shade.addColorStop(0, css(rgb(light.shadow), 0.3));
  shade.addColorStop(1, css(rgb(light.shadow), 0));
  g.fillStyle = shade;
  g.fillRect(-ppm, -ppm, ppm * 2, ppm * 2);
  g.restore();
  for (const s of stems) {
    const color = tint(pale, dark, 0.15 + s.back * 0.75);
    const at = (u: number): [number, number] => [(s.x + s.lean * u * u * s.h) * ppm, base - u * s.h * ppm];
    const [x0, y0] = at(0);
    const [x1, y1] = at(1);
    const [mx, my] = [s.x * ppm + s.lean * 0.12 * s.h * ppm, base - s.h * 0.55 * ppm];
    g.strokeStyle = color;
    g.lineWidth = Math.max(0.8, ppm * 0.011);
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo(mx, my, x1, y1);
    g.stroke();
    // Long dry leaves, all blown to one side.
    for (let i = 0; i < 3; i++) {
      const [lx, ly] = at(0.25 + rng() * 0.5);
      const len = (0.2 + rng() * 0.28) * ppm;
      g.lineWidth = Math.max(0.7, ppm * (0.007 + rng() * 0.009));
      g.strokeStyle = tint(pale, dark, rng() * 0.8);
      g.beginPath();
      g.moveTo(lx, ly);
      g.quadraticCurveTo(lx + len * 0.55, ly - len * 0.55, lx + len, ly + len * (0.05 + rng() * 0.4));
      g.stroke();
    }
    // The plume: a drooping brush of thin hairs, touched by frost.
    if (s.h < 0.95) continue;
    const droop = 0.05 + rng() * 0.07;
    for (let i = 0; i < 46; i++) {
      const u = rng();
      const px = x1 + (s.lean * 0.1 + droop * u * u) * ppm;
      const py = y1 + (0.05 - 0.24 * u + droop * 0.5 * u * u) * ppm;
      const len = (0.085 * Math.sin(Math.PI * (0.18 + 0.74 * u))) * ppm * (0.6 + rng() * 0.6);
      g.lineWidth = Math.max(0.6, ppm * 0.007);
      g.strokeStyle = rng() < 0.3 ? css(rgb(light.snow), 0.75) : tint('#ab8f74', dark, rng() * 0.7);
      g.beginPath();
      g.moveTo(px, py);
      g.quadraticCurveTo(px + len * 0.7, py - len * 0.35, px + len * (1 + rng() * 0.3), py + len * (0.1 + rng() * 0.7));
      g.stroke();
    }
  }
  // Snow around the roots.
  for (let i = 0; i < 26; i++) {
    const u = rng() * 2 - 1;
    g.fillStyle = css(rgb(i % 3 ? light.snow : light.snowShade), 0.75);
    g.beginPath();
    g.ellipse((W / 2 - 0.12 + u * 0.42) * ppm, base + ppm * (0.035 - 0.03 * (1 - u * u) * rng()), ppm * (0.03 + rng() * 0.06), ppm * (0.012 + rng() * 0.02), 0, 0, 7);
    g.fill();
  }
  return c;
}

export class Plants {
  private readonly pictures: HTMLCanvasElement[];
  private readonly clumps: Clump[] = [];

  constructor(look: Look, light: Light, ppm: number, blocks: readonly { x: number; y: number; x2: number; r: number }[]) {
    const rng = createRng(mix(look.seed, 4));
    this.pictures = Array.from({ length: KINDS }, () => clump(ppm, light, rng));
    for (let i = 0; i < 30; i++) {
      const side = i % 2 ? 1 : -1;
      const y = -0.6 + rng() * 24.5;
      this.clumps.push({ x: side * (shore(look.seed, side, y) + 0.1 + rng() * 0.75), y, size: 0.62 + rng() * 0.5, kind: Math.floor(rng() * KINDS), flip: side < 0 });
    }
    for (const b of blocks) if (b.x === b.x2) for (let i = 0; i < 2; i++) this.clumps.push({ x: b.x + (i - 0.5) * b.r * 0.7, y: b.y + (i - 0.5) * 0.12, size: 0.34 + rng() * 0.1, kind: i, flip: i > 0 });
    this.clumps.sort((a, b) => b.y - a.y);
  }

  /** The clumps between two distances, from far to near. */
  draw(g: Ctx, cam: Camera, from: number, to: number, t: number): void {
    for (const c of this.clumps) {
      if (c.y > from || c.y <= to || c.y - cam.y < 1.1) continue;
      const p = cam.project(c.x, c.y);
      const w = W * c.size * p.k;
      const h = H * c.size * p.k;
      if (p.x + w < 0 || p.x - w > cam.w || p.y < 0) continue;
      // They nod a little: the picture leans, its foot stays.
      const lean = Math.sin(t * 0.9 + c.x * 3 + c.y) * 0.018;
      g.setTransform(c.flip ? -1 : 1, 0, -lean, 1, p.x, p.y);
      g.drawImage(this.pictures[c.kind]!, -w / 2, -h * 0.96, w, h);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
}
