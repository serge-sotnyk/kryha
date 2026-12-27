// Where everything stands on the screen, in CSS pixels. One pure function,
// tested on many screens: all visible, nothing over the stone, no overlap.

import { INSET_RATIO, type Box } from '../view/inset.ts';

export interface Insets { top: number; right: number; bottom: number; left: number }
export interface Layout {
  kind: 'tall' | 'wide' | 'low';
  /** The size of the text, the margin. */
  text: number;
  pad: number;
  score: Box;
  inset: Box;
  gauge: Box;
  /** The line with the hint: its lower edge is fixed, it grows upwards. */
  message: Box;
  spin: Box;
  menu: Box;
  /** The music on and off, beside the menu; a TV has neither. */
  music: Box;
}

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

export function computeLayout(w: number, h: number, tv: boolean, safe: Insets = { top: 0, right: 0, bottom: 0, left: 0 }): Layout {
  const kind = w < h * 0.8 ? 'tall' : h < 480 ? 'low' : 'wide';
  const text = tv ? clamp(h / 27, 17, 40) : kind === 'wide' ? clamp(Math.min(h / 48, w / 60), 15, 21) : clamp(Math.min(w, h) / 25, 13.5, 19);
  const pad = tv ? Math.round(h * 0.045) : kind === 'wide' ? 18 : 10;
  const [l, t, r, b] = [pad + safe.left, pad + safe.top, w - pad - safe.right, h - pad - safe.bottom];

  const tall = kind === 'tall' ? clamp(h * 0.36, 190, 420) : kind === 'low' ? h * 0.64 : clamp(h * 0.5, 230, 520);
  const wide = Math.min(tall / INSET_RATIO, (r - l) * 0.27);
  const inset: Box = { x: Math.round(r - wide), y: t, w: Math.round(wide), h: Math.round(wide * INSET_RATIO) };

  const score: Box = { x: l, y: t, w: Math.round(Math.min(inset.x - l - pad, text * 18.5)), h: Math.round(text * 5.6) };

  const button = tv ? text * 2.4 : clamp(text * 3, 46, 58);
  const spin: Box = { x: l, y: Math.round(b - button), w: Math.round(button * 3 + 8), h: Math.round(button) };
  const menu: Box = { x: Math.round(r - button), y: spin.y, w: Math.round(button), h: Math.round(button) };

  const music: Box = tv ? { ...menu, w: 0 } : { ...menu, x: menu.x - menu.w - 4 };

  const lines = text * 1.36 * 3 + text * 1.2;
  let message: Box;
  if (kind === 'tall') message = { x: l, y: Math.round(spin.y - 8 - lines), w: r - l, h: Math.round(lines) };
  else {
    const free = music.x - (spin.x + spin.w) - 2 * pad;
    const mw = Math.min(free, text * 34);
    // In the middle under the stone, unless the buttons are in the way.
    const mx = clamp(w / 2 - mw / 2, spin.x + spin.w + pad, music.x - pad - mw);
    message = { x: Math.round(mx), y: Math.round(b - lines), w: Math.round(mw), h: Math.round(lines) };
  }

  const top = score.y + score.h + (kind === 'low' ? 8 : 14);
  const under = kind === 'tall' ? message.y - 60 : spin.y - 14;
  const gauge: Box = { x: l, y: Math.round(top), w: Math.round(text * 7.4), h: Math.round(clamp(under - top, 90, kind === 'low' ? 160 : h * 0.34)) };
  return { kind, text, pad, score, inset, gauge, message, spin, menu, music };
}
