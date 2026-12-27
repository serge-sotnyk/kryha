import { describe, expect, it } from 'vitest';
import { FEATURES, pondOf, reachable } from './pond.ts';

describe('ponds', () => {
  const ponds = Array.from({ length: 60 }, (_, i) => pondOf(1000 + i));
  it('have one or two peculiarities, and the house can always be reached', () => {
    for (const p of ponds) {
      expect(p.features.length).toBeGreaterThanOrEqual(1);
      expect(p.features.length).toBeLessThanOrEqual(2);
      expect(reachable(p.ice)).toBe(true);
    }
  });
  it('are all sorts, and the same for the same number', () => {
    const met = new Set(ponds.flatMap((p) => p.features));
    for (const f of FEATURES) expect(met.has(f), f).toBe(true);
    expect(new Set(ponds.map((p) => p.look.time)).size).toBe(4);
    expect(new Set(ponds.map((p) => p.look.weather)).size).toBe(3);
    expect(pondOf(1003)).toEqual(ponds[3]);
  });
});
