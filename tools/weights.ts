// Measures what a position is worth to the bots: `npx tsx tools/weights.ts`.
// Five players with one steady hand and different tastes play each other; after
// every throw the features of the position are written down, and at the end of
// the end its result. A linear fit gives the table WEIGHTS in src/core/bot.ts,
// which is printed, not written. The present table decides how they play, so
// after a big change of the physics it takes two or three rounds to settle.
//
//   npx tsx tools/weights.ts --games 400     rougher

import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { features, think } from '../src/core/bot.ts';
import { play, type Team } from '../src/core/physics.ts';
import { pondOf } from '../src/core/pond.ts';
import { RIVALS, type Rival } from '../src/core/rivals.ts';
import { createRng, mix } from '../src/core/rng.ts';
import { inPlay, openingState, settle } from '../src/core/rules.ts';

const hand = RIVALS[4]!;
const player = (hit: number, draw: number, error: number): Rival => ({
  ...hand, aim: hand.aim * error, length: hand.length * error, brush: 'careful', knows: 0.8, eye: 0.3, whim: 0.25,
  likes: { draw, hide: draw, guard: draw, hit, raise: draw }, power: [25, 28, 31],
});
const PLAYERS = [player(0, 0, 1), player(0.5, 0, 1), player(0, 0.2, 1), player(0, 0, 0.6), player(0.3, 0, 0.6)];
/** The last throw of the next end is worth about a quarter of a point. */
const LAST = 0.28;

/** Rows of [throws left, result, ...features]. */
function match(seed: number): number[][] {
  const { ice } = pondOf(seed);
  const rng = createRng(mix(seed, 7));
  const sides = [0, 1].map(() => PLAYERS[Math.floor(rng() * PLAYERS.length)]!);
  const rows: number[][] = [];
  let open: { left: number; team: Team; seen: number[] }[] = [];
  let s = openingState(seed);
  for (let i = 0; s.phase !== 'over' && s.phase !== 'extra' && i < 60; i++) {
    const team = s.turn;
    const t = think({ state: s, ice, rival: sides[team]!, seen: i >> 1, seed: mix(seed, 101, i) >>> 1, rng });
    const rest = play(s.stones, t.shot, team, t.brush, ice).rest();
    if (s.phase === 'end') open.push({ left: 7 - s.shot, team, seen: features(inPlay(rest), team) });
    const { hammer } = s;
    const next = settle(s, rest, seed, 4);
    s = next.state;
    if (next.news?.type !== 'end') continue;
    const { team: best, points } = next.news.result;
    const last = best === null ? hammer : ((1 - best) as Team);
    for (const o of open) rows.push([o.left, (best === null ? 0 : best === o.team ? points : -points) + (last === o.team ? LAST : -LAST), ...o.seen]);
    open = [];
  }
  return rows;
}

/** Least squares with a little restraint, by elimination. */
function fit(rows: readonly number[][]): number[] {
  const n = rows[0]!.length - 2;
  const a = Array.from({ length: n }, () => new Array<number>(n + 1).fill(0));
  for (const r of rows) {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) a[i]![j]! += r[i + 2]! * r[j + 2]!;
      a[i]![n]! += r[i + 2]! * r[1]!;
    }
  }
  for (let i = 0; i < n; i++) a[i]![i]! += i ? 8 : 0.01;
  for (let i = 0; i < n; i++) {
    const p = a[i]![i]!;
    for (let j = i; j <= n; j++) a[i]![j]! /= p;
    for (let k = 0; k < n; k++) {
      const q = a[k]![i]!;
      if (k !== i) for (let j = i; j <= n; j++) a[k]![j]! -= q * a[i]![j]!;
    }
  }
  return a.map((r) => Math.round(r[n]! * 100) / 100);
}

async function main(args: string[]): Promise<void> {
  const at = args.indexOf('--games');
  const games = at < 0 ? 840 : Number(args[at + 1]);
  const seeds = Array.from({ length: games }, (_, i) => 30000 + i);
  const rows: number[][] = [];
  await Promise.all(Array.from({ length: Math.max(1, Math.floor(availableParallelism() * 0.7)) }, () => new Promise<void>((resolve, reject) => {
    const child = fork(fileURLToPath(import.meta.url));
    const next = (): void => {
      const seed = seeds.shift();
      if (seed === undefined) child.disconnect();
      else child.send(seed);
    };
    child.on('message', (r: number[][]) => {
      rows.push(...r);
      next();
    });
    child.on('error', reject);
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`a player's process ended with ${code}`))));
    next();
  })));
  console.log('  [],');
  for (let left = 1; left < 8; left++) console.log(`  [${fit(rows.filter((r) => r[0] === left)).join(', ')}],`);
}

if (process.send) process.on('message', (seed: number) => process.send!(match(seed)));
else await main(process.argv.slice(2));
