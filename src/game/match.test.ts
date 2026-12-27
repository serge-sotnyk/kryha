import { describe, expect, it } from 'vitest';
import type { MatchRecord, Side } from '../core/record.ts';
import { continues, history } from '../core/record.ts';
import { solve, type BotReply } from './bot-solve.ts';
import { BotClient, type WorkerLike } from './bot-client.ts';
import { Match, SUMMARY, type MatchPhase } from './match.ts';

const make = (sides: [Side, Side], seed = 5): MatchRecord => ({ version: 1, seed, ends: 2, sides, throws: [] });
const BOT: Side = { kind: 'bot', level: 3 };
const MAN: Side = { kind: 'human' };

/** Plays a match on a clock of its own; a person throws as soon as it is their turn. */
async function run(record: MatchRecord, stop: (m: Match) => boolean = () => false) {
  const phases: MatchPhase[] = [];
  let saved: MatchRecord | null = null;
  const m: Match = new Match(record, {
    tell: () => undefined,
    save: (r) => (saved = structuredClone(r)),
    changed: () => phases.push(m.phase),
    choose: (r) => Promise.resolve(solve({ id: 0, record: r, patience: 1e9 })),
  });
  m.start();
  let seconds = 0;
  while (m.phase !== 'over' && !stop(m) && seconds < 3000) {
    if (m.phase === 'aim') {
      m.lane.aim = -0.6 + 0.07 * (m.record.throws.length % 5); // the same throw from both would be a draw for ever
      m.launch();
    }
    m.frame(0.05);
    seconds += 0.05;
    if (m.phase === 'think') await Promise.resolve();
  }
  return { m, phases, saved: saved as MatchRecord | null, seconds };
}

describe('a match', () => {
  it('goes from the first throw to the end: a person against a rival', async () => {
    const { m, phases, saved, seconds } = await run(make([MAN, BOT]));
    expect(m.state.phase).toBe('over');
    expect(m.phase).toBe('over');
    expect(saved).toEqual(m.record);
    expect(phases.filter((p) => p === 'summary').length).toBeGreaterThanOrEqual(2); // the opening and the first end
    expect(m.states).toEqual(history(m.record).states);
    expect(seconds).toBeGreaterThan(60);
  });
  it('is played by two people too', async () => {
    const { m } = await run(make([MAN, MAN]));
    expect(m.phase).toBe('over');
  });
  it('goes on from a saved throw', async () => {
    const { saved } = await run(make([MAN, BOT]), (m) => m.record.throws.length === 7);
    const { m } = await run(structuredClone(saved!));
    expect(m.phase).toBe('over');
    expect(continues(m.record, saved!)).toBe(true);
  });
  it('shows the throw that decided and comes back to the same stones', async () => {
    const { m } = await run(make([MAN, BOT], 8));
    const before = structuredClone(m.lane.rest);
    const i = m.decisive();
    expect(i).toBeGreaterThanOrEqual(0);
    m.replay(i);
    expect(m.phase).toBe('replay');
    for (let k = 0; k < 2000 && m.phase === 'replay'; k++) m.frame(0.05);
    expect(m.phase).toBe('over');
    expect(m.lane.rest).toEqual(before);
  });
  it('waits at the score of an end only for a while, and less with a press', async () => {
    const at = (m: Match): boolean => m.phase === 'summary';
    const { m } = await run(make([MAN, MAN]), at);
    for (let t = 0; t < SUMMARY - 0.2; t += 0.1) m.frame(0.1);
    expect(m.phase).toBe('summary');
    for (let t = 0; t < 0.5; t += 0.1) m.frame(0.1);
    expect(m.phase).toBe('aim');
    const again = await run(make([MAN, MAN]), at);
    again.m.frame(0.3);
    again.m.skip();
    expect(again.m.phase).toBe('aim');
  });
  it('a rival who answers too late does not throw in a match that has been left', async () => {
    let answer = (): void => undefined;
    const r = make([BOT, BOT]);
    const m = new Match(r, { tell: () => undefined, save: () => undefined, changed: () => undefined, choose: (q) => new Promise((ok) => (answer = () => ok(solve({ id: 0, record: q, patience: 1e9 })))) });
    m.start();
    m.leave();
    answer();
    await Promise.resolve();
    expect(m.answer).toBeNull();
  });
});

describe('the client of the worker', () => {
  const record = make([BOT, BOT]);
  const worker = (post: (w: WorkerLike, id: number) => void): (() => WorkerLike) => () => {
    const w: WorkerLike = { onmessage: null, onerror: null, terminate: () => undefined, postMessage: (r) => post(w, r.id) };
    return w;
  };
  const answer = solve({ id: 0, record, patience: 1e9 });
  it('hands over the answer to its own question only', async () => {
    const c = new BotClient(worker((w, id) => {
      const say = (n: number, a: typeof answer): void => w.onmessage?.({ data: { id: n, answer: a } } as MessageEvent<BotReply>);
      say(id - 1, { ...answer, brush: [1, 1, 1] });
      say(id, answer);
    }));
    expect(await c.choose(record)).toEqual(answer);
  });
  it('thinks on the page when there is no worker, or it fails, or it is silent', async () => {
    const broken = [() => { throw new Error('no workers'); }, worker((w) => w.onerror?.({} as ErrorEvent)), worker(() => undefined), worker(() => { throw new Error('cannot be sent'); })];
    for (const create of broken) expect((await new BotClient(create, 20).choose(record)).shot.d).toBeGreaterThan(0);
  });
});
