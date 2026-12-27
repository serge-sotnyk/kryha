// The melodies, all of them written for this game. Three are made up on the
// spot from a few rules, the others are written down note by note. A melody is a
// row of phrases of some seconds: between two throws there is time for one
// or two of them, and the next pause goes on where the last one stopped.

import type { Voice } from './voices.ts';

export interface Note {
  /** Seconds from the start of the phrase. */
  at: number;
  midi: number;
  /** 0..1 */
  gain: number;
  voice: Voice;
  /** The note is let go after so many seconds; without it, it dies away by itself. */
  hold?: number;
}
export interface Phrase { notes: Note[]; /** Seconds until the next one may begin without a break. */ length: number }

export const TUNE_IDS = ['evening', 'morning', 'thaw', 'sleigh', 'dance', 'icicles', 'waltz', 'road', 'lullaby'] as const;
export type TuneId = (typeof TUNE_IDS)[number];
export interface Tune {
  /** Phrases in a round; after a round it is another melody's turn. */
  phrases: number;
  phrase(i: number, rng: () => number): Phrase;
  /** Seconds of silence after a phrase: at least, and at most. */
  rest: readonly [number, number];
  /** The far shore answers after so many seconds, in time with the melody. */
  echo: number;
  /** So that all of them are equally loud; only "thaw" is quieter. */
  level: number;
}

// ---- Made up on the spot ----

interface Mode { tonic: number; steps: readonly number[]; }
/** D, in the Dorian mode, now and then with the raised fourth of the old songs. */
const DORIAN: Mode = { tonic: 50, steps: [0, 2, 3, 5, 7, 9, 10] };
export const pitch = (degree: number, { tonic, steps }: Mode = DORIAN): number => {
  const octave = Math.floor(degree / steps.length);
  return tonic + octave * 12 + steps[degree - octave * steps.length]!;
};
const picker = (rng: () => number) => <T>(list: readonly T[]): T => list[Math.floor(rng() * list.length)]!;

/** The same song on a bright day: G with a low seventh, as on a pipe or a lyre. */
const MIXOLYDIAN: Mode = { tonic: 55, steps: [0, 2, 4, 5, 7, 9, 10] };

/** Lengths of notes in beats. */
const RHYTHMS: readonly (readonly number[])[] = [
  [1, 1, 2, 1, 3], [1.5, 0.5, 1, 1, 3], [2, 1, 1, 2, 3], [1, 0.5, 0.5, 2, 1, 1, 3], [3, 1, 2, 3], [1, 1, 1, 1, 2, 3],
];
/** Degrees where a phrase may come to rest: the first and the fifth. */
const REST = [7, 4, 11, 7];

/** One phrase of a slow song: it moves by steps, comes to rest, and its end is often sung in two voices, a third apart. */
export function sung(rng: () => number, mode: Mode, beat: number): Phrase {
  const pick = picker(rng);
  const rhythm = pick(RHYTHMS);
  const end = pick(REST);
  let at = pick([7, 9, 11, 8]);
  let time = 0;
  const notes: Note[] = [{ at: 0, midi: pitch(end - 7, mode), gain: 0.5, voice: 'string' }];
  const two = rng() < 0.55;
  rhythm.forEach((beats, i) => {
    const left = rhythm.length - 1 - i;
    if (left === 0) at = end;
    else if (left === 1) at = end + pick([1, -1, 1, 2]);
    else if (i > 0) at += pick([-1, -1, 1, 1, -2, 2]);
    at = Math.max(4, Math.min(13, at));
    const sharp = mode === DORIAN && at % 7 === 3 && left > 1 && rng() < 0.3 ? 1 : 0;
    const gain = (i === 0 || beats > 1.5 ? 0.62 : 0.48) + rng() * 0.1;
    notes.push({ at: time + rng() * 0.02, midi: pitch(at, mode) + sharp, gain, voice: 'string' });
    if (two && i >= rhythm.length / 2) notes.push({ at: time + 0.035, midi: pitch(at - 2, mode), gain: gain * 0.62, voice: 'string' });
    time += beats * beat;
  });
  notes.push({ at: time - 2 * beat, midi: pitch(rng() < 0.5 ? 0 : -3, mode), gain: 0.36, voice: 'string' });
  return { notes, length: Math.max(...notes.map((n) => n.at)) + beat * 3.9 };
}

/** F with five notes, where nothing can sound wrong: icicles in the sun, one drop after another. */
const FIVE: Mode = { tonic: 65, steps: [0, 2, 4, 7, 9] };
export function icicles(rng: () => number): Phrase {
  const pick = picker(rng);
  const notes: Note[] = [];
  const BEAT5 = 0.27;
  // A chord far below, broken slowly.
  const low = pick([[41, 48, 57], [46, 53, 62], [50, 57, 65], [48, 55, 60]]);
  low.forEach((midi, i) => notes.push({ at: i * BEAT5 * 2, midi, gain: 0.3, voice: 'string' }));
  // Drops: a figure of four or five, repeated, and every time its end is a little different.
  let at = pick([2, 3, 4, 5]);
  const figure = Array.from({ length: pick([3, 4, 4]) }, () => pick([1, 1, 2, -1, -1, -2]));
  let time = BEAT5 * 2;
  for (let round = 0; round < 3; round++) {
    const from = at;
    figure.forEach((step, i) => {
      notes.push({ at: time + rng() * 0.015, midi: pitch(Math.max(0, Math.min(9, at)), FIVE), gain: (i === 0 ? 0.46 : 0.32) + rng() * 0.08, voice: 'bell' });
      at += step;
      time += BEAT5 * (i === figure.length - 1 ? 3 : 1);
    });
    at = Math.max(1, Math.min(8, from + pick([-1, 1, 0, 2, -2])));
  }
  notes.push({ at: time, midi: pitch(pick([0, 3, 5]), FIVE), gain: 0.4, voice: 'bell' });
  return { notes, length: time + 1.8 };
}

// ---- Written down ----

const LETTER: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
/** "f#5" is F sharp of the fifth octave, "bb4" B flat of the fourth. */
export function midiOf(name: string): number {
  const m = /^([a-g])([#b]?)(\d)$/.exec(name);
  if (!m) throw new Error(`not a note: ${name}`);
  return 12 * (Number(m[3]) + 1) + LETTER[m[1]!]! + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
/** "g4:2 r a4": notes and rests with their lengths in units; 1 may be left out, "|" is for the eye. */
export function read(line: string): { name: string; units: number }[] {
  return line.split(/[\s|]+/).filter(Boolean).map((w) => {
    const [name, units = '1'] = w.split(':');
    return { name: name!, units: Number(units) };
  });
}
export function chordOf(name: string): { root: number; tones: number[] } {
  const m = /^([A-G])([#b]?)(m?)(7?)$/.exec(name);
  if (!m) throw new Error(`not a chord: ${name}`);
  const root = (LETTER[m[1]!.toLowerCase()]! + (m[2] === '#' ? 1 : m[2] === 'b' ? 11 : 0)) % 12;
  return { root, tones: [0, m[3] ? 3 : 4, 7, ...(m[4] ? [10] : [])].map((t) => (root + t) % 12) };
}

interface Song {
  /** Seconds in a unit. */
  unit: number;
  /** Units in a bar: the first is the strong one. */
  bar: number;
  lead: { voice: Voice; gain: number; /** Notes are let go: a pipe does not die away by itself. */ held: boolean };
  /** How the strings go with it: bass and chord by turns, one and two, or a broken chord. */
  under: 'dance' | 'waltz' | 'broken';
  /** A second voice under the melody in the second round, a third or a sixth lower. */
  second: Voice | null;
  lines: readonly { tune: string; chords: string }[];
  /** The order of the lines in a round. */
  form: readonly number[];
}

/** A small sleigh with bells, downhill: D major, eighths and two stamps at the end of every line. */
const SLEIGH: Song = {
  unit: 0.262, bar: 4, lead: { voice: 'hammer', gain: 0.5, held: false }, under: 'dance', second: 'hammer',
  lines: [
    { tune: 'f#5 a5 f#5 d5 | g5 b5 a5 g5 | f#5 e5 c#5 e5 | d5:2 d5:2', chords: 'D:4 G:4 A7:4 D:4' },
    { tune: 'f#5 a5 f#5 d5 | g5 b5 a5 g5 | a5 g5 f#5 e5 | d5:2 r a4', chords: 'D:4 G:4 A7:4 D:4' },
    { tune: 'b5 b5 a5 b5 | a5 f#5 d5 f#5 | g5 f#5 e5 g5 | a5:2 a5:2', chords: 'G:4 D:4 Em:4 A7:4' },
    { tune: 'b5 d6 b5 g5 | a5 b5 a5 f#5 | g5 e5 c#5 e5 | d5:2 d5:2', chords: 'G:4 D:4 A7:4 D:4' },
  ],
  form: [0, 1, 2, 3, 0, 1, 2, 3],
};

/** The first warm day: a pipe in G, light and unhurried, on the five notes of children's songs. */
const THAW: Song = {
  unit: 0.31, bar: 4, lead: { voice: 'pipe', gain: 0.3, held: true }, under: 'broken', second: null,
  lines: [
    { tune: 'b4 d5 b4 a4 | g4:2 a4:2 | b4 d5 e5 d5 | b4:4', chords: 'G:4 C:2 D:2 G:4 Em:4' },
    { tune: 'b4 d5 b4 a4 | g4:2 a4:2 | b4 a4 g4 e4 | g4:4', chords: 'G:4 C:2 D:2 G:2 C:2 G:4' },
    { tune: 'd5 e5 g5:2 | e5 d5 b4:2 | d5 e5 d5 b4 | a4:4', chords: 'G:4 Em:4 G:4 D:4' },
    { tune: 'd5 e5 g5:2 | e5 d5 b4:2 | a4 b4 d5 a4 | g4:4', chords: 'G:4 Em:4 D:4 G:4' },
  ],
  form: [0, 1, 2, 3, 0, 1],
};

/** Two turns on the ice, hand in hand: a waltz in F, bells over soft strings. */
const WALTZ: Song = {
  unit: 0.43, bar: 3, lead: { voice: 'bell', gain: 0.5, held: false }, under: 'waltz', second: 'bell',
  lines: [
    { tune: 'a4:2 c5 | f5:2 e5 | d5:2 bb4 | c5:3', chords: 'F:3 Dm:3 Bb:3 C:3' },
    { tune: 'a4:2 c5 | f5:2 g5 | a5:2 f5 | g5:3', chords: 'F:3 Bb:3 F:3 C7:3' },
    { tune: 'a5:2 f5 | bb5 a5 g5 | e5:2 g5 | a5:3', chords: 'Dm:3 Gm:3 C7:3 F:3' },
    { tune: 'd5:2 f5 | d5 c5 bb4 | c5 e5 g5 | f5:3', chords: 'Dm:3 Gm:3 C7:3 F:3' },
  ],
  form: [0, 1, 2, 3, 0, 1, 2, 3],
};

/** Fourteen syllables to a line, as in the dances of the Carpathians, with their raised fourth: A minor, but nobody is sad. */
const DANCE: Song = {
  unit: 0.232, bar: 4, lead: { voice: 'hammer', gain: 0.5, held: false }, under: 'dance', second: 'string',
  lines: [
    { tune: 'e5 e5 d#5 e5 | f#5 e5 d#5 c5 | b4 c5 d#5 b4 | a4:2 a4:2', chords: 'Am:4 B7:4 B7:4 Am:4' },
    { tune: 'a4 b4 c5 d#5 | e5 g5 f#5 e5 | d#5 f#5 d#5 b4 | a4:2 a4:2', chords: 'Am:4 Am:4 B7:4 Am:4' },
    { tune: 'g5 g5 e5 g5 | a5 g5 e5 d5 | c5 d5 e5 c5 | d5:2 b4:2', chords: 'C:4 Am:4 C:4 G:4' },
    { tune: 'e5 g5 f#5 e5 | d#5 f#5 e5 d#5 | b4 c5 d#5 b4 | a4:2 a4:2', chords: 'Am:4 B7:4 B7:4 Am:4' },
  ],
  form: [0, 1, 2, 3, 0, 1, 2, 3],
};

/** A long way with good company: strings alone, at a walk, from E minor to G and back. */
const ROAD: Song = {
  unit: 0.35, bar: 4, lead: { voice: 'string', gain: 0.56, held: false }, under: 'broken', second: 'string',
  lines: [
    { tune: 'e4 g4 b4:2 | a4 g4 f#4 g4 | e4:2 b4:2 | b4:4', chords: 'Em:4 D:4 Em:4 Em:4' },
    { tune: 'b4 d5 d5:2 | c5 b4 a4 b4 | g4:2 b4:2 | g4:4', chords: 'G:4 Am:4 G:4 G:4' },
    { tune: 'd5 e5 d5 b4 | c5 d5 c5 a4 | b4 c5 b4 g4 | a4:2 b4:2', chords: 'G:4 Am:4 Em:4 B7:4' },
    { tune: 'e5:2 d5 b4 | c5 b4 a4:2 | f#4 g4 a4 f#4 | e4:4', chords: 'Em:4 Am:4 B7:4 Em:4' },
  ],
  form: [0, 1, 2, 3, 0, 1, 2, 3],
};

/** The pond falls asleep: a pipe, slowly, D minor that looks into F on its way. */
const LULLABY: Song = {
  unit: 0.52, bar: 3, lead: { voice: 'pipe', gain: 0.28, held: true }, under: 'broken', second: null,
  lines: [
    { tune: 'a4:2 d5 | f5:2 e5 | d5:2 a4 | a4:3', chords: 'Dm:3 F:3 Dm:3 Am:3' },
    { tune: 'a4:2 d5 | f5:2 g5 | a5:2 f5 | e5:3', chords: 'Dm:3 F:3 F:3 C:3' },
    { tune: 'f5:2 a5 | g5:2 e5 | f5:2 d5 | c5:3', chords: 'F:3 C:3 Bb:3 F:3' },
    { tune: 'g4:2 bb4 | d5:2 bb4 | a4 c#5 e5 | d5:3', chords: 'Gm:3 Gm:3 A7:3 Dm:3' },
  ],
  form: [0, 1, 2, 3],
};
export const SONGS = { thaw: THAW, sleigh: SLEIGH, dance: DANCE, waltz: WALTZ, road: ROAD, lullaby: LULLABY };

/** The nearest note of the chord to a height. */
const near = (tone: number, height: number): number => {
  const up = (((tone - height) % 12) + 12) % 12;
  return height + (up > 6 ? up - 12 : up);
};

function sing(song: Song, i: number, rng: () => number): Phrase {
  const { unit, bar, lead, under, second, lines, form } = song;
  const { tune, chords } = lines[form[i]!]!;
  const notes: Note[] = [];
  const loose = (): number => rng() * 0.012;
  const again = i >= lines.length;
  let at = 0;
  const harmony = read(chords).map((c) => ({ ...chordOf(c.name), from: 0, units: c.units }));
  for (const c of harmony) [c.from, at] = [at, at + c.units];
  const total = at;
  at = 0;
  for (const { name, units } of read(tune)) {
    if (name !== 'r') {
      const midi = midiOf(name);
      const strong = at % bar === 0 ? 1 : at % 2 === 0 ? 0.86 : 0.74;
      const hold = lead.held ? { hold: units * unit * (units > 1 ? 0.92 : 0.84) } : {};
      const gain = lead.gain * strong * (0.94 + rng() * 0.12);
      notes.push({ at: at * unit + loose(), midi, gain, voice: lead.voice, ...hold });
      if (again && second) {
        // The highest note of the chord that is at least a third lower.
        const c = harmony.find((x) => at >= x.from && at < x.from + x.units)!;
        const low = Array.from({ length: 7 }, (_, k) => midi - 3 - k).find((m) => c.tones.includes(((m % 12) + 12) % 12));
        if (low !== undefined) notes.push({ at: at * unit + 0.01 + loose(), midi: low, gain: gain * 0.5, voice: second });
      }
    }
    at += units;
  }
  for (const { root, tones, from, units } of harmony) {
    const bass = near(root, 45);
    const chord = [near(tones[1]!, 58), near(tones[2]!, 58)];
    const put = (u: number, midi: number, gain: number): void => void notes.push({ at: (from + u) * unit + loose(), midi, gain, voice: 'string' });
    for (let u = 0; u < units; u++) {
      if (under === 'dance') {
        if (u % 2 === 0) put(u, u % 4 === 0 ? bass : near(tones[2]!, 43), 0.36);
        else for (const m of chord) put(u, m, 0.15);
      } else if (under === 'waltz') {
        if (u % 3 === 0) put(u, bass, 0.38);
        else for (const m of chord) put(u, m, 0.16);
      } else put(u, [bass, near(tones[2]!, 52), near(tones[1]!, 58), near(tones[2]!, 52)][u % bar]!, u % bar === 0 ? 0.36 : 0.2);
    }
  }
  return { notes, length: total * unit };
}

const written = (song: Song, level: number): Tune => ({ phrases: song.form.length, phrase: (i, rng) => sing(song, i, rng), rest: [0, 0], echo: song.unit * 1.5, level });
export const TUNES: Record<TuneId, Tune> = {
  evening: { phrases: 4, phrase: (_, rng) => sung(rng, DORIAN, 0.62), rest: [2.5, 7.5], echo: 0.41, level: 1 },
  morning: { phrases: 6, phrase: (_, rng) => sung(rng, MIXOLYDIAN, 0.4), rest: [0.2, 1.4], echo: 0.4, level: 1 },
  thaw: written(THAW, 0.5),
  sleigh: written(SLEIGH, 0.92),
  dance: written(DANCE, 0.82),
  icicles: { phrases: 5, phrase: (_, rng) => icicles(rng), rest: [0.6, 2.4], echo: 0.405, level: 0.74 },
  waltz: written(WALTZ, 0.55),
  road: written(ROAD, 0.93),
  lullaby: written(LULLABY, 0.68),
};
/** Those that the owner has heard and chosen, in the order of the game: neighbours differ in mood and instrument. */
export const CHOSEN: readonly TuneId[] = ['evening', 'sleigh', 'thaw', 'road', 'dance', 'icicles', 'morning', 'lullaby', 'waltz'];
