// Plays the rivals against each other: `npm run tournament`. Half of the
// processor's cores work.
//
//   npm run tournament                    every level against the one below it
//   npm run tournament -- --games 60      quicker and rougher
//   npm run tournament -- --pair 3        only level 4 against level 3
//   npm run tournament -- --rules         "only knock out" against all-round play (section 3 of the task)
//   npm run tournament -- --ends 2        short matches

import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { think } from '../src/core/bot.ts';
import { play, type Team } from '../src/core/physics.ts';
import { pondOf } from '../src/core/pond.ts';
import { RIVALS, type Rival } from '../src/core/rivals.ts';
import { createRng, mix } from '../src/core/rng.ts';
import { openingState, settle, type EndCount } from '../src/core/rules.ts';

export interface Tally {
  games: number;
  /** Won by the upper one; matches that needed an extra stone; of those, won by the upper one. */
  won: number;
  extra: number;
  throws: number;
  /** Stones on the ice when an end is over, ends, empty ends, points taken by the side with the last throw. */
  stones: number;
  ends: number;
  empty: number;
  hammer: number;
  hammerEnds: number;
  /** Seconds of sliding on the screen. */
  slide: number;
  think: number;
  slowest: number;
}
const ZERO: Tally = { games: 0, won: 0, extra: 0, throws: 0, stones: 0, ends: 0, empty: 0, hammer: 0, hammerEnds: 0, slide: 0, think: 0, slowest: 0 };

/** One match on a pond; the upper one plays for `side`. */
export function match(upper: Rival, lower: Rival, seed: number, side: Team, ends: EndCount, sum: Tally): void {
  const { ice } = pondOf(seed);
  let s = openingState(seed);
  const seen = [0, 0];
  const rng = createRng(mix(seed, 900 + side));
  let extra = false;
  for (let i = 0; s.phase !== 'over' && i < 200; i++) {
    const team = s.turn;
    const t0 = performance.now();
    const t = think({ state: s, ice, rival: team === side ? upper : lower, seen: seen[team]!, seed: mix(seed, 101, i) >>> 1, rng });
    const ms = performance.now() - t0;
    sum.think += ms;
    sum.slowest = Math.max(sum.slowest, ms);
    seen[team]!++;
    const slide = play(s.stones, t.shot, team, t.brush, ice);
    sum.slide += slide.ticks / 60 / 1.7;
    sum.throws++;
    const before = s;
    const next = settle(s, slide.rest(), seed, ends);
    s = next.state;
    if (s.phase === 'extra') extra = true;
    if (next.news?.type === 'end') {
      sum.ends++;
      sum.stones += next.news.stones.length;
      if (next.news.result.team === null) sum.empty++;
      else {
        sum.hammerEnds++;
        if (next.news.result.team === before.hammer) sum.hammer++;
      }
    }
  }
  sum.games++;
  if (extra) sum.extra++;
  if (s.winner === side) sum.won++;
}

/** For the check of the rules: the same steady hand, two ways of thinking. */
const HAND: Rival = RIVALS[4]!;
const HITTER: Rival = { ...HAND, brush: 'careful', knows: 0.8, whim: 0.05, likes: { draw: -0.4, hit: 0.8 }, power: [25, 28, 31] };
const ALLROUND: Rival = { ...HAND, brush: 'careful', knows: 0.8, whim: 0.05, likes: { draw: 0, hide: 0, guard: 0, hit: 0, raise: 0 }, power: [25, 28, 31] };

interface Job { pair: number; from: number; to: number; ends: EndCount }

function run({ pair, from, to, ends }: Job): Tally {
  const sum = { ...ZERO };
  const [upper, lower] = pair < 0 ? [HITTER, ALLROUND] : [RIVALS[pair]!, RIVALS[pair - 1]!];
  for (let i = from; i < to; i++) for (const side of [0, 1] as const) match(upper, lower, 5000 + i, side, ends, sum);
  return sum;
}

async function main(args: string[]): Promise<void> {
  const take = (name: string, fallback: number): number => {
    const at = args.indexOf(name);
    return at < 0 ? fallback : Number(args.splice(at, 2)[1]);
  };
  const games = take('--games', 300);
  const ends = take('--ends', 4) as EndCount;
  const one = take('--pair', 0);
  const pairs = args.includes('--rules') ? [-1] : one > 0 ? [one] : RIVALS.slice(1).map((_, i) => i + 1);
  const jobs: Job[] = [];
  for (let from = 0; from < games / 2; from += 5) for (const pair of pairs) jobs.push({ pair, from, to: Math.min(games / 2, from + 5), ends });
  const table = new Map<number, Tally>();
  await Promise.all(Array.from({ length: Math.max(1, Math.floor(availableParallelism() * 0.7)) }, () => new Promise<void>((resolve, reject) => {
    const child = fork(fileURLToPath(import.meta.url));
    let job: Job | undefined;
    const next = (): void => {
      job = jobs.shift();
      if (job) child.send(job);
      else child.disconnect();
    };
    child.on('message', (r: Tally) => {
      const sum = table.get(job!.pair) ?? { ...ZERO };
      for (const k of Object.keys(ZERO) as (keyof Tally)[]) sum[k] = k === 'slowest' ? Math.max(sum[k], r[k]) : sum[k] + r[k];
      table.set(job!.pair, sum);
      next();
    });
    child.on('error', reject);
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`a player's process ended with ${code}`))));
    next();
  })));
  const percent = (a: number, b: number): string => `${Math.round((100 * a) / Math.max(1, b))}%`;
  console.log(['pair', 'games', 'won', 'extra', 'stones', 'empty', 'hammer', 'slide', 'think', 'slowest'].map((s, i) => s.padEnd(i ? 9 : 20)).join(''));
  for (const pair of pairs) {
    const r = table.get(pair)!;
    const name = pair < 0 ? 'hitter / allround' : `${RIVALS[pair]!.id} / ${RIVALS[pair - 1]!.id}`;
    console.log([
      name, String(r.games), percent(r.won, r.games), percent(r.extra, r.games), (r.stones / r.ends).toFixed(1), percent(r.empty, r.ends),
      percent(r.hammer, r.hammerEnds), `${(r.slide / r.throws).toFixed(1)} s`, `${(r.think / r.throws).toFixed(0)} ms`, `${r.slowest.toFixed(0)} ms`,
    ].map((s, i) => s.padEnd(i ? 9 : 20)).join(''));
  }
}

if (process.send) process.on('message', (job: Job) => process.send!(run(job)));
else if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
