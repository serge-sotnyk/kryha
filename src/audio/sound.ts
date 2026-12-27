// The sound of the game, all of it computed: the hum of a sliding stone
// depends on its speed, the rustle on the brush, a blow on its strength. The
// audio starts at the first press, as browsers require, and sleeps while the
// page is hidden.

import { createRng } from '../core/rng.ts';
import { Music } from './music.ts';
import { CHOSEN } from './tunes.ts';

export interface SoundSetting { on: boolean; volume: number }
export const VOLUMES = 5;

/** The ear hears loudness roughly as a power of the gain. */
const loudness = (s: SoundSetting): number => (s.on ? (s.volume / VOLUMES) ** 1.6 : 0);
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/** The music stays under everything else. */
const MUSIC = 0.5;

interface Loop { filter: BiquadFilterNode; gain: GainNode }

export class Sound {
  ctx: AudioContext | null = null;
  effects: GainNode | null = null;
  private setting: SoundSetting = { on: true, volume: 4 };
  private tune: SoundSetting = { on: true, volume: 3 };
  private music: Music | null = null;
  private hum: Loop | null = null;
  private rustle: Loop | null = null;
  private grit: Loop | null = null;
  private noise: AudioBuffer | null = null;

  constructor() {
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend();
      else void this.ctx.resume();
    });
  }

  configure(effects: SoundSetting, music: SoundSetting): void {
    this.setting = effects;
    this.tune = music;
    if (this.music) this.music.volume = loudness(music) * MUSIC;
    if (this.ctx && this.effects) this.effects.gain.setTargetAtTime(loudness(effects), this.ctx.currentTime, 0.03);
  }

  /** Call from a press: browsers allow sound only then. */
  unlock(): void {
    if (!this.ctx) {
      const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Context) return;
      try {
        this.ctx = new Context({ latencyHint: 'interactive' });
      } catch {
        return; // no audio device
      }
      this.build(this.ctx);
    }
    if (this.ctx.state !== 'running' && !document.hidden) void this.ctx.resume();
  }

  private build(ctx: AudioContext): void {
    this.effects = ctx.createGain();
    this.effects.gain.value = loudness(this.setting);
    this.effects.connect(ctx.destination);
    const n = ctx.sampleRate * 2;
    const rng = createRng(3);
    const [low, white] = [ctx.createBuffer(1, n, ctx.sampleRate), ctx.createBuffer(1, n, ctx.sampleRate)];
    const [a, b] = [low.getChannelData(0), white.getChannelData(0)];
    let z = 0;
    for (let i = 0; i < n; i++) {
      const v = rng() * 2 - 1;
      z = 0.97 * z + v * 0.2;
      a[i] = z;
      b[i] = v;
    }
    // The seam of the loop must not click.
    const seam = Math.floor(ctx.sampleRate * 0.05);
    for (let i = 0; i < seam; i++) a[n - seam + i] = a[n - seam + i]! * (1 - i / seam) + a[i]! * (i / seam);
    this.noise = white;
    const loop = (buffer: AudioBuffer, type: BiquadFilterType, f: number): Loop => {
      const s = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      s.buffer = buffer;
      s.loop = true;
      filter.type = type;
      filter.frequency.value = f;
      gain.gain.value = 0;
      s.connect(filter).connect(gain).connect(this.effects!);
      s.start();
      return { filter, gain };
    };
    this.hum = loop(low, 'lowpass', 200);
    this.rustle = loop(white, 'bandpass', 3200);
    this.grit = loop(white, 'highpass', 5200);
  }

  /** Every frame: how fast the stone goes, how hard it is brushed, whether it ploughs through snow. */
  frame(speed: number, sweep: number, snow: boolean): void {
    const { ctx } = this;
    if (!ctx || !this.hum || !this.rustle || !this.grit) return;
    const t = ctx.currentTime;
    this.hum.gain.gain.setTargetAtTime(clamp(speed * 0.32, 0, 0.8) * (snow ? 0.6 : 1), t, 0.05);
    this.hum.filter.frequency.setTargetAtTime(90 + speed * 260, t, 0.05);
    this.rustle.gain.gain.setTargetAtTime(sweep * (0.05 + 0.05 * Math.sin(performance.now() / 38)), t, 0.02);
    this.grit.gain.gain.setTargetAtTime(snow ? clamp(speed * 0.05, 0, 0.06) : 0, t, 0.06);
  }

  /** One soft tone. */
  ping(f: number, volume: number, length: number, type: OscillatorType = 'sine', delay = 0, pan = 0): void {
    const { ctx, effects } = this;
    if (!ctx || !effects || !this.setting.on || ctx.state === 'closed') return;
    const o = ctx.createOscillator();
    const v = ctx.createGain();
    const t = ctx.currentTime + delay;
    o.type = type;
    o.frequency.value = f;
    v.gain.setValueAtTime(0, t);
    v.gain.linearRampToValueAtTime(volume, t + 0.002);
    v.gain.exponentialRampToValueAtTime(1e-4, t + length);
    let last: AudioNode = v;
    if (pan !== 0 && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      v.connect(p);
      last = p;
    }
    o.connect(v);
    last.connect(effects);
    o.start(t);
    o.stop(t + length + 0.02);
  }

  /** A short breath of noise. */
  puff(f: number, volume: number, length: number, delay = 0): void {
    const { ctx, effects, noise } = this;
    if (!ctx || !effects || !noise || !this.setting.on) return;
    const s = ctx.createBufferSource();
    const q = ctx.createBiquadFilter();
    const v = ctx.createGain();
    const t = ctx.currentTime + delay;
    s.buffer = noise;
    q.type = 'bandpass';
    q.frequency.value = f;
    q.Q.value = 0.8;
    v.gain.setValueAtTime(volume, t);
    v.gain.exponentialRampToValueAtTime(1e-4, t + length);
    s.connect(q).connect(v).connect(effects);
    s.start(t, Math.random());
    s.stop(t + length + 0.02);
  }

  launch(power: number): void {
    this.ping(150, 0.2, 0.22, 'triangle');
    this.puff(900, 0.05 + power * 0.1, 0.18);
  }

  /** Granite on granite. */
  hit(speed: number, pan: number): void {
    const a = clamp(speed / 2.2, 0.05, 1) * 0.35;
    this.ping(780, a, 0.13, 'sine', 0, pan);
    this.ping(1290, a * 0.6, 0.08, 'sine', 0, pan);
    this.ping(210, a, 0.16, 'triangle', 0, pan);
    this.puff(4200, a * 0.35, 0.03);
  }

  /** Granite on wood or frozen reeds. */
  thud(speed: number, pan: number): void {
    const a = clamp(speed / 2, 0.08, 1) * 0.4;
    this.ping(170, a, 0.2, 'triangle', 0, pan);
    this.ping(410, a * 0.35, 0.07, 'sine', 0, pan);
    this.puff(700, a * 0.4, 0.12);
  }

  good(): void {
    [523, 659, 784].forEach((f, i) => this.ping(f, 0.085, 0.7, 'sine', i * 0.11));
  }

  win(): void {
    [392, 523, 659, 784, 1047].forEach((f, i) => this.ping(f, 0.085, 1.1, 'sine', i * 0.14));
  }

  /** The music plays only while nothing slides. */
  calm(still: boolean): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (!this.tune.on) {
      this.music?.frame(false);
      return;
    }
    this.music ??= new Music(this.ctx, loudness(this.tune) * MUSIC, CHOSEN);
    this.music.frame(still);
  }

  ui(kind: 'move' | 'press' | 'back'): void {
    if (kind === 'move') this.ping(620, 0.025, 0.05);
    else this.ping(kind === 'press' ? 520 : 390, 0.05, 0.09, 'triangle');
  }
}
