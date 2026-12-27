// The icon and the TV banner, drawn with the game's own stones and ice.
// Runs in a page of the dev server; called from make.ts.

import { evenPond } from '../../src/core/pond.ts';
import { FLAT, pullOf } from '../../src/core/physics.ts';
import { Lane } from '../../src/game/lane.ts';
import { Camera } from '../../src/view/camera.ts';
import { canvas } from '../../src/view/canvas.ts';
import { lightOf } from '../../src/view/look.ts';
import { rounded } from '../../src/view/inset.ts';
import { PAINT } from '../../src/view/ground.ts';
import { QUIET, Scene } from '../../src/view/scene.ts';
import { Stones } from '../../src/view/stones.ts';

const LOOK = { ...evenPond(5).look, sun: 0.3 };

/** A stone in the house, seen from a little above. */
export function icon(size: number, shape: 'rounded' | 'square' | 'maskable' | 'foreground'): HTMLCanvasElement {
  const n = 1024;
  const [big, g] = canvas(n, n);
  // Launchers cut the picture to their own shape: only the middle is safe there.
  const k = shape === 'foreground' ? 0.62 : shape === 'maskable' ? 0.8 : 1;
  if (shape === 'rounded') {
    rounded(g, 0, 0, n, n, n * 0.22);
    g.clip();
  }
  if (shape !== 'foreground') {
    const ice = g.createLinearGradient(0, 0, 0, n);
    ice.addColorStop(0, '#e6f1f1');
    ice.addColorStop(1, '#84b9c1');
    g.fillStyle = ice;
    g.fillRect(0, 0, n, n);
  }
  const cy = n * 0.56;
  for (const [r, color] of [[0.58, PAINT.outer], [0.4, PAINT.white], [0.22, PAINT.inner]] as const) {
    g.beginPath();
    g.ellipse(n / 2, cy, n * r * k * 1.1, n * r * k * 0.72, 0, 0, 7);
    g.fillStyle = color;
    g.fill();
  }
  const cam = new Camera();
  cam.resize(n, n);
  Object.assign(cam, { h: 2.1, l: 3 });
  const stones = new Stones(LOOK, lightOf(LOOK), 1500);
  // Any place on the ice will do: the picture is moved so that the stone stands in the middle.
  const y = cam.y + 3.05;
  const p = cam.project(0, y);
  const scale = (n * 0.62 * k) / (0.32 * p.k);
  g.translate(n / 2, cy + n * 0.1 * k);
  g.scale(scale, scale);
  g.translate(-p.x, -p.y);
  stones.draw(g, cam, { x: 0, y, ang: 0.45, team: 0 });
  const [c, q] = canvas(size, size);
  q.imageSmoothingQuality = 'high';
  q.drawImage(big, 0, 0, size, size);
  return c;
}

export function banner(w: number, h: number, title: string): HTMLCanvasElement {
  const [W, H] = [1280, 720];
  const el = document.createElement('canvas');
  const scene = new Scene(el);
  scene.setPond({ ...evenPond(12), look: { ...LOOK, seed: 12, time: 'evening', sun: 0.76 } });
  scene.resize(W, H, 1);
  const lane = new Lane(FLAT);
  lane.set([{ x: -0.45, y: 18.35, team: 1, ang: 0.6 }, { x: 0.5, y: 17.6, team: 0, ang: -0.4 }, { x: -0.55, y: 15.95, team: 0, ang: 0.2 }], null);
  lane.pull = pullOf(18);
  Object.assign(scene.cam, { x: 0.15, y: 12.5, h: 2.9, l: 10.8 });
  scene.cam.resize(W, H);
  scene.drawStill(lane, QUIET);
  const g = el.getContext('2d')!;
  const veil = g.createLinearGradient(0, 0, 0, H * 0.62);
  veil.addColorStop(0, 'rgba(251,251,248,0.75)');
  veil.addColorStop(1, 'rgba(251,251,248,0)');
  g.fillStyle = veil;
  g.fillRect(0, 0, W, H);
  g.font = "700 240px 'Arsenal'";
  g.textAlign = 'center';
  g.fillStyle = '#12303e';
  g.fillText(title, W / 2, 215);
  const [c, q] = canvas(w, h);
  q.imageSmoothingQuality = 'high';
  q.drawImage(el, 0, 0, w, h);
  return c;
}
