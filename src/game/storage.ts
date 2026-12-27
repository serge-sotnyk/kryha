// What the browser remembers: the settings, the unfinished match and the
// notebook. The site shares its origin with other projects, so every key
// starts with "kryha".

import { VOLUMES, type SoundSetting } from '../audio/sound.ts';
import { parseRecord, type MatchRecord } from '../core/record.ts';
import { RIVALS, type Rival } from '../core/rivals.ts';
import type { EndCount } from '../core/rules.ts';
import type { LanguageSetting } from '../ui/i18n.ts';

export interface Settings {
  version: 1;
  language: LanguageSetting;
  effects: SoundSetting;
  music: SoundSetting;
  /** What was on when all the sound was switched off with one button: it comes back with the same button. */
  heard: [effects: boolean, music: boolean];
  hints: boolean;
  fps: boolean;
  /** The last rival and the length of a match. */
  rival: number;
  ends: EndCount;
  /** The first visit is over: the lesson has been offered. */
  met: boolean;
}

export const DEFAULTS: Settings = {
  version: 1, language: 'auto', effects: { on: true, volume: 4 }, music: { on: true, volume: 3 }, heard: [true, true], hints: true, fps: false, rival: 0, ends: 4, met: false,
};

/** Won and lost matches against everybody, and how the days' ponds went. Nobody else sees it. */
export interface Notebook {
  version: 1;
  rivals: Partial<Record<Rival['id'], [won: number, lost: number]>>;
  /** The best result of a day, own points first. */
  days: Record<string, { rival: number; score: [number, number]; won: boolean }>;
}
/** Days that are kept. */
export const DAYS = 60;

const SETTINGS_KEY = 'kryha.settings';
const MATCH_KEY = 'kryha.match';
const NOTEBOOK_KEY = 'kryha.notebook';

const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);
const oneOf = <T>(list: readonly T[], v: unknown, fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);
const sound = (v: unknown, fallback: SoundSetting): SoundSetting => {
  const s = (v ?? {}) as Partial<SoundSetting>;
  return { on: bool(s.on, fallback.on), volume: Number.isInteger(s.volume) && s.volume! >= 1 && s.volume! <= VOLUMES ? s.volume! : fallback.volume };
};
const heard = (v: unknown): [boolean, boolean] => {
  const [e, m] = Array.isArray(v) ? (v as unknown[]) : [];
  return typeof e === 'boolean' && typeof m === 'boolean' && (e || m) ? [e, m] : DEFAULTS.heard;
};
const count = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

/** Every stored value is checked on its own, so one bad field does not lose the rest. */
export function parseSettings(data: unknown): Settings {
  const s = (typeof data === 'object' && data !== null ? data : {}) as Partial<Record<keyof Settings, unknown>>;
  return {
    version: 1,
    language: oneOf(['auto', 'uk', 'en'] as const, s.language, DEFAULTS.language),
    effects: sound(s.effects, DEFAULTS.effects),
    music: sound(s.music, DEFAULTS.music),
    heard: heard(s.heard),
    hints: bool(s.hints, DEFAULTS.hints),
    fps: bool(s.fps, DEFAULTS.fps),
    rival: oneOf(RIVALS.map((_, i) => i), s.rival, DEFAULTS.rival),
    ends: oneOf([2, 4] as const, s.ends, DEFAULTS.ends),
    met: bool(s.met, DEFAULTS.met),
  };
}

export function parseNotebook(data: unknown): Notebook {
  const n = (typeof data === 'object' && data !== null ? data : {}) as { rivals?: unknown; days?: unknown };
  const book: Notebook = { version: 1, rivals: {}, days: {} };
  const rivals = (n.rivals ?? {}) as Record<string, unknown>;
  for (const { id } of RIVALS) {
    const v = rivals[id];
    if (Array.isArray(v) && v.length === 2 && v.every(count)) book.rivals[id] = [v[0] as number, v[1] as number];
  }
  for (const [day, v] of Object.entries((n.days ?? {}) as Record<string, unknown>)) {
    const d = v as { rival?: unknown; score?: unknown; won?: unknown } | null;
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || !d || !count(d.rival) || d.rival >= RIVALS.length || !Array.isArray(d.score) || d.score.length !== 2 || !d.score.every(count)) continue;
    book.days[day] = { rival: d.rival, score: [d.score[0] as number, d.score[1] as number], won: d.won === true };
  }
  return book;
}

/** Writes a finished match against a rival down. A match of two people is not written anywhere. */
export function note(book: Notebook, r: MatchRecord, score: readonly [number, number], winner: 0 | 1): Notebook {
  const me = r.sides.findIndex((s) => s.kind === 'human');
  const foe = r.sides.find((s) => s.kind === 'bot');
  if (me < 0 || foe?.kind !== 'bot') return book;
  const won = winner === me;
  const { id } = RIVALS[foe.level]!;
  const [w, l] = book.rivals[id] ?? [0, 0];
  const next: Notebook = { ...book, rivals: { ...book.rivals, [id]: won ? [w + 1, l] : [w, l + 1] } };
  if (!r.day) return next;
  const now = { rival: foe.level, score: [score[me]!, score[1 - me]!] as [number, number], won };
  const old = book.days[r.day];
  const worth = (d: typeof now): number => (d.won ? 100 : 0) + d.score[0] - d.score[1];
  const days = { ...book.days, [r.day]: old && worth(old) >= worth(now) ? old : now };
  const kept = Object.keys(days).sort().slice(-DAYS);
  return { ...next, days: Object.fromEntries(kept.map((d) => [d, days[d]!])) };
}

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null; // damaged, or storage is blocked
  }
}

function write(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage is blocked (private mode): it just is not kept.
  }
}

export const loadSettings = (): Settings => parseSettings(read(SETTINGS_KEY));
export const saveSettings = (s: Settings): void => write(SETTINGS_KEY, s);
export const loadMatch = (): MatchRecord | null => parseRecord(read(MATCH_KEY));
/** null forgets the match: it is finished. */
export const saveMatch = (r: MatchRecord | null): void => write(MATCH_KEY, r);
export const loadNotebook = (): Notebook => parseNotebook(read(NOTEBOOK_KEY));
export const saveNotebook = (n: Notebook): void => write(NOTEBOOK_KEY, n);
