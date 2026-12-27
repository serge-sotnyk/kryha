// Eight neighbours who play on the pond, from the weakest to the strongest.
// A rival is recognised by the way of playing, not only by how exact it is.

/** What a throw is meant for. */
export type Kind = 'draw' | 'hide' | 'guard' | 'hit' | 'raise' | 'bounce';

export interface Rival {
  id: 'tymko' | 'olia' | 'panas' | 'hnat' | 'motria' | 'lukash' | 'sofiia' | 'ovsii';
  /** Deviation of the broom, m, and of the length for a throw into the house, m. */
  aim: number;
  length: number;
  /** How well the peculiarities of the ice are known at the start (0..1) and learnt with every throw. */
  knows: number;
  learns: number;
  /** never; always: from the line until the strength ends; careful: when it helps; slanted: likes to steer with it. */
  brush: 'never' | 'always' | 'careful' | 'slanted';
  /** How wrong the eye is about where a sliding stone will stop, m. */
  eye: number;
  /** Which throws come to mind, and how much each is liked or disliked, in points. */
  likes: Partial<Record<Kind, number>>;
  /** Strength of a knock-out, metres of slide. */
  power: readonly number[];
  /** Chance taken for judgement: random points added to a throw's value. */
  whim: number;
  /** Points are worth more when they come in a heap, and one alone is not worth the last throw. */
  greedy?: boolean;
}

export const RIVALS: readonly Rival[] = [
  { id: 'tymko', aim: 0.36, length: 1.45, knows: 0, learns: 0.1, brush: 'never', eye: 1, likes: { hit: 0.5, draw: 0.1 }, power: [28, 33, 38], whim: 0.25 },
  { id: 'olia', aim: 0.31, length: 1.27, knows: 0.2, learns: 0.08, brush: 'always', eye: 0.8, likes: { draw: 0, hide: 0.2, hit: -0.5 }, power: [28], whim: 0.4 },
  { id: 'panas', aim: 0.22, length: 0.92, knows: 0.2, learns: 0.1, brush: 'careful', eye: 1.6, likes: { draw: 0, hide: 0.35, guard: 0.3, hit: -0.4 }, power: [26], whim: 0.45 },
  { id: 'hnat', aim: 0.17, length: 0.71, knows: 0.3, learns: 0.1, brush: 'careful', eye: 0.9, likes: { hit: 0.8, draw: 0 }, power: [27, 31], whim: 0.28 },
  { id: 'motria', aim: 0.13, length: 0.53, knows: 0.6, learns: 0.1, brush: 'slanted', eye: 0.5, likes: { draw: 0, hide: 0.35, guard: 0, hit: -0.1, raise: 0 }, power: [25, 28], whim: 0.2 },
  { id: 'lukash', aim: 0.11, length: 0.46, knows: 0.7, learns: 0.1, brush: 'careful', eye: 0.22, likes: { draw: 0.1, hide: 0.2, guard: 0.1, hit: 0, raise: 0.1 }, power: [25, 29], whim: 0.08, greedy: true },
  { id: 'sofiia', aim: 0.075, length: 0.31, knows: 0.8, learns: 0.1, brush: 'careful', eye: 0.16, likes: { draw: 0, hide: 0, guard: 0, hit: 0, raise: 0.05, bounce: 0.15 }, power: [24, 28, 33], whim: 0.06 },
  { id: 'ovsii', aim: 0.045, length: 0.19, knows: 1, learns: 0, brush: 'careful', eye: 0.08, likes: { draw: 0, hide: 0, guard: 0, hit: 0, raise: 0, bounce: 0 }, power: [23.5, 27, 32], whim: 0.01 },
];
