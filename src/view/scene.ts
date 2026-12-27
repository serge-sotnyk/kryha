// The whole picture of a frame. Whatever does not change is painted
// beforehand (ground, far shore, reeds, stones, the small map, the gauge);
// a frame only puts the pictures together and adds a few lines.

import { HALF, HOG, MAX_D, pullOf, R, TEE, type Block, type Rest, type Team } from '../core/physics.ts';
import type { Pond } from '../core/pond.ts';
import { createRng } from '../core/rng.ts';
import type { Lane } from '../game/lane.ts';
import { Backdrop } from './backdrop.ts';
import { Camera, type Point } from './camera.ts';
import { canvas, css, rgb, type Ctx } from './canvas.ts';
import { Ground, PAINT } from './ground.ts';
import { dot, Inset, rounded, type Box } from './inset.ts';
import { lightOf, type Light } from './look.ts';
import { Plants } from './plants.ts';
import { Stones, TEAM } from './stones.ts';

/** Where the small map and the gauge are, in CSS pixels; null hides them. */
export interface Places { inset: Box | null; gauge: Box | null; text: number }
export interface GaugeWords { guard: string; house: string; out: string }

/** What the scene is told besides the lane. */
export interface Extra {
  /** Somebody is choosing a throw now: the broom, the spin and the gauge are shown. */
  aiming: boolean;
  /** The strength is shown: a person chooses. */
  gauge: boolean;
  /** Which part of the choice the remote is at; null without a remote. */
  step: 'spin' | 'aim' | null;
  /** Whose handles the broom and the brush have. */
  team: Team;
  /** The stones that count, once the end is over. */
  counting: ReadonlySet<Rest> | null;
  /** A place that a hint speaks of. */
  spot: { x: number; y: number } | null;
  /** The first stone of a warm-up, whose distance is to be beaten. */
  ghost: Rest | null;
  /** The camera looks at the house. */
  house: boolean;
  /** The map in the corner. */
  map: boolean;
  /** Parts of the screen, from the left and from below, that a menu covers: the house moves to what is left. */
  cover: { left: number; bottom: number };
}
export const QUIET: Extra = { aiming: false, gauge: false, step: null, team: 0, counting: null, spot: null, ghost: null, house: false, map: true, cover: { left: 0, bottom: 0 } };

/** Where the rival's thing stands, and its size in metres. */
const GUEST = { x: -3.15, y: 17.4, size: 0.95 };

interface Fleck { x: number; y: number; z: number; vx: number; vz: number; life: number }

export class Scene {
  readonly cam = new Camera();
  private readonly g: Ctx;
  private pond: Pond | null = null;
  private light: Light = lightOf({ time: 'morning', weather: 'clear', sun: 0.33, seed: 1 });
  private ground: Ground | null = null;
  private backdrop: Backdrop | null = null;
  private plants: Plants | null = null;
  private stones: Stones | null = null;
  private inset: Inset | null = null;
  private gauge: { picture: HTMLCanvasElement; box: Box; zone: number } | null = null;
  private places: Places = { inset: null, gauge: null, text: 14 };
  private words: GaugeWords = { guard: '', house: '', out: '' };
  private flecks: Fleck[] = [];
  /** The rival's thing, left on the bank beside the house. */
  guest: HTMLImageElement | null = null;
  private readonly flakes: [number, number, number, number][] = [];
  /** Pixels of the canvas in a CSS pixel. */
  private q = 1;
  private t = 0;
  private spare = 0;

  constructor(readonly el: HTMLCanvasElement) {
    this.g = el.getContext('2d', { alpha: false })!;
    const rng = createRng(9);
    for (let i = 0; i < 90; i++) this.flakes.push([rng(), rng(), 0.4 + rng() * 0.6, rng() * 7]);
  }

  get size(): string {
    return `${this.el.width}×${this.el.height}`;
  }

  /** `q`: how fine the picture is; a slow device gets fewer pixels, stretched by the browser. */
  resize(w: number, h: number, q: number): void {
    const [pw, ph] = [Math.round(w * q), Math.round(h * q)];
    if (this.el.width === pw && this.el.height === ph && this.q === q) return;
    this.el.width = pw;
    this.el.height = ph;
    this.q = q;
    this.cam.resize(pw, ph);
    this.cam.follow(null, 0, true);
    if (this.pond) this.bake(this.pond);
  }

  setPond(pond: Pond): void {
    if (this.pond === pond) return;
    this.pond = pond;
    if (this.el.width > 1) this.bake(pond);
  }

  private bake(pond: Pond): void {
    const { el, cam } = this;
    const keep = { x: cam.x, y: cam.y, h: cam.h, l: cam.l };
    cam.follow(null, 0, true);
    this.light = lightOf(pond.look);
    this.backdrop = new Backdrop(pond.look, this.light, cam);
    // Near the eye a metre takes about f/6 pixels; more than that is wasted.
    this.ground = new Ground(pond, this.light, Math.max(56, Math.min(130, cam.f / 7.5)));
    this.plants = new Plants(pond.look, this.light, Math.max(60, Math.min(190, cam.f / 7)), pond.ice.blocks);
    this.stones = new Stones(pond.look, this.light, Math.max(110, Math.min(330, Math.round((cam.f / 5.2) * 0.86))));
    Object.assign(cam, keep);
    cam.resize(el.width, el.height);
    this.place(this.places, this.words);
  }

  place(places: Places, words: GaugeWords): void {
    this.places = places;
    this.words = words;
    if (!this.pond) return;
    const scaled = (b: Box): Box => ({ x: Math.round(b.x * this.q), y: Math.round(b.y * this.q), w: Math.round(b.w * this.q), h: Math.round(b.h * this.q) });
    this.inset = places.inset ? new Inset(this.pond, this.light, scaled(places.inset)) : null;
    this.gauge = places.gauge ? this.paintGauge(scaled(places.gauge), places.text * this.q) : null;
  }

  /** The strength: three zones with their names. `box` is the bar with the names. */
  private paintGauge(box: Box, text: number): { picture: HTMLCanvasElement; box: Box; zone: number } {
    const bar = Math.round(text * 1.05);
    const [c, g] = canvas(box.w, box.h);
    const Y = (p: number): number => 3 + (box.h - 6) * (1 - p);
    rounded(g, 0, 0, bar, box.h, bar / 2);
    g.fillStyle = 'rgba(252,252,250,0.88)';
    g.fill();
    g.font = `600 ${text}px 'Fixel Text', sans-serif`;
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    for (const [a, b, name, color] of [
      [pullOf(HOG + 0.4), pullOf(16.2), this.words.guard, '#6fa9b1'], [pullOf(16.2), pullOf(19.8), this.words.house, PAINT.outer],
      [pullOf(21.5), pullOf(MAX_D), this.words.out, PAINT.line],
    ] as const) {
      g.fillStyle = color;
      const inner = bar * 0.26;
      rounded(g, inner, Y(b) + 1, bar - inner * 2, Y(a) - Y(b) - 2, bar * 0.2);
      g.fill();
      const y = (Y(a) + Y(b)) / 2;
      g.lineWidth = text * 0.32;
      g.strokeStyle = 'rgba(252,252,250,0.82)';
      g.strokeText(name, bar + text * 0.85, y);
      g.fillStyle = '#12303e';
      g.fillText(name, bar + text * 0.85, y);
    }
    return { picture: c, box, zone: bar };
  }

  // ---- A frame ----

  frame(dt: number, lane: Lane, extra: Extra, still = false): void {
    if (!this.ground) return;
    if (!still) this.t += dt;
    this.follow(dt, lane, extra);
    this.draw(dt, lane, extra);
  }

  private follow(dt: number, lane: Lane, extra: Extra): void {
    const { me } = lane;
    const thrown = lane.slide !== null;
    const at = extra.house || (thrown && me.out) ? { x: 0, y: TEE } : thrown ? { x: me.x, y: me.y } : null;
    const { cam } = this;
    const { left, bottom } = extra.cover;
    const { k } = cam.project(0, extra.house ? TEE : 7);
    cam.follow(at, dt, false, { x: (-left * cam.w) / 2 / k, y: extra.house ? (-bottom * cam.hh) / 2 / k : 0 });
  }

  /** One picture from wherever the eye is now: for the banner. */
  drawStill(lane: Lane, extra: Extra): void {
    this.draw(0.016, lane, extra);
  }

  /** The eye is at its place at once: for a new match and for a resumed one. */
  settle(house = false): void {
    this.cam.follow(house ? { x: 0, y: TEE } : null, 0, true);
  }

  private draw(dt: number, lane: Lane, extra: Extra): void {
    const { g, cam, t } = this;
    const { me, phase } = lane;
    const waiting = extra.aiming && phase === 'aim';
    g.setTransform(1, 0, 0, 1, 0, 0);
    this.backdrop!.draw(g, cam, t);
    this.ground!.draw(g, cam, cam.hh > 1200 ? 3 : 2);
    this.backdrop!.drawSheen(g, cam);
    this.drawTraces(lane);

    if (extra.house && extra.counting) this.drawCounting(extra.counting);
    if (waiting) this.drawBroom(lane.aim, TEE, extra.team);
    // From far to near: reeds, stones and the brush cover each other as they stand.
    const own = phase === 'idle' || me.out ? null : { ...me, team: lane.team };
    const all = own ? [...lane.others, own] : [...lane.others];
    const { slide } = lane;
    const standing: { y: number; draw: () => void }[] = all.map((s) => ({
      y: s.y,
      draw: () => {
        if (s === own && slide && slide.sweep > 0.05) this.drawBrushes(s.x, s.y, slide.sweep, slide.tilt, dt, lane.team);
        if (s === own && phase !== 'slide' && phase !== 'still') this.drawBand(me.x, me.y);
        this.stones!.draw(g, cam, s);
      },
    }));
    const { guest } = this;
    if (guest) standing.push({ y: GUEST.y, draw: () => this.drawGuest(guest) });
    for (const b of lane.ice.blocks) if (b.x !== b.x2) standing.push({ y: (b.y + b.y2) / 2, draw: () => this.drawLog(b) });
    standing.sort((p, q) => q.y - p.y);
    let from = Infinity;
    for (const s of standing) {
      this.plants!.draw(g, cam, from, s.y, t);
      from = s.y;
      s.draw();
    }
    this.plants!.draw(g, cam, from, -99, t);
    if (waiting) this.drawSpin(me.x, me.y, lane.rot, extra.step === 'spin');
    this.drawFlecks(dt);
    this.drawWeather(dt);

    if (slide && phase === 'slide' && !me.out && slide.stamina < 1) this.drawStamina(me.x, me.y, slide.stamina);
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.4);
    if (extra.map) this.inset?.draw(g, {
      stones: own && (slide || me.y > 1) ? all : lane.others, trail: lane.trail, aim: waiting ? lane.aim : null, team: extra.team, counting: extra.counting, spot: waiting ? extra.spot : null, ghost: extra.ghost, pulse,
    });
    if (this.gauge && extra.gauge && (waiting || phase === 'kick')) this.drawGauge(lane.pull, extra.step !== 'spin');
  }

  /** A log frozen into the ice, with snow on its back. */
  private drawLog({ x, y, x2, y2, r }: Block): void {
    const { cam, g } = this;
    const at = (u: number, z: number, near = 0): Point => cam.project(x + (x2 - x) * u, y + (y2 - y) * u - near, z);
    const { k } = at(0.5, 0);
    if (Math.min(y, y2) - cam.y < 0.8) return;
    const w = Math.max(3, k * r * 2);
    g.lineCap = 'round';
    this.line(css(rgb(this.light.shadow), 0.28), w * 0.9, at(0, 0, 0.05), at(1.02, 0, 0.05));
    this.line('#4f3621', w, at(0, r), at(1, r));
    this.line('#7a5636', w * 0.62, at(0, r * 1.15), at(1, r * 1.15));
    this.line('rgba(58,38,22,0.55)', Math.max(0.8, w * 0.06), at(0.08, r * 0.95), at(0.46, r * 0.9));
    this.line('rgba(58,38,22,0.55)', Math.max(0.8, w * 0.06), at(0.4, r * 1.3), at(0.86, r * 1.25));
    // A knot of a broken branch.
    this.line('#4f3621', w * 0.4, at(0.66, r * 1.4), at(0.72, r * 2.9));
    for (const [a, b] of [[0.1, 0.34], [0.46, 0.58], [0.8, 0.92]] as const) this.line(this.light.snow, w * 0.34, at(a, r * 1.85), at(b, r * 1.85));
    // The cut end, turned to the viewer.
    const end = at(y < y2 ? 0 : 1, r);
    g.beginPath();
    g.ellipse(end.x + (y < y2 ? -1 : 1) * w * 0.12, end.y, w * 0.34, w * 0.46, 0, 0, 7);
    g.fillStyle = '#c69b63';
    g.fill();
    g.strokeStyle = '#8f6638';
    g.lineWidth = Math.max(0.8, w * 0.07);
    g.stroke();
  }

  private drawGuest(picture: HTMLImageElement): void {
    const { cam, g } = this;
    const p = cam.project(GUEST.x, GUEST.y);
    const w = p.k * GUEST.size;
    g.beginPath();
    g.ellipse(p.x, p.y, w * 0.5, w * 0.5 * Math.sin(cam.elevation(GUEST.y)) * 0.6, 0, 0, 7);
    g.fillStyle = css(rgb(this.light.shadow), 0.22);
    g.fill();
    g.drawImage(picture, p.x - w / 2, p.y - w * 0.92, w, w);
  }

  /** Rings under the stones that bring points. */
  private drawCounting(stones: ReadonlySet<Rest>): void {
    const { cam, g, t } = this;
    g.lineWidth = Math.max(2, cam.f * 0.004);
    for (const s of stones) {
      const p = cam.project(s.x, s.y);
      const r = p.k * R * (1.75 + 0.12 * Math.sin(t * 3.4));
      g.beginPath();
      g.ellipse(p.x, p.y, r, r * Math.sin(cam.elevation(s.y)), 0, 0, 7);
      g.fillStyle = 'rgba(255,255,255,0.55)';
      g.fill();
      g.strokeStyle = '#ffffff';
      g.stroke();
    }
  }

  private line(color: string, w: number, ...pts: { x: number; y: number }[]): void {
    const { g } = this;
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
    g.strokeStyle = color;
    g.lineWidth = w;
    g.stroke();
  }

  private drawTraces({ trail, scratches }: Lane): void {
    const { cam, g } = this;
    g.lineCap = 'butt';
    for (const c of scratches) {
      if (c.y - cam.y < 1) continue;
      const a = cam.project(c.x - 0.22, c.y - c.tilt * 0.17);
      this.line('rgba(255,255,255,0.5)', Math.max(1, a.k * 0.012), a, cam.project(c.x + 0.22, c.y + c.tilt * 0.17));
    }
    if (trail.length > 1) {
      const near = trail.filter(([, y]) => y - cam.y > 0.8);
      this.line('rgba(255,255,255,0.42)', Math.max(1.2, (cam.f / 8) * 0.018), ...near.map(([x, y]) => cam.project(x, y)));
    }
  }

  /** The broom that marks where to aim: twigs on a stick, a ribbon of the team's colour. */
  private drawBroom(x: number, y: number, team: Team): void {
    const { cam, g } = this;
    const foot = cam.project(x, y);
    const { k } = foot;
    g.beginPath();
    g.ellipse(foot.x, foot.y, k * 0.2, k * 0.2 * Math.sin(cam.elevation(y)), 0, 0, 7);
    g.fillStyle = css(rgb(this.light.shadow), 0.3);
    g.fill();
    g.lineCap = 'round';
    const neck = cam.project(x, y, 0.5);
    this.line('#6b4a2a', Math.max(2, k * 0.045), neck, cam.project(x + 0.03, y, 1.5));
    const [l, r] = [cam.project(x - 0.17, y, 0.02), cam.project(x + 0.17, y, 0.02)];
    g.beginPath();
    g.moveTo(neck.x - k * 0.035, neck.y);
    g.lineTo(l.x, l.y);
    g.lineTo(r.x, r.y);
    g.lineTo(neck.x + k * 0.035, neck.y);
    g.fillStyle = '#c79a55';
    g.fill();
    for (const u of [-0.6, 0, 0.6]) this.line('rgba(94,62,24,0.6)', Math.max(0.7, k * 0.01), neck, { x: foot.x + u * k * 0.16, y: l.y });
    this.line(TEAM[team].main, Math.max(3, k * 0.09), cam.project(x - 0.04, y, 0.47), cam.project(x + 0.04, y, 0.47));
  }

  /** Two brushes work in front of the stone; their sticks go up and fade, nobody is in the picture. */
  private drawBrushes(x: number, y: number, sweep: number, tilt: number, dt: number, team: Team): void {
    const { cam, g, t } = this;
    const o = Math.sin(t * 31) * 0.12 * sweep;
    g.lineCap = 'round';
    for (const [dx, dy, lean, side] of [[o, 0.44 + o * tilt * 0.8, 0.5, 1], [-o, 0.64 - o * tilt * 0.8, -0.55, -1]] as const) {
      const [bx, by] = [x + dx, y + dy];
      const p = cam.project(bx, by, 0.05);
      const at = (u: number): { x: number; y: number } => cam.project(bx + lean * u, by + 0.06, 0.1 + 1.2 * u);
      const w = Math.max(1.5, p.k * 0.034);
      this.line('rgba(122,82,46,0.3)', w, at(0.72), at(0.95));
      this.line('rgba(122,82,46,0.65)', w, at(0.5), at(0.74));
      this.line('#7a522e', w, at(0.02), at(0.52));
      const a = tilt * 0.1;
      this.line('#d9b272', p.k * 0.085, cam.project(bx - 0.13, by - a, 0.035), cam.project(bx + 0.13, by + a, 0.035));
      this.line(side > 0 ? TEAM[team].main : '#8a6236', p.k * 0.03, cam.project(bx - 0.12, by - a, 0.1), cam.project(bx + 0.12, by + a, 0.1));
    }
    this.spare += dt * 130 * sweep;
    while (this.spare > 1) {
      this.spare--;
      this.flecks.push({ x: x + (Math.random() - 0.5) * 0.6, y: y + 0.4 + Math.random() * 0.25, z: 0.02, vx: (Math.random() - 0.5) * 1.5 + tilt * 0.4, vz: 0.4 + Math.random() * 0.8, life: 0.5 });
    }
  }

  /** Snow thrown up by a blow. */
  burst(x: number, y: number, power: number): void {
    for (let i = 0; i < 10 + power * 14; i++) {
      this.flecks.push({ x: x + (Math.random() - 0.5) * 0.2, y: y + (Math.random() - 0.5) * 0.2, z: 0.05, vx: (Math.random() - 0.5) * 2 * power, vz: 0.5 + Math.random() * power, life: 0.35 + Math.random() * 0.25 });
    }
  }

  private drawFlecks(dt: number): void {
    const { cam, g } = this;
    if (this.flecks.length === 0) return;
    g.fillStyle = '#ffffff';
    this.flecks = this.flecks.filter((p) => (p.life -= dt) > 0);
    for (const p of this.flecks) {
      p.x += p.vx * dt;
      p.z = Math.max(0, p.z + p.vz * dt);
      p.vz -= 3 * dt;
      const a = cam.project(p.x, p.y, p.z);
      const s = Math.max(1.5, a.k * 0.022);
      g.globalAlpha = Math.min(1, p.life * 2.2);
      g.fillRect(a.x, a.y, s, s);
    }
    g.globalAlpha = 1;
  }

  /** Falling snow; and fine snow creeping along the ice towards the side it leans to. */
  private drawWeather(dt: number): void {
    const { g, cam, t, pond } = this;
    g.fillStyle = '#ffffff';
    if (pond!.look.weather === 'snow') {
      const s = cam.hh / 540;
      for (const f of this.flakes) {
        f[1] += dt * (0.05 + f[2] * 0.075);
        if (f[1] > 1) f[1] -= 1;
        const x = (((f[0] + Math.sin(t * 0.5 + f[3]) * 0.012 + t * 0.006) % 1) + 1) % 1;
        g.globalAlpha = 0.35 + f[2] * 0.5;
        g.fillRect(x * cam.w, f[1] * cam.hh, f[2] * 2.6 * s, f[2] * 2.6 * s);
      }
    }
    const { slope } = pond!.ice;
    if (slope !== 0) {
      const to = Math.sign(slope);
      for (let i = 0; i < 46; i++) {
        const f = this.flakes[i]!;
        const u = (f[0] + t * (0.055 + f[2] * 0.05) * (Math.abs(slope) / 0.0045)) % 1;
        const p = cam.project(to * (u * 2 - 1) * (HALF + 0.1), 0.5 + f[1] * 0 + ((i * 0.618) % 1) * 17 + Math.sin(u * 5 + f[3]) * 0.12);
        if (p.y < cam.horizon) continue;
        g.globalAlpha = 0.75 * Math.min(1, u * 6, (1 - u) * 6);
        g.fillRect(p.x, p.y, p.k * (0.09 + f[2] * 0.13), Math.max(1, p.k * 0.012));
      }
    }
    g.globalAlpha = 1;
  }

  /** Two pegs in the ice with a band between them; the stone lies in it. */
  private drawBand(x: number, y: number): void {
    const { cam, g } = this;
    const { k } = cam.project(0, 0);
    g.lineCap = 'round';
    for (const s of [-1, 1]) {
      const peg = s * 0.56;
      this.line('#57391f', k * 0.075, cam.project(peg, 0.1, 0), cam.project(peg, 0.1, 0.25));
      this.line('#8a6236', k * 0.03, cam.project(peg - 0.01, 0.1, 0.03), cam.project(peg - 0.01, 0.1, 0.25));
      this.line('#8c2f45', Math.max(2, k * 0.026), cam.project(peg, 0.1, 0.17), cam.project(x + s * R * 0.9, y - 0.04, 0.07));
    }
  }

  /** The chosen spin, drawn on the ice around the stone, also while the band is drawn. */
  private drawSpin(x: number, y: number, rot: number, chosen: boolean): void {
    const { cam, g, t } = this;
    const { k } = cam.project(x, y);
    const r = R * 2.15 * (chosen ? 1 + 0.05 * Math.sin(t * 5) : 1);
    let arrow: [number, number][];
    let head: [number, number][];
    if (rot === 0) {
      arrow = [[x, y + 0.34], [x, y + 0.92]];
      head = [[x - 0.12, y + 0.77], [x, y + 0.94], [x + 0.12, y + 0.77]];
    } else {
      arrow = Array.from({ length: 17 }, (_, i) => {
        const a = Math.PI / 2 + rot * (1.5 - (i / 16) * 3);
        return [x + Math.cos(a) * r, y + Math.sin(a) * r];
      });
      const e = arrow[16]!;
      const b = Math.PI / 2 - rot * 1.5;
      const [tx, ty, nx, ny] = [Math.sin(b) * rot, -Math.cos(b) * rot, Math.cos(b), Math.sin(b)];
      head = [[e[0] - tx * 0.13 + nx * 0.11, e[1] - ty * 0.13 + ny * 0.11], e, [e[0] - tx * 0.13 - nx * 0.11, e[1] - ty * 0.13 - ny * 0.11]];
    }
    g.lineCap = g.lineJoin = 'round';
    for (const [w, color] of [[0.062, 'rgba(18,48,62,0.5)'], [0.036, '#ffffff']] as const) {
      for (const pts of [arrow, head]) this.line(color, k * w, ...pts.map(([a, b]) => cam.project(a, b)));
    }
  }

  private drawStamina(x: number, y: number, left: number): void {
    const { g, cam, q } = this;
    const p = cam.project(x, y);
    const [w, h] = [Math.max(64 * q, p.k * 0.5), 6 * q];
    const top = p.y + p.k * 0.17 + 10 * q;
    g.fillStyle = 'rgba(18,48,62,0.4)';
    g.fillRect(p.x - w / 2 - q, top - q, w + 2 * q, h + 2 * q);
    g.fillStyle = left > 0.3 ? '#fdfdfb' : '#ffb59c';
    g.fillRect(p.x - w / 2, top, w * left, h);
  }

  private drawGauge(pull: number, active: boolean): void {
    const { g } = this;
    const { picture, box, zone } = this.gauge!;
    g.globalAlpha = active ? 1 : 0.6;
    g.drawImage(picture, box.x, box.y);
    const y = box.y + 3 + (box.h - 6) * (1 - pull);
    const s = zone * 0.5;
    g.fillStyle = '#12303e';
    g.fillRect(box.x - 1, y - s * 0.18, zone + 2, s * 0.36);
    g.beginPath();
    g.moveTo(box.x + zone - s * 0.1, y);
    g.lineTo(box.x + zone + s * 0.9, y - s * 0.7);
    g.lineTo(box.x + zone + s * 0.9, y + s * 0.7);
    g.closePath();
    g.fill();
    g.globalAlpha = 1;
  }
}

export { dot };
