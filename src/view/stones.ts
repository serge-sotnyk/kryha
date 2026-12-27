// Granite stones: the body is painted once for every height of the eye, the
// handle is drawn live because it turns. The two teams differ in the shape of
// the handle as well as in colour.

import { R, type Team } from '../core/physics.ts';
import type { Look } from '../core/pond.ts';
import { createRng, mix } from '../core/rng.ts';
import type { Camera } from './camera.ts';
import { blend, canvas, css, lay, noiseTile, rgb, type Ctx } from './canvas.ts';
import type { Light } from './look.ts';

export const TEAM = [
  { main: '#f4b921', dark: '#9a6a08', light: '#ffdf7c' },
  { main: '#b2264e', dark: '#5e0f28', light: '#e8769a' },
] as const;

const TOP = 0.118;
/** Metres in a cell of the atlas, and where the middle of the stone's foot is in it. */
const CELL = 0.86;
const FOOT_X = 0.5;
const FOOT_Y = 0.42;
const VIEWS = 20;
const LOW = 0.09;
const HIGH = 1.08;
const COLS = 5;

const profile = (t: number): number => R * (1 - 0.3 * Math.abs(2 * t - 1) ** 2.7);

export class Stones {
  private readonly atlas: [HTMLCanvasElement, HTMLCanvasElement];

  /** `px`: the size of a cell. */
  constructor(look: Look, light: Light, private readonly px: number) {
    this.atlas = [this.paint(0, look, light), this.paint(1, look, light)];
  }

  private paint(team: Team, look: Look, light: Light): HTMLCanvasElement {
    const { px } = this;
    const [c, g] = canvas(px * COLS, px * Math.ceil(VIEWS / COLS));
    const rng = createRng(mix(look.seed, 5, team));
    const pale = noiseTile(64, rng, [238, 242, 244], 1);
    const dark = noiseTile(64, rng, [18, 24, 30], 1);
    const pink = noiseTile(64, rng, [196, 160, 150], 1);
    for (let i = 0; i < VIEWS; i++) {
      const [body, b] = canvas(px, px);
      const e = LOW + ((HIGH - LOW) * i) / (VIEWS - 1);
      const k = px / CELL;
      const [sin, cos] = [Math.sin(e), Math.cos(e)];
      const cx = px * FOOT_X;
      const cy = px * FOOT_Y;
      const ring = (q: Ctx, r: number, z: number): void => {
        q.beginPath();
        q.ellipse(cx, cy - z * k * cos, r * k, Math.max(0.5, r * k * sin), 0, 0, 7);
      };
      // From the foot to the top; every next slice covers the one below.
      const N = 34;
      for (let j = 0; j <= N; j++) {
        const t = j / N;
        const up = Math.max(0, Math.min(1, t * 1.15 - 0.05));
        let color = blend(rgb('#3d464e'), rgb('#98a2a8'), up ** 1.25);
        if (t > 0.4 && t < 0.58) color = blend(color, rgb('#c3c9cb'), 0.35); // the ring that takes the blows is rough and pale
        ring(b, profile(t), t * TOP);
        b.fillStyle = css(color);
        b.fill();
      }
      // The flat top.
      ring(b, profile(1) * 0.98, TOP);
      const shine = b.createLinearGradient(0, cy - TOP * k * cos - R * k * sin, 0, cy - TOP * k * cos + R * k * sin);
      shine.addColorStop(0, css(blend(rgb('#c9d1d4'), rgb(light.mirror), 0.5)));
      shine.addColorStop(1, '#8d979d');
      b.fillStyle = shine;
      b.fill();
      // Granite, only where the stone is.
      b.globalCompositeOperation = 'source-atop';
      const grain = Math.max(1, (k * 0.0075));
      lay(b, dark, px, px, grain, grain * 0.8, 0.5, rng(), rng());
      lay(b, pale, px, px, grain, grain * 0.8, 0.42, rng(), rng());
      lay(b, pink, px, px, grain * 1.6, grain * 1.3, 0.28, rng(), rng());
      // Light from the side of the sun, shade on the other.
      const side = look.sun < 0.5 ? -1 : 1;
      const roll = b.createLinearGradient(cx + side * R * k, 0, cx - side * R * k, 0);
      roll.addColorStop(0, css(rgb(light.sun), 0.34));
      roll.addColorStop(0.35, css(rgb(light.sun), 0.05));
      roll.addColorStop(0.62, 'rgba(12,24,34,0.06)');
      roll.addColorStop(1, 'rgba(12,24,34,0.42)');
      b.fillStyle = roll;
      b.fillRect(0, 0, px, px);
      b.globalCompositeOperation = 'source-over';
      // The rim of the top catches the sky.
      ring(b, profile(1) * 0.98, TOP);
      b.lineWidth = Math.max(0.7, k * 0.004);
      b.strokeStyle = 'rgba(255,255,255,0.5)';
      b.stroke();
      // The coloured plate under the handle.
      const plate = TEAM[team];
      ring(b, R * 0.52, TOP);
      b.fillStyle = plate.dark;
      b.fill();
      ring(b, R * 0.5, TOP + 0.006);
      b.fillStyle = plate.main;
      b.fill();

      const [col, row] = [i % COLS, Math.floor(i / COLS)];
      g.save();
      g.translate(col * px, row * px);
      g.beginPath();
      g.rect(0, 0, px, px);
      g.clip();
      // Below everything: the long soft shadow towards the eye, and the dark contact.
      const away = (0.5 - look.sun) * 0.5;
      for (let j = 9; j >= 0; j--) {
        const u = j / 9;
        g.beginPath();
        g.ellipse(cx + away * u * 0.42 * k, cy + u * 0.3 * k * sin, R * k * (0.98 + u * 0.06), R * k * sin * (0.98 + u * 0.1), 0, 0, 7);
        g.fillStyle = css(rgb(light.shadow), light.shadowStrength * 0.24 * (1 - u * 0.55));
        g.fill();
      }
      // A dim mirror image in the ice.
      g.globalAlpha = 0.16 * cos;
      g.save();
      g.translate(0, cy * 2 + 0.02 * k * sin);
      g.scale(1, -0.8);
      g.translate(0, cy * 0.25);
      g.drawImage(body, 0, 0);
      g.restore();
      g.globalAlpha = 1;
      g.drawImage(body, 0, 0);
      g.restore();
    }
    return c;
  }

  draw(g: Ctx, cam: Camera, s: { x: number; y: number; ang: number; team: Team }): void {
    const p = cam.project(s.x, s.y);
    const size = CELL * p.k;
    if (p.x < -size || p.x > cam.w + size || p.y < -size || p.y > cam.hh + size) return;
    const e = cam.elevation(s.y);
    const i = Math.max(0, Math.min(VIEWS - 1, Math.round(((e - LOW) / (HIGH - LOW)) * (VIEWS - 1))));
    const { px } = this;
    g.drawImage(this.atlas[s.team], (i % COLS) * px, Math.floor(i / COLS) * px, px, px, p.x - size * FOOT_X, p.y - size * FOOT_Y, size, size);
    this.handle(g, p.x, p.y, p.k, Math.sin(e), Math.cos(e), s.ang, s.team);
  }

  /** Team 0: a gooseneck on one post. Team 1: a bar across, on two posts. */
  private handle(g: Ctx, x: number, y: number, k: number, sin: number, cos: number, ang: number, team: Team): void {
    const c = Math.cos(-ang);
    const n = Math.sin(-ang);
    const at = (along: number, z: number): [number, number] => [x + along * c * k, y - along * n * k * sin - z * k * cos];
    const { main, dark, light } = TEAM[team];
    const line = (color: string, w: number, ...p: [number, number][]): void => {
      g.beginPath();
      g.moveTo(...p[0]!);
      if (p.length === 3) g.quadraticCurveTo(...p[1]!, ...p[2]!);
      else g.lineTo(...p[1]!);
      g.strokeStyle = color;
      g.lineWidth = Math.max(1, w * k);
      g.stroke();
    };
    g.lineCap = 'round';
    if (team === 0) {
      line(dark, 0.052, at(-0.062, TOP), at(-0.075, TOP + 0.085), at(0.1, TOP + 0.078));
      line(main, 0.036, at(-0.062, TOP + 0.01), at(-0.075, TOP + 0.094), at(0.1, TOP + 0.086));
      if (k > 60) line(light, 0.011, at(-0.045, TOP + 0.078), at(0.095, TOP + 0.094));
    } else {
      line(dark, 0.034, at(-0.075, TOP), at(-0.075, TOP + 0.06));
      line(dark, 0.034, at(0.075, TOP), at(0.075, TOP + 0.06));
      line(dark, 0.056, at(-0.105, TOP + 0.066), at(0.105, TOP + 0.066));
      line(main, 0.04, at(-0.105, TOP + 0.073), at(0.105, TOP + 0.073));
      if (k > 60) line(light, 0.011, at(-0.09, TOP + 0.083), at(0.09, TOP + 0.083));
    }
  }
}
