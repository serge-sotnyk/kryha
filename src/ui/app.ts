// The page: the scene, the menus over it, input, and the wiring between the
// game, the picture, the sound and the storage.

import { Sound } from '../audio/sound.ts';
import { lengthOf, round } from '../core/physics.ts';
import { evenPond } from '../core/pond.ts';
import { Lane, type LaneEvent } from '../game/lane.ts';
import { Practice, TASKS } from '../game/practice.ts';
import { startApp, television } from '../platform/app.ts';
import { Quality } from '../view/quality.ts';
import { QUIET, Scene, type Extra } from '../view/scene.ts';
import { Controls, keyOf } from './controls.ts';
import { h } from './dom.ts';
import { Hud } from './hud.ts';
import { number, pickLanguage, STRINGS, type Strings } from './i18n.ts';
import { computeLayout, type Layout } from './layout.ts';
import { button, navigate } from './widgets.ts';

export class App {
  private readonly canvas = h('canvas.scene', { tabindex: -1 });
  private readonly panel = h('div.panel');
  private readonly counter = h('div.fps', { hidden: true });
  private readonly scene = new Scene(this.canvas);
  private readonly sound = new Sound();
  private readonly quality = new Quality(television);
  private readonly hud: Hud;
  private readonly controls: Controls;
  private readonly probe = h('div.insets');
  private t: Strings = STRINGS[pickLanguage('auto')];
  private layout: Layout | null = null;
  private practice: Practice | null = null;
  private readonly idle = new Lane(evenPond().ice);
  private last = 0;
  private touch: boolean = matchMedia('(pointer: coarse)').matches;

  constructor(private readonly root: HTMLElement) {
    this.hud = new Hud({ spin: (r) => this.controls.spin(r), menu: () => this.home() });
    this.controls = new Controls(this.canvas, {
      lane: () => this.practice?.lane ?? null,
      mayAim: () => this.practice !== null && !!this.panel.hidden,
      mayBrush: () => this.practice !== null && this.practice.lane.phase !== 'aim' && this.practice.lane.phase !== 'still',
      watching: () => false,
      launch: () => this.launch(),
      changed: () => this.refresh(),
      skip: () => {
        if (this.practice?.report) this.rack();
      },
    }, television);
    root.append(this.canvas, this.hud.root, this.panel, this.counter, this.probe);
    root.classList.toggle('tv', television);
    this.counter.hidden = new URLSearchParams(location.search).get('fps') !== '1';
    this.listen();
    startApp(() => undefined);
  }

  start(): void {
    this.hud.setText(this.t);
    this.scene.setPond(evenPond());
    this.resize();
    this.home();
    requestAnimationFrame((t) => {
      this.last = t;
      this.loop(t);
    });
  }

  private listen(): void {
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('pointerdown', (e) => {
      this.touch = e.pointerType !== 'mouse';
      this.sound.unlock();
    }, true);
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      this.sound.unlock();
      if (this.key(e)) e.preventDefault();
    });
  }

  private key(e: KeyboardEvent): boolean {
    const k = keyOf(e);
    if (k === 'Escape') {
      if (!this.panel.hidden) return false;
      if (!this.controls.back()) this.home();
      return true;
    }
    if (!this.panel.hidden) return navigate(this.panel, k) !== null;
    if (this.hud.root.classList.contains('offers') && !e.repeat && navigate(this.hud.actions, k)) return true;
    return this.controls.key(e);
  }

  private resize(): void {
    const s = getComputedStyle(this.probe);
    const px = (v: string): number => parseFloat(v) || 0;
    const [w, hgt] = [innerWidth, innerHeight];
    this.layout = computeLayout(w, hgt, television, { top: px(s.paddingTop), right: px(s.paddingRight), bottom: px(s.paddingBottom), left: px(s.paddingLeft) });
    this.root.style.setProperty('--text', `${this.layout.text}px`);
    this.root.style.setProperty('--pad', `${this.layout.pad}px`);
    this.scene.resize(w, hgt, this.quality.scale(w, hgt));
    this.hud.layout(this.layout);
    this.scene.place({ inset: this.layout.inset, gauge: this.layout.gauge, text: this.layout.text }, this.t.zones);
  }

  private home(): void {
    this.practice = null;
    this.scene.setPond(evenPond());
    this.panel.hidden = false;
    this.panel.replaceChildren(h('h1', null, this.t.title), h('p.tagline', null, this.t.tagline), button(this.t.practice, () => this.begin(0), 'main'));
    this.panel.querySelector<HTMLElement>('[data-nav]')?.focus();
    this.refresh();
  }

  private begin(index: number): void {
    this.practice = new Practice(index, (e) => this.hear(e), this.practice?.lane);
    this.scene.setPond(this.practice.pond);
    this.panel.hidden = true;
    this.canvas.focus();
    this.controls.begin();
    this.refresh();
  }

  private rack(): void {
    this.practice?.rack();
    this.canvas.focus();
    this.controls.begin();
    this.refresh();
  }

  private launch(): void {
    const { lane } = this.practice!;
    lane.launch({ aim: round(lane.aim, 4), d: round(lengthOf(lane.pull), 3), rot: lane.rot, seed: Math.floor(Math.random() * 1e9) });
    this.refresh();
  }

  private hear(e: LaneEvent): void {
    const lane = this.practice!.lane;
    const pan = lane.me.x * 0.25;
    if (e.type === 'launch') this.sound.launch(e.power);
    else if (e.type === 'hit') {
      this.sound.hit(e.speed, pan);
      if (e.speed > 0.5) this.scene.burst(lane.me.x, lane.me.y + 0.16, Math.min(1.5, e.speed));
    } else if (e.type === 'block') this.sound.thud(e.speed, pan);
    else if (e.type === 'stop' && this.quality.settle()) this.resize();
  }

  /** Brings the hint and the buttons in line with the state of the game. */
  private refresh(): void {
    const { t, hud, practice } = this;
    hud.root.hidden = practice === null;
    if (!practice) return;
    const { lane, report } = practice;
    hud.setSpin(lane.rot, television && this.controls.step === 'spin');
    if (report) {
      const last = practice.index === TASKS.length - 1;
      hud.mode('still');
      hud.say({ title: t.reports[report.id], text: `${lane.me.out ? '' : t.toCentre(number(report.distance, 2, 'uk'))} ${report.ok ? '' : t.change}`.trim(), tone: report.ok ? 'good' : 'plain' });
      hud.offer([
        { label: t.again, run: () => this.rack(), main: !report.ok },
        { label: last ? t.finish : t.next, run: () => (last ? this.home() : this.begin(practice.index + 1)), main: report.ok },
      ]);
      return;
    }
    hud.offer([]);
    if (lane.phase === 'aim') {
      hud.mode(this.controls.pulling ? 'pull' : 'aim');
      const task = t.tasks[practice.task.id];
      const how = television ? (this.controls.step === 'spin' ? t.how.remoteSpin : t.how.remoteAim) : this.touch ? t.how.touch : t.how.mouse;
      hud.say({ title: task.goal, text: how });
    } else {
      hud.mode('slide');
      hud.say({ title: `${t.brush.title}.`, text: television ? t.brush.remote : this.touch ? t.brush.touch : t.brush.mouse });
    }
  }

  private loop(t: number): void {
    requestAnimationFrame((n) => this.loop(n));
    const dt = Math.max(0.001, Math.min(0.25, (t - this.last) / 1000));
    this.last = t;
    const lane = this.practice?.lane ?? this.idle;
    this.quality.frame(dt, lane.phase === 'slide');
    this.controls.frame(dt);
    const before = this.practice?.report ?? null;
    this.practice?.frame(dt);
    if (this.practice && this.practice.report !== before) {
      if (this.practice.report?.ok) this.sound.good();
      this.refresh();
    }
    const s = lane.slide;
    this.sound.frame(lane.speed, s ? s.sweep : 0, false);
    const extra: Extra = this.practice ? { ...QUIET, aiming: true, house: this.practice.report !== null, step: television ? this.controls.step : null, spot: this.practice.task.spot ?? null } : QUIET;
    this.scene.frame(dt, lane, extra);
    if (!this.counter.hidden) this.counter.textContent = `${Math.round(this.quality.fps)} · ${Math.round(this.quality.worst)} ms · ${this.scene.size}`;
  }
}
