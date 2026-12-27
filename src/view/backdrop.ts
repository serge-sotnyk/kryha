// The sky and the far shore, one wide picture for a match: a quiet Ukrainian
// winter behind the ice. It is pale on purpose, the game is in front of it.

import type { Look } from '../core/pond.ts';
import { createRng, mix } from '../core/rng.ts';
import type { Camera } from './camera.ts';
import { blend, canvas, css, noiseTile, rgb, tint, type Ctx } from './canvas.ts';
import type { Light } from './look.ts';

/** The picture is this much wider than the screen: the eye moves a little to the sides. */
const WIDE = 1.12;

/** A bare winter tree: branches that split into ever thinner twigs. */
function tree(g: Ctx, rng: () => number, x: number, y: number, size: number, kind: 'round' | 'tall', color: string, frost: string): void {
  g.lineCap = 'round';
  const grow = (px: number, py: number, a: number, len: number, w: number, deep: number): void => {
    const qx = px + Math.cos(a) * len;
    const qy = py + Math.sin(a) * len;
    g.beginPath();
    g.moveTo(px, py);
    g.lineTo(qx, qy);
    g.lineWidth = Math.max(0.35, w);
    g.strokeStyle = deep < 2 ? frost : color;
    g.stroke();
    if (deep === 0) return;
    const n = deep > 3 ? 3 : 2 + (rng() < 0.4 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const open = kind === 'tall' ? 0.34 : 0.62;
      const b = a + (rng() - 0.5) * 2 * open + (i - (n - 1) / 2) * (kind === 'tall' ? 0.18 : 0.42);
      // Branches turn back up towards the light.
      grow(qx, qy, b + (-Math.PI / 2 - b) * (kind === 'tall' ? 0.42 : 0.12), len * (0.66 + rng() * 0.2), w * 0.62, deep - 1);
    }
  };
  grow(x, y, -Math.PI / 2 + (rng() - 0.5) * 0.1, size * (kind === 'tall' ? 0.24 : 0.27), size * 0.034, 5);
}

function hut(g: Ctx, x: number, y: number, s: number, light: Light, flip: number): void {
  const t = (px: number, py: number): [number, number] => [x + px * s * flip, y - py * s];
  const poly = (color: string, ...pts: [number, number][]): void => {
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(...t(...p)) : g.moveTo(...t(...p))));
    g.closePath();
    g.fillStyle = color;
    g.fill();
  };
  const wall = tint('#f3ede0', light.far[2], 0.18);
  poly(wall, [-0.5, 0], [0.5, 0], [0.5, 0.42], [-0.5, 0.42]);
  poly(tint('#f3ede0', light.far[2], 0.42), [0.5, 0], [0.72, 0.04], [0.72, 0.42], [0.5, 0.42]);
  poly(tint('#b08a5a', light.far[2], 0.4), [-0.62, 0.38], [0.6, 0.38], [0.84, 0.4], [0.6, 0.84], [-0.42, 0.84]);
  poly(tint(light.snow, light.snowShade, 0.12), [-0.6, 0.44], [0.62, 0.44], [0.8, 0.45], [0.58, 0.9], [-0.4, 0.9]);
  poly(tint('#a9805c', light.far[2], 0.3), [-0.14, 0.8], [0.02, 0.8], [0.02, 1.06], [-0.14, 1.06]);
  poly(light.snow, [-0.17, 1.05], [0.05, 1.05], [0.03, 1.1], [-0.15, 1.1]);
  const pane = light.lamps ? '#ffd27a' : tint('#46606e', light.far[2], 0.25);
  for (const px of [-0.34, 0.1]) {
    poly(tint('#3f6f8c', light.far[2], 0.3), [px - 0.03, 0.13], [px + 0.19, 0.13], [px + 0.19, 0.34], [px - 0.03, 0.34]);
    poly(pane, [px, 0.155], [px + 0.16, 0.155], [px + 0.16, 0.315], [px, 0.315]);
  }
  poly(tint('#6d5136', light.far[2], 0.3), [-0.09, 0], [0.03, 0], [0.03, 0.3], [-0.09, 0.3]);
}

/** A well with a sweep, the crane of every village. */
function well(g: Ctx, x: number, y: number, s: number, color: string, flip: number): void {
  g.strokeStyle = g.fillStyle = color;
  const line = (w: number, ...p: [number, number][]): void => {
    g.beginPath();
    p.forEach(([a, b], i) => (i ? g.lineTo(x + a * s * flip, y - b * s) : g.moveTo(x + a * s * flip, y - b * s)));
    g.lineWidth = w * s;
    g.stroke();
  };
  line(0.05, [0, 0], [0, 0.95]);
  line(0.035, [-0.55, 0.5], [0.75, 1.38]);
  line(0.012, [0.75, 1.38], [0.75, 0.3]);
  line(0.12, [-0.5, 0.5], [-0.6, 0.46]);
  g.fillRect(x + (0.75 * flip - 0.15) * s, y - 0.26 * s, 0.3 * s, 0.26 * s);
}

function mill(g: Ctx, x: number, y: number, s: number, light: Light): void {
  const body = tint('#8c7a66', light.far[2], 0.5);
  const poly = (color: string, ...pts: [number, number][]): void => {
    g.beginPath();
    pts.forEach(([a, b], i) => (i ? g.lineTo(x + a * s, y - b * s) : g.moveTo(x + a * s, y - b * s)));
    g.closePath();
    g.fillStyle = color;
    g.fill();
  };
  poly(body, [-0.3, 0], [0.3, 0], [0.22, 0.85], [-0.22, 0.85]);
  poly(light.snow, [-0.28, 0.83], [0.28, 0.83], [0, 1.12]);
  g.strokeStyle = body;
  g.lineWidth = 0.03 * s;
  for (let i = 0; i < 4; i++) {
    const a = 0.5 + (i * Math.PI) / 2;
    const [cx, cy] = [Math.cos(a), Math.sin(a)];
    g.beginPath();
    g.moveTo(x, y - 0.78 * s);
    g.lineTo(x + cx * 0.72 * s, y - (0.78 + cy * 0.72) * s);
    g.stroke();
    poly(tint('#8c7a66', light.far[1], 0.6), [cx * 0.2, 0.78 + cy * 0.2], [cx * 0.7, 0.78 + cy * 0.7], [cx * 0.7 - cy * 0.14, 0.78 + cy * 0.7 + cx * 0.14], [cx * 0.2 - cy * 0.14, 0.78 + cy * 0.2 + cx * 0.14]);
  }
}

export class Backdrop {
  private readonly picture: HTMLCanvasElement;
  private readonly sheen: HTMLCanvasElement;
  private readonly puff: HTMLCanvasElement;
  /** The row of the horizon in the picture. */
  private readonly level: number;
  /** Chimneys, in the picture. */
  private readonly smoke: [number, number, number][] = [];

  constructor(look: Look, private readonly light: Light, cam: Camera) {
    const w = Math.ceil(cam.w * WIDE);
    this.level = Math.max(8, Math.ceil(cam.horizon));
    const [c, g] = canvas(w, this.level + 4);
    const rng = createRng(mix(look.seed, 3));
    const { level } = this;

    const sky = g.createLinearGradient(0, 0, 0, level);
    sky.addColorStop(0, light.sky[0]);
    sky.addColorStop(0.6, light.sky[1]);
    sky.addColorStop(1, light.sky[2]);
    g.fillStyle = sky;
    g.fillRect(0, 0, w, level + 4);

    // Long thin clouds: noise pulled wide.
    const cloud = noiseTile(48, rng, rgb(light.sky[2]), 0.8);
    g.globalAlpha = 0.3;
    g.drawImage(cloud, 0, 0, 24, 9, 0, -level * 0.1, w, level * 1.05);
    g.globalAlpha = 0.22;
    g.drawImage(cloud, 0, 20, 48, 14, 0, 0, w, level * 0.9);
    g.globalAlpha = 1;

    const sun = w * look.sun;
    const high = level * (look.time === 'day' ? 0.28 : 0.62);
    if (light.glow > 0) {
      const halo = (r: number, a: number): void => {
        const q = g.createRadialGradient(sun, high, 0, sun, high, r);
        q.addColorStop(0, css(rgb(light.sun), a * light.glow));
        q.addColorStop(0.3, css(rgb(light.sun), a * 0.35 * light.glow));
        q.addColorStop(1, css(rgb(light.sun), 0));
        g.fillStyle = q;
        g.fillRect(0, 0, w, level + 4);
      };
      halo(level * 2.2, 0.65);
      halo(level * 0.55, 0.9);
      g.fillStyle = css(rgb(light.sun), Math.min(1, light.glow * 1.1));
      g.beginPath();
      g.arc(sun, high, level * 0.085, 0, 7);
      g.fill();
    }

    // A metre at the distance of each layer; the sizes come from the lens, not from the screen.
    const [mFar, mMid, mNear] = [cam.f / 330, cam.f / 170, cam.f / 100];
    const ridge = (base: number, amp: number, p: number, color: string): void => {
      g.beginPath();
      g.moveTo(0, level + 4);
      for (let x = 0; x <= w + 8; x += 8) {
        const u = (x / cam.f) * 3 + p;
        g.lineTo(x, level - base - amp * (0.5 + 0.3 * Math.sin(u * 1.3) + 0.2 * Math.sin(u * 3.1 + p)));
      }
      g.lineTo(w, level + 4);
      g.fillStyle = color;
      g.fill();
    };
    const [p1, p2] = [rng() * 9, rng() * 9];
    const air = rgb(light.sky[2]);
    ridge(mFar * 6, mFar * 9, p1, css(blend(rgb(light.far[0]), air, 0.35)));
    // A strip of forest: many little crowns.
    const wood = (base: number, m: number, count: number, color: string, tall: number): void => {
      g.fillStyle = color;
      for (let i = 0; i < count; i++) {
        const x = rng() * w;
        const hgt = m * (6 + rng() * 6) * (0.6 + 0.4 * Math.sin((x / cam.f) * 5 + p1));
        g.beginPath();
        g.ellipse(x, level - base - hgt * 0.4, m * (1.4 + rng() * 1.6), Math.max(1, hgt * tall), 0, 0, 7);
        g.fill();
      }
    };
    wood(mFar * 3, mFar, Math.round(w / 5), css(blend(rgb(light.far[0]), air, 0.12)), 0.62);
    ridge(mFar * 2, mFar * 3, p2, tint(light.snow, light.far[0], 0.3));
    wood(0, mMid * 0.7, Math.round(w / 12), css(blend(rgb(light.far[1]), air, 0.3), 0.8), 0.5);

    // The village: trees, one or two huts, sometimes a well or a mill.
    ridge(mMid * 0.6, mMid * 1.4, p2 + 2, tint(light.snow, light.snowShade, 0.4));
    const frost = css(blend(rgb(light.far[1]), rgb(light.snow), 0.5), 0.8);
    const spots = Array.from({ length: 11 }, () => rng() * w);
    for (const [i, x] of spots.entries()) {
      tree(g, rng, x, level - mMid * 0.6, mMid * (7 + rng() * 6), i % 3 === 0 ? 'tall' : 'round', css(rgb(light.far[1]), 0.85), frost);
    }
    const s = mNear * 4.6;
    // Not under the numbers in the corners and not where the sun is.
    const home = look.sun < 0.5 ? 0.6 + rng() * 0.12 : 0.28 + rng() * 0.12;
    const flip = rng() < 0.5 ? -1 : 1;
    const base = level + 1;
    tree(g, rng, w * home + s * 1.2 * flip, base, s * 1.9, 'round', css(rgb(light.far[2]), 0.9), frost);
    hut(g, w * home, base, s, light, flip);
    this.smoke.push([w * home - 0.06 * s * flip, base - 1.1 * s, s]);
    if (rng() < 0.6) hut(g, w * home - s * 2.2 * flip, base, s * 0.72, light, -flip);
    const extra = rng();
    const place = w * home + s * (2.3 + rng()) * -flip * (rng() < 0.5 ? 1 : -1);
    if (extra < 0.4) well(g, place, base, s * 0.8, css(rgb(light.far[2])), flip);
    else if (extra < 0.7) mill(g, place, base, s * 1.5, light);
    for (let i = 0; i < 4; i++) {
      const x = (i + 0.2 + rng() * 0.6) * (w / 4);
      if (Math.abs(x - w * home) < s * 1.4) continue;
      tree(g, rng, x, base, mNear * (5 + rng() * 4), rng() < 0.4 ? 'tall' : 'round', css(rgb(light.far[2]), 0.9), frost);
    }

    // The air between: everything near the horizon is paler.
    const haze = g.createLinearGradient(0, level * 0.35, 0, level);
    haze.addColorStop(0, css(air, 0));
    haze.addColorStop(1, css(air, light.haze));
    g.fillStyle = haze;
    g.fillRect(0, 0, w, level + 4);
    this.picture = c;

    this.sheen = this.mirror(look, w);
    const [puff, pg] = canvas(48, 48);
    const q = pg.createRadialGradient(24, 24, 0, 24, 24, 24);
    const smoke = css(blend(rgb(light.snow), rgb(light.far[0]), 0.35), 0.5);
    q.addColorStop(0, smoke);
    q.addColorStop(1, css(blend(rgb(light.snow), rgb(light.far[0]), 0.35), 0));
    pg.fillStyle = q;
    pg.fillRect(0, 0, 48, 48);
    this.puff = puff;
  }

  /** The sky in the ice: strong far away, nothing at the feet; and the path of the sun. */
  private mirror(look: Look, w: number): HTMLCanvasElement {
    const { light } = this;
    const [c, g] = canvas(256, 256);
    const far = rgb(light.mirror);
    const down = g.createLinearGradient(0, 0, 0, 256);
    down.addColorStop(0, css(far, light.mirrorStrength));
    down.addColorStop(0.12, css(far, light.mirrorStrength * 0.55));
    down.addColorStop(0.4, css(far, light.mirrorStrength * 0.16));
    down.addColorStop(0.8, css(far, 0));
    g.fillStyle = down;
    g.fillRect(0, 0, 256, 256);
    if (light.glow > 0.2) {
      const x = ((w * look.sun - (w * (1 - 1 / WIDE)) / 2) / (w / WIDE)) * 256;
      g.save();
      g.translate(x, 0);
      g.scale(0.17, 1);
      const path = g.createRadialGradient(0, 20, 0, 0, 20, 230);
      path.addColorStop(0, css(rgb(light.sun), 0.55 * light.glow));
      path.addColorStop(0.45, css(rgb(light.sun), 0.2 * light.glow));
      path.addColorStop(1, css(rgb(light.sun), 0));
      g.fillStyle = path;
      g.fillRect(-1600, 0, 3200, 256);
      g.restore();
    }
    return c;
  }

  /** The sky and the plain snow; the ground is laid over it. */
  draw(g: Ctx, cam: Camera, t: number): void {
    const top = Math.round(cam.horizon);
    g.fillStyle = this.light.snow;
    g.fillRect(0, Math.max(0, top), cam.w, cam.hh);
    if (top <= -this.smokeTop()) return;
    const x = -(cam.w * (WIDE - 1)) / 2 - cam.x * cam.f * 0.01;
    g.drawImage(this.picture, x, top - this.level);
    for (const [sx, sy, s] of this.smoke) {
      for (let i = 0; i < 7; i++) {
        const u = (t * 0.045 + i / 7) % 1;
        const r = s * (0.1 + u * 0.5);
        g.globalAlpha = Math.min(1, u * 8) * (1 - u) * 0.9;
        g.drawImage(this.puff, x + sx + s * (u * u * 1.5 + Math.sin(u * 7 + i) * 0.05) - r, top - this.level + sy - s * u * 1.6 - r, r * 2, r * 2);
      }
    }
    g.globalAlpha = 1;
  }

  private smokeTop(): number {
    return 0;
  }

  drawSheen(g: Ctx, cam: Camera): void {
    const top = Math.max(0, Math.round(cam.horizon));
    // Looked at from above, the ice mirrors less.
    const high = Math.max(0, Math.min(1, (cam.h - 2.9) / 2.7));
    g.globalAlpha = 1 - high * 0.75;
    g.drawImage(this.sheen, -cam.x * cam.f * 0.01, top, cam.w, cam.hh - top);
    g.globalAlpha = 1;
  }
}
