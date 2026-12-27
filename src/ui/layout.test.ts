import { describe, expect, it } from 'vitest';
import { Camera } from '../view/camera.ts';
import type { Box } from '../view/inset.ts';
import { computeLayout } from './layout.ts';

const SCREENS: [w: number, h: number, tv?: boolean][] = [
  [360, 640], [360, 740], [390, 844], [412, 915], [430, 932], [600, 960], [768, 1024], [820, 1180],
  [640, 360], [740, 360], [844, 390], [932, 430], [1024, 600], [1024, 768], [1280, 720], [1366, 768], [1440, 900], [1920, 1080],
  [960, 540, true], [1280, 720, true], [1920, 1080, true],
];

const apart = (a: Box, b: Box): boolean => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;

describe.each(SCREENS)('%i×%i', (w, h, tv) => {
  const l = computeLayout(w, h, tv === true);
  const boxes = { score: l.score, inset: l.inset, gauge: l.gauge, message: l.message, spin: l.spin, menu: l.menu, music: l.music };
  const cam = new Camera();
  cam.resize(w, h);

  it('keeps everything on the screen and apart', () => {
    const all = Object.entries(boxes);
    for (const [name, b] of all) {
      expect(b.x >= 0 && b.y >= 0 && b.x + b.w <= w && b.y + b.h <= h, `${name} is outside: ${JSON.stringify(b)}`).toBe(true);
    }
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(apart(all[i]![1], all[j]![1]), `${all[i]![0]} and ${all[j]![0]} overlap`).toBe(true);
  });

  it('leaves the stone free', () => {
    const p = cam.project(0, 0);
    const stone: Box = { x: p.x - p.k * 0.18, y: p.y - p.k * 0.25, w: p.k * 0.36, h: p.k * 0.34 };
    for (const [name, b] of Object.entries(boxes)) expect(apart(stone, b), `${name} covers the stone`).toBe(true);
    // Drawn back at full strength the hint is hidden, but the stone is still on the screen.
    const back = cam.project(0, -1.1);
    expect(back.y + back.k * 0.1).toBeLessThan(h);
    // The house stays clear of the panels.
    const house = cam.project(0, 18);
    expect(house.x + house.k * 1.8).toBeLessThan(l.inset.x);
  });
});
