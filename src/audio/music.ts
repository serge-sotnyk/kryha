// Plays the melodies (tunes.ts) in the quiet between throws, a phrase at a
// time. While a stone slides there is no music; afterwards the melody goes
// on from the phrase where it was cut, and after a round another one begins.

import { createRng } from '../core/rng.ts';
import { TUNES, type Note, type TuneId } from './tunes.ts';
import { VOICES, type Voice } from './voices.ts';

/** The instruments that a melody needs. */
const NEEDS: Record<TuneId, readonly Voice[]> = {
  evening: ['string'], morning: ['string'], thaw: ['string', 'pipe'], sleigh: ['string', 'hammer'], dance: ['string', 'hammer'], icicles: ['string', 'bell'], waltz: ['string', 'bell'], road: ['string'], lullaby: ['string', 'pipe'],
};
/** Enough for the soft voices, and half of the work for a TV. */
const RATE = 24000;
/** Milliseconds between two sounds that are computed: all of them are ready within the pause before a new melody. */
const APART = 300;

export class Music {
  private readonly out: GainNode;
  private readonly echo: DelayNode;
  private readonly rng = createRng(Date.now() % 1e9);
  private readonly buffers = new Map<string, AudioBuffer>();
  private tune: TuneId;
  /** Faster or slower than written: only for the listening stand (tools/music). */
  readonly speeds: Partial<Record<TuneId, number>> = {};
  /** The phrase that comes next. */
  private at = 0;
  private now: { gain: GainNode; from: number; until: number; tune: TuneId; at: number } | null = null;
  /** When the next phrase may begin; null while something slides. */
  private next: number | null = null;
  private worked = 0;

  /** `list`: the melodies that are played by turns. */
  constructor(private readonly ctx: AudioContext, volume: number, private list: readonly TuneId[]) {
    this.tune = list[Math.floor(this.rng() * list.length)]!;
    this.out = ctx.createGain();
    this.out.gain.value = volume;
    // The far shore answers: a soft echo.
    this.echo = ctx.createDelay(1);
    this.echo.delayTime.value = 0.41;
    const back = ctx.createGain();
    back.gain.value = 0.26;
    const soft = ctx.createBiquadFilter();
    soft.type = 'lowpass';
    soft.frequency.value = 1500;
    this.out.connect(ctx.destination);
    this.out.connect(this.echo);
    this.echo.connect(soft).connect(back).connect(ctx.destination);
    back.connect(this.echo);
  }

  set volume(v: number) {
    this.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  /** What is played now. */
  get playing(): TuneId {
    return this.now && this.ctx.currentTime < this.now.until ? this.now.tune : this.tune;
  }

  /** Another list; the first of it begins at once, so that one hears what one has chosen. */
  choose(list: readonly TuneId[]): void {
    this.list = list;
    this.stop();
    this.tune = list[0]!;
    this.at = 0;
    if (this.next !== null) this.next = this.ctx.currentTime + 0.3;
  }

  private stop(): void {
    this.now?.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
    this.now = null;
  }

  /** The sounds of a melody are computed one at a time, far apart: a slow TV must not stumble. True when all are there. */
  private ready(): boolean {
    for (const voice of NEEDS[this.tune]) {
      for (const midi of VOICES[voice].at) {
        if (this.buffers.has(voice + midi)) continue;
        if (performance.now() - this.worked > APART) {
          const rate = voice === 'string' || voice === 'hammer' ? this.ctx.sampleRate : Math.min(RATE, this.ctx.sampleRate);
          const data = VOICES[voice].make(midi, rate);
          const b = this.ctx.createBuffer(1, data.length, rate);
          b.copyToChannel(data, 0);
          this.buffers.set(voice + midi, b);
          this.worked = performance.now();
        }
        return false;
      }
    }
    return true;
  }

  private play(n: Note, start: number, speed: number, to: AudioNode): void {
    const { ctx } = this;
    const s = ctx.createBufferSource();
    const v = ctx.createGain();
    const base = VOICES[n.voice].at.reduce((a, b) => (Math.abs(b - n.midi) < Math.abs(a - n.midi) ? b : a));
    s.buffer = this.buffers.get(n.voice + base)!;
    s.playbackRate.value = 2 ** ((n.midi - base) / 12);
    const t = start + n.at / speed;
    v.gain.setValueAtTime(n.gain, t);
    s.connect(v).connect(to);
    s.start(t);
    if (n.hold !== undefined) {
      v.gain.setTargetAtTime(0, t + n.hold / speed, 0.05);
      s.stop(t + n.hold / speed + 0.4);
    }
  }

  /** Every frame: whether nothing slides now. */
  frame(still: boolean): void {
    const t = this.ctx.currentTime;
    if (!still) {
      this.next = null;
      // A phrase that was hardly begun is played again.
      if (this.now && t < this.now.from + (this.now.until - this.now.from) * 0.6) ({ tune: this.tune, at: this.at } = this.now);
      this.stop();
      return;
    }
    this.next ??= t + 0.8 + this.rng() * 2;
    // A little ahead, so that phrases follow each other without a gap.
    if (!this.ready() || t < this.next - 0.15) return;
    const tune = TUNES[this.tune];
    const speed = this.speeds[this.tune] ?? 1;
    const start = Math.max(this.next, t + 0.05);
    const { notes, length: written } = tune.phrase(this.at, this.rng);
    const length = written / speed;
    const gain = this.ctx.createGain();
    gain.gain.value = tune.level;
    gain.connect(this.out);
    if (this.at === 0) this.echo.delayTime.setValueAtTime(tune.echo / speed, start);
    for (const n of notes) this.play(n, start, speed, gain);
    this.now = { gain, from: start, until: start + length, tune: this.tune, at: this.at };
    const [least, most] = tune.rest;
    this.next = start + length + least + this.rng() * (most - least);
    if (++this.at < tune.phrases) return;
    // The round is over: some quiet, and another melody.
    this.at = 0;
    this.next = start + length + 5 + this.rng() * 5;
    this.tune = this.list[(this.list.indexOf(this.tune) + 1) % this.list.length]!;
  }
}
