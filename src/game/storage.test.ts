import { describe, expect, it } from 'vitest';
import type { MatchRecord } from '../core/record.ts';
import { daySeed, dayOf, parseAddress } from './address.ts';
import { DAYS, DEFAULTS, note, parseNotebook, parseSettings, type Notebook } from './storage.ts';

describe('settings', () => {
  it('are checked field by field', () => {
    expect(parseSettings(null)).toEqual(DEFAULTS);
    expect(parseSettings({ ...DEFAULTS, rival: 5, ends: 3, language: 'fr', effects: { on: false, volume: 99 } })).toEqual({ ...DEFAULTS, rival: 5, effects: { on: false, volume: 4 } });
  });
  it('know what to switch on again, and never nothing', () => {
    expect(parseSettings({ heard: [true, false] }).heard).toEqual([true, false]);
    for (const heard of [[false, false], [1, true], [true], 'yes']) expect(parseSettings({ heard }).heard).toEqual([true, true]);
  });
});

describe('the notebook', () => {
  const empty: Notebook = parseNotebook(null);
  const match = (level: number, day?: string): MatchRecord => ({ version: 1, seed: 1, ends: 4, sides: [{ kind: 'human' }, { kind: 'bot', level }], throws: [], ...(day ? { day } : {}) });
  it('counts matches against every rival', () => {
    const b = note(note(note(empty, match(3), [3, 1], 0), match(3), [1, 4], 1), match(0), [2, 0], 0);
    expect(b.rivals).toEqual({ hnat: [1, 1], tymko: [1, 0] });
    expect(parseNotebook(JSON.parse(JSON.stringify(b)))).toEqual(b);
  });
  it('keeps the best result of a day, and not too many days', () => {
    let b = note(empty, match(2, '2026-12-27'), [1, 3], 1);
    b = note(b, match(2, '2026-12-27'), [4, 3], 0);
    b = note(b, match(2, '2026-12-27'), [2, 3], 1);
    expect(b.days).toEqual({ '2026-12-27': { rival: 2, score: [4, 3], won: true } });
    for (let i = 0; i < 80; i++) b = note(b, match(1, `2027-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`), [1, 0], 0);
    expect(Object.keys(b.days)).toHaveLength(DAYS);
  });
  it('does not write down a match of two people, and forgives damage', () => {
    expect(note(empty, { ...match(0), sides: [{ kind: 'human' }, { kind: 'human' }] }, [1, 0], 0)).toBe(empty);
    expect(parseNotebook({ rivals: { hnat: [1], olia: [2, 0], nobody: [1, 1] }, days: { x: 1, '2026-01-01': { rival: 99, score: [1, 1] } } })).toEqual({ version: 1, rivals: { olia: [2, 0] }, days: {} });
  });
});

describe('the address', () => {
  it('opens the same match', () => {
    expect(parseAddress('?seed=123&rival=4')).toEqual({ seed: 123, rival: 3 });
    expect(parseAddress('?seed=5&rival=9&ends=2')).toEqual({ seed: 5, ends: 2 });
    for (const bad of ['', '?rival=3', '?seed=-1', '?seed=99999999999', '?seed=abc']) expect(parseAddress(bad)).toBeNull();
  });
  it('gives everybody the same pond on the same day', () => {
    expect(dayOf(new Date(2026, 11, 27, 23, 59))).toBe('2026-12-27');
    expect(daySeed('2026-12-27')).toBe(20261227);
  });
});
