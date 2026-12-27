// The ice, the markings and the banks: painted once, seen from above, and
// then laid on the screen row by row. The camera never rolls, so a row of the
// screen is a line across the ice and only its scale changes.

import { BACK, HALF, HOG, RINGS, TEE, type Ice } from '../core/physics.ts';
import type { Pond } from '../core/pond.ts';
import { createRng, mix } from '../core/rng.ts';
import type { Camera } from './camera.ts';
import { blend, canvas, css, halves, lay, noiseTile, rgb, tint, type Ctx } from './canvas.ts';
import type { Light } from './look.ts';

/** The painted part of the world, metres. */
const X0 = -6;
const X1 = 6;
const Y0 = -4;
const Y1 = 27.5;
/** The house has a finer picture of its own. */
const HOUSE = RINGS[0] + 0.12;

/** Laundry blue, as on the walls of village houses: both the yellow and the beet-red stones stand out on it. */
export const PAINT = { outer: '#2f66a3', white: '#f8f6f0', inner: '#2a5790', line: '#a8304f' } as const;

interface Sheet { levels: HTMLCanvasElement[]; ppm: number }

/** The distance of the bank from the centre line. */
export function shore(seed: number, side: number, y: number): number {
  const p = (seed % 97) * 0.13 + side * 1.7;
  return 3.55 + 0.4 * Math.sin(y * 0.52 + p) + 0.22 * Math.sin(y * 1.31 + p * 2.3) + 0.08 * Math.sin(y * 3.1 + p * 3.7);
}

function outline(seed: number): [number, number][] {
  const pts: [number, number][] = [];
  const end = 23.4;
  for (let y = Y0 - 1; y <= end; y += 0.3) pts.push([-shore(seed, -1, y), y]);
  const [l, r] = [shore(seed, -1, end), shore(seed, 1, end)];
  for (let a = 1; a < 12; a++) {
    const t = Math.PI * (1 - a / 12);
    const w = Math.cos(t) < 0 ? l : r;
    pts.push([Math.cos(t) * w, end + Math.sin(t) * (2.1 + 0.2 * Math.sin(a * 2.1 + seed))]);
  }
  for (let y = end; y >= Y0 - 1; y -= 0.3) pts.push([shore(seed, 1, y), y]);
  return pts;
}

const trace = (g: Ctx, pts: readonly (readonly [number, number])[], close = true): void => {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  if (close) g.closePath();
};

/** An uneven blob of snow. */
const blob = (x: number, y: number, a: number, b: number, k: number, wave: number): [number, number][] =>
  Array.from({ length: 48 }, (_, i) => {
    const u = (i / 48) * Math.PI * 2;
    const q = k * (1 + 0.055 * Math.sin(u * 5 + wave) + 0.035 * Math.sin(u * 9 + wave * 2) + 0.02 * Math.sin(u * 17 + wave));
    return [x + Math.cos(u) * a * q, y + Math.sin(u) * b * q];
  });

export class Ground {
  private readonly ice: Sheet;
  private readonly house: Sheet;

  /** `ppm`: pixels in a metre of the picture. */
  constructor(pond: Pond, private readonly light: Light, ppm: number) {
    this.ice = { ppm, levels: halves(this.paint(pond, ppm), 3) };
    const fine = Math.min(420, ppm * 2.4);
    this.house = { ppm: fine, levels: halves(paintHouse(fine, light, pond.look.seed), 4) };
  }

  private paint({ ice, look }: Pond, ppm: number): HTMLCanvasElement {
    const { light } = this;
    const [c, g] = canvas((X1 - X0) * ppm, (Y1 - Y0) * ppm);
    const rng = createRng(mix(look.seed, 1));
    const world = (): void => g.setTransform(ppm, 0, 0, -ppm, -X0 * ppm, Y1 * ppm);
    const screen = (): void => g.setTransform(1, 0, 0, 1, 0, 0);
    const [snow, shade, deep, pale] = [rgb(light.snow), rgb(light.snowShade), rgb(light.iceDeep), rgb(light.ice)];
    const white = noiseTile(64, rng, [255, 255, 255], 0.9);
    const dark = noiseTile(64, rng, deep, 0.9);
    const blue = noiseTile(64, rng, shade, 1);

    // Snow with shallow drifts.
    g.fillStyle = light.snow;
    g.fillRect(0, 0, c.width, c.height);
    lay(g, blue, c.width, c.height, ppm * 0.9, ppm * 0.35, 0.5, rng(), rng());
    lay(g, blue, c.width, c.height, ppm * 0.2, ppm * 0.1, 0.25, rng(), rng());

    // The bank: a soft step down to the ice.
    const edge = outline(look.seed);
    world();
    g.lineJoin = 'round';
    for (let i = 0; i < 12; i++) {
      trace(g, edge);
      g.lineWidth = 0.75 - i * 0.055;
      g.strokeStyle = css(blend(shade, deep, 0.22), 0.075);
      g.stroke();
    }

    // The ice itself.
    g.save();
    trace(g, edge);
    g.clip();
    const base = g.createLinearGradient(0, Y0, 0, 24);
    base.addColorStop(0, css(blend(deep, pale, 0.18)));
    base.addColorStop(0.55, css(blend(deep, pale, 0.5)));
    base.addColorStop(1, css(blend(deep, pale, 0.85)));
    g.fillStyle = base;
    g.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
    screen();
    lay(g, dark, c.width, c.height, ppm * 0.75, ppm * 1.1, 0.55, rng(), rng());
    lay(g, white, c.width, c.height, ppm * 0.5, ppm * 0.8, 0.24, rng(), rng());
    lay(g, white, c.width, c.height, ppm * 0.09, ppm * 0.16, 0.14, rng(), rng());
    world();
    // Frost and blown snow thin out from the bank.
    for (let i = 0; i < 26; i++) {
      trace(g, edge);
      g.lineWidth = 1.7 * (1 - i / 26) ** 1.3 + 0.05;
      g.strokeStyle = css(snow, 0.05);
      g.stroke();
    }
    screen();
    lay(g, white, c.width, c.height, ppm * 0.22, ppm * 0.3, 0.12, rng(), rng());
    world();
    this.strips(g, ice);
    bubbles(g, rng);
    cracks(g, rng);
    lane(g, rng, light);
    g.restore();

    world();
    markings(g);
    ridges(g, rng, light);
    for (const s of ice.snow) patch(g, rng, light, s.x, s.y, s.a, s.b);
    for (const b of ice.blocks) {
      if (b.x === b.x2) patch(g, rng, light, b.x, b.y, b.r * 1.25, b.r * 1.1);
      else for (const u of [0.04, 0.36, 0.7, 0.97]) patch(g, rng, light, b.x + (b.x2 - b.x) * u, b.y + (b.y2 - b.y) * u - 0.03, 0.2 + rng() * 0.12, 0.1 + rng() * 0.05);
    }

    // Grain over everything, and no hard edge at the sides.
    screen();
    lay(g, noiseTile(128, rng, [255, 255, 255], 0.5), c.width, c.height, 1.5, 1.5, 0.16);
    g.globalCompositeOperation = 'destination-out';
    for (const [from, to] of [[0, 0.9], [X1 - X0, X1 - X0 - 0.9]] as const) {
      const fade = g.createLinearGradient(from * ppm, 0, to * ppm, 0);
      fade.addColorStop(0, 'rgba(0,0,0,1)');
      fade.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = fade;
      g.fillRect(Math.min(from, to) * ppm, 0, 0.9 * ppm, c.height);
    }
    return c;
  }

  /** Black ice: clear, dark, with a long shine. */
  private strips(g: Ctx, ice: Ice): void {
    for (const s of ice.black) {
      const band = (w: number, shift = 0): void => {
        trace(g, [[X0, s.y + s.k * X0 - w + shift], [X1, s.y + s.k * X1 - w + shift], [X1, s.y + s.k * X1 + w + shift], [X0, s.y + s.k * X0 + w + shift]]);
      };
      for (let i = 0; i < 6; i++) {
        band(s.w + 0.12 - i * 0.045);
        g.fillStyle = 'rgba(14,42,56,0.17)';
        g.fill();
      }
      for (const [at, w, a] of [[0.45, 0.05, 0.3], [0.3, 0.02, 0.22], [-0.35, 0.03, 0.16]] as const) {
        band(w * s.w, at * s.w);
        g.fillStyle = `rgba(235,248,252,${a})`;
        g.fill();
      }
    }
  }

  /** `step`: how many rows of the screen share one line of the picture. */
  draw(g: Ctx, cam: Camera, step: number): void {
    const first = Math.max(0, Math.ceil(cam.horizon) + 1);
    let top = cam.ground(first);
    for (let row = first; row < cam.hh; row += step) {
      const low = cam.ground(row + step);
      const k = (top.k + low.k) / 2;
      if (low.y < Y1) this.row(g, cam, this.ice, X0, X1, Y1, row, step, top.y, low.y, k);
      if (low.y < TEE + HOUSE && top.y > TEE - HOUSE) this.row(g, cam, this.house, -HOUSE, HOUSE, TEE + HOUSE, row, step, top.y, low.y, k);
      top = low;
    }
  }

  private row(g: Ctx, cam: Camera, { levels, ppm }: Sheet, x0: number, x1: number, yTop: number, row: number, step: number, far: number, near: number, k: number): void {
    let i = 0;
    let p = ppm;
    while (i < levels.length - 1 && p > k * 1.7) {
      i++;
      p /= 2;
    }
    const c = levels[i]!;
    const px = c.width / (x1 - x0); // rounding while halving
    const py = c.height / (yTop === Y1 ? Y1 - Y0 : 2 * HOUSE);
    const half = cam.w / 2 / k;
    const l = Math.max(x0, cam.x - half);
    const r = Math.min(x1, cam.x + half);
    if (r <= l) return;
    const a = Math.max(0, (yTop - far) * py);
    const b = Math.min(c.height, (yTop - near) * py);
    if (b <= a) return;
    g.drawImage(c, (l - x0) * px, a, (r - l) * px, b - a, cam.w / 2 + (l - cam.x) * k, row, (r - l) * k, step);
  }
}

function bubbles(g: Ctx, rng: () => number): void {
  for (let i = 0; i < 46; i++) {
    const x = (rng() * 2 - 1) * 3.6;
    const y = Y0 + rng() * 27;
    const spread = 0.12 + rng() * 0.35;
    for (let j = 0; j < 9; j++) {
      const r = 0.006 + rng() * rng() * 0.03;
      g.beginPath();
      g.arc(x + (rng() - 0.5) * spread, y + (rng() - 0.5) * spread, r, 0, 7);
      g.fillStyle = `rgba(255,255,255,${0.12 + rng() * 0.25})`;
      g.fill();
    }
  }
}

function cracks(g: Ctx, rng: () => number): void {
  g.lineCap = 'round';
  const run = (x: number, y: number, a: number, n: number, w: number): void => {
    const pts: [number, number][] = [[x, y]];
    for (let i = 0; i < n; i++) {
      a += (rng() - 0.5) * 0.9;
      const len = 0.22 + rng() * 0.45;
      x += Math.cos(a) * len;
      y += Math.sin(a) * len;
      pts.push([x, y]);
      if (n > 4 && rng() < 0.22) run(x, y, a + (rng() < 0.5 ? 1 : -1) * (0.5 + rng() * 0.6), 2 + Math.floor(rng() * 3), w * 0.6);
    }
    // A crack goes down into the ice: a wide faint wall and a thin bright edge.
    trace(g, pts.map(([px, py]) => [px + 0.025, py - 0.02] as const), false);
    g.lineWidth = w * 5;
    g.strokeStyle = 'rgba(255,255,255,0.09)';
    g.stroke();
    trace(g, pts, false);
    g.lineWidth = w;
    g.strokeStyle = 'rgba(255,255,255,0.5)';
    g.stroke();
  };
  for (let i = 0; i < 11; i++) run((rng() * 2 - 1) * 3.4, Y0 + rng() * 27, rng() * 6.3, 5 + Math.floor(rng() * 5), 0.011 + rng() * 0.008);
}

/** The swept sheet: a little smoother and lighter, with the long marks of a scraper. */
function lane(g: Ctx, rng: () => number, light: Light): void {
  g.fillStyle = css(rgb(light.ice), 0.2);
  g.fillRect(-HALF, Y0, HALF * 2, BACK - Y0);
  for (let i = 0; i < 130; i++) {
    const x = (rng() * 2 - 1) * HALF;
    const y = -3 + rng() * (BACK + 0.4);
    const len = 0.6 + rng() * 2.6;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rng() - 0.5) * 0.12, y + len);
    g.lineWidth = 0.006 + rng() * 0.016;
    g.strokeStyle = rng() < 0.7 ? `rgba(255,255,255,${0.05 + rng() * 0.12})` : 'rgba(20,60,75,0.07)';
    g.stroke();
  }
}

function markings(g: Ctx): void {
  const line = (x0: number, y0: number, x1: number, y1: number, w: number, color: string): void => {
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.lineWidth = w;
    g.strokeStyle = color;
    g.stroke();
  };
  g.lineCap = 'butt';
  line(0, 0, 0, TEE + 1.8, 0.022, 'rgba(24,58,76,0.35)');
  line(-HALF, TEE, HALF, TEE, 0.022, 'rgba(24,58,76,0.42)');
  line(-HALF, 0, HALF, 0, 0.035, 'rgba(24,58,76,0.5)');
  line(-HALF, HOG, HALF, HOG, 0.1, css(rgb(PAINT.line), 0.82));
}

/** Snow pushed aside when the sheet was swept: it is the border of the sheet. */
function ridges(g: Ctx, rng: () => number, light: Light): void {
  const lumps: [number, number, number][] = [];
  const heap = (x: number, y: number, along: number): void => {
    // Wider and narrower in long waves, crumbs at the edges.
    const w = 0.13 + 0.035 * Math.sin(along * 1.9 + x) + 0.025 * Math.sin(along * 4.7);
    for (let i = 0; i < 3; i++) lumps.push([x + (rng() - 0.5) * w, y + (rng() - 0.5) * w, w * (0.42 + rng() * 0.24)]);
    if (rng() < 0.35) lumps.push([x + (rng() - 0.5) * w * 3, y + (rng() - 0.5) * w * 2, 0.012 + rng() * 0.028]);
  };
  for (const side of [-1, 1]) for (let y = -3.9; y < BACK + 0.2; y += 0.045) heap(side * (HALF + 0.24), y, y);
  for (let x = -HALF - 0.2; x < HALF + 0.2; x += 0.045) heap(x, BACK + 0.2, x);
  const all = (dx: number, dy: number, k: number, color: string): void => {
    g.fillStyle = color;
    for (const [x, y, r] of lumps) {
      g.beginPath();
      g.arc(x + dx, y + dy, r * k, 0, 7);
      g.fill();
    }
  };
  all(0, -0.06, 1.12, css(rgb(light.shadow), 0.055));
  all(0, -0.03, 1.05, tint(light.snowShade, light.iceDeep, 0.2));
  all(0, 0, 1, tint(light.snow, light.snowShade, 0.4));
  all(0, 0.018, 0.78, light.snow);
}

function patch(g: Ctx, rng: () => number, light: Light, x: number, y: number, a: number, b: number): void {
  const wave = rng() * 7;
  for (const [k, dy, color] of [
    [1.06, -0.03, css(rgb(light.shadow), 0.16)], [1.04, 0, css(rgb(light.snowShade), 0.55)], [1, 0, tint(light.snowShade, light.snow, 0.45)],
    [0.9, 0.03, light.snow],
  ] as const) {
    trace(g, blob(x, y + dy, a, b, k, wave));
    g.fillStyle = color;
    g.fill();
  }
  // Small drifts on it, and scattered flakes around.
  for (let i = 0; i < 16; i++) {
    const [u, q] = [rng() * 6.3, Math.sqrt(rng()) * 0.75];
    trace(g, blob(x + Math.cos(u) * a * q, y + Math.sin(u) * b * q, a * (0.1 + rng() * 0.15), b * (0.03 + rng() * 0.04), 1, rng() * 7));
    g.fillStyle = css(rgb(light.snowShade), 0.5);
    g.fill();
  }
  for (let i = 0; i < 90; i++) {
    const [u, q] = [rng() * 6.3, 1 + rng() * rng() * 0.45];
    g.beginPath();
    g.arc(x + Math.cos(u) * a * q, y + Math.sin(u) * b * q, 0.008 + rng() * 0.02, 0, 7);
    g.fillStyle = css(rgb(light.snow), 0.7);
    g.fill();
  }
}

/** The rings: paint under a thin layer of ice, a little worn. */
function paintHouse(ppm: number, light: Light, seed: number): HTMLCanvasElement {
  const size = 2 * HOUSE * ppm;
  const [c, g] = canvas(size, size);
  const rng = createRng(mix(seed, 2));
  const at = c.width / 2;
  const disc = (r: number, color: string): void => {
    g.beginPath();
    g.arc(at, at, r * ppm, 0, 7);
    g.fillStyle = color;
    g.fill();
  };
  const paint = (hex: string): string => tint(hex, light.ice, 0.08);
  disc(RINGS[0], paint(PAINT.outer));
  disc(RINGS[1], paint(PAINT.white));
  disc(RINGS[2], paint(PAINT.inner));
  disc(RINGS[3], paint(PAINT.white));
  // Worn: the ice shows through, but only inside of the paint.
  g.globalCompositeOperation = 'destination-out';
  lay(g, noiseTile(64, rng, [0, 0, 0], 0.8), c.width, c.height, ppm * 0.16, ppm * 0.16, 0.42, rng(), rng());
  lay(g, noiseTile(128, rng, [0, 0, 0], 0.8), c.width, c.height, ppm * 0.022, ppm * 0.03, 0.22, rng(), rng());
  g.globalCompositeOperation = 'source-atop';
  lay(g, noiseTile(64, rng, [255, 255, 255], 0.8), c.width, c.height, ppm * 0.1, ppm * 0.22, 0.2, rng(), rng());
  g.strokeStyle = 'rgba(255,255,255,0.34)';
  for (let i = 0; i < 60; i++) {
    const [x, y, a, len] = [rng() * size, rng() * size, rng() * 6.3, (0.1 + rng() * 0.6) * ppm];
    g.lineWidth = ppm * (0.003 + rng() * 0.006);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    g.stroke();
  }
  g.strokeStyle = 'rgba(24,58,76,0.4)';
  g.lineWidth = ppm * 0.02;
  g.beginPath();
  g.moveTo(0, at);
  g.lineTo(size, at);
  g.moveTo(at, 0);
  g.lineTo(at, size);
  g.stroke();
  return c;
}
