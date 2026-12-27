// Pictures made once and drawn many times: a TV draws ready pictures quickly
// and paths slowly.

export type Ctx = CanvasRenderingContext2D;

export function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return [c, c.getContext('2d')!];
}

export type Rgb = readonly [number, number, number];

export const rgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};
export const css = ([r, g, b]: Rgb, a = 1): string => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;
export const blend = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const tint = (a: string, b: string, t: number): string => css(blend(rgb(a), rgb(b), t));

/**
 * A square of noise with a transparent mean: stretched and layered it gives blotches, drifts and grain. The last row and
 * column repeat the first ones, so that tiles laid side by side have no seams.
 */
export function noiseTile(size: number, rng: () => number, color: Rgb, strength: number): HTMLCanvasElement {
  const n = size + 1;
  const [c, g] = canvas(n, n);
  const data = g.createImageData(n, n);
  const value = Float32Array.from({ length: size * size }, () => Math.max(0, rng() * 2 - 1) * 255 * strength);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4;
      data.data[i] = color[0];
      data.data[i + 1] = color[1];
      data.data[i + 2] = color[2];
      data.data[i + 3] = value[(y % size) * size + (x % size)]!;
    }
  }
  g.putImageData(data, 0, 0);
  return c;
}

/** Lays a tile over an area, `sx` by `sy` pixels a grain. */
export function lay(g: Ctx, tile: HTMLCanvasElement, w: number, h: number, sx: number, sy: number, alpha: number, shiftX = 0, shiftY = 0): void {
  g.globalAlpha = alpha;
  const n = tile.width - 1;
  const tw = n * sx;
  const th = n * sy;
  for (let y = -shiftY * th; y < h; y += th) for (let x = -shiftX * tw; x < w; x += tw) g.drawImage(tile, 0.5, 0.5, n, n, x, y, tw, th);
  g.globalAlpha = 1;
}

/** Every step a new picture is half as wide: far away the small ones are drawn, so nothing glitters. */
export function halves(c: HTMLCanvasElement, count: number): HTMLCanvasElement[] {
  const all = [c];
  for (let i = 1; i < count; i++) {
    const last = all[i - 1]!;
    const [half, g] = canvas(last.width / 2, last.height / 2);
    g.drawImage(last, 0, 0, half.width, half.height);
    all.push(half);
  }
  return all;
}
