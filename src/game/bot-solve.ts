// What the bot worker does with one request.

import { think, type BotThrow } from '../core/bot.ts';
import { pondFor, shotSeed, stateOf, type MatchRecord } from '../core/record.ts';
import { RIVALS } from '../core/rivals.ts';
import { createRng, mix } from '../core/rng.ts';

export interface BotRequest {
  id: number;
  record: MatchRecord;
  /** How long to think, ms. The best throw found by then is played. */
  patience: number;
}
export interface BotReply { id: number; answer: BotThrow }

/** On a computer a throw is thought through in some 10 ms; a TV is tens of times slower. */
export const PATIENCE = 1200;

export function solve({ record, patience }: BotRequest, now: () => number = () => performance.now()): BotThrow {
  const state = stateOf(record);
  const side = record.sides[state.turn];
  if (side.kind !== 'bot') throw new Error('It is a person\'s turn');
  const index = record.throws.length;
  const start = now();
  return think({
    state,
    ice: pondFor(record).ice,
    rival: RIVALS[side.level]!,
    seen: Math.floor(index / 2),
    seed: shotSeed(record),
    rng: createRng(mix(record.seed, 202, index)),
    until: () => now() - start > patience,
  });
}
