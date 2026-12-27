// The page: the scene, the menus over it, input, and the wiring between the
// game, the picture, the sound and the storage.

import { Sound } from '../audio/sound.ts';
import type { Rest, Team } from '../core/physics.ts';
import { lengthOf, round } from '../core/physics.ts';
import { evenPond } from '../core/pond.ts';
import type { MatchRecord, Side } from '../core/record.ts';
import { RIVALS } from '../core/rivals.ts';
import { mix } from '../core/rng.ts';
import { distance, inPlay, standing } from '../core/rules.ts';
import { daySeed, parseAddress, randomSeed } from '../game/address.ts';
import { BotClient } from '../game/bot-client.ts';
import { advise, outcome } from '../game/hints.ts';
import { Lane, type LaneEvent } from '../game/lane.ts';
import { Match } from '../game/match.ts';
import { Practice, TASKS } from '../game/practice.ts';
import { loadMatch, loadNotebook, loadSettings, note, saveMatch, saveNotebook, saveSettings, type Notebook, type Settings } from '../game/storage.ts';
import { startApp, television } from '../platform/app.ts';
import { Quality } from '../view/quality.ts';
import { QUIET, Scene, type Extra } from '../view/scene.ts';
import { Controls, keyOf } from './controls.ts';
import { h } from './dom.ts';
import { emblemPicture } from './emblems.ts';
import { Hud, type Note } from './hud.ts';
import { number, pickLanguage, STRINGS, type Language, type Strings, type Who } from './i18n.ts';
import { computeLayout, type Layout } from './layout.ts';
import { Score } from './score.ts';
import { build, today, type Host, type ScreenName } from './screens.ts';
import { navigate } from './widgets.ts';

/** Throws after which the way to throw and to sweep is not repeated any more. */
const LESSONS = 3;

export class App implements Host {
  settings: Settings = loadSettings();
  notebook: Notebook = loadNotebook();
  saved: MatchRecord | null = loadMatch();
  match: Match | null = null;
  practice: Practice | null = null;
  layout: Layout | null = null;
  language: Language = 'uk';
  t: Strings = STRINGS.uk;

  private readonly canvas = h('canvas.scene', { tabindex: -1 });
  private readonly panel = h('div.panel', { hidden: true });
  private readonly counter = h('div.fps', { hidden: true });
  private readonly probe = h('div.insets');
  /** A word about what a key has just changed. */
  private readonly toast = h('div.toast', { role: 'status', hidden: true });
  private toasting = 0;
  readonly scene = new Scene(this.canvas);
  private readonly sound = new Sound();
  private readonly quality = new Quality(television);
  private readonly bots = new BotClient();
  private readonly score = new Score();
  private readonly hud: Hud;
  private readonly controls: Controls;
  private readonly idle = new Lane(evenPond().ice);
  /** The open menus, the last one on the screen. */
  private path: { name: ScreenName; page: number }[] = [];
  private last = 0;
  /** Faster than life: only for the browser checks (tools/e2e). */
  rush = 1;
  private touch: boolean = matchMedia('(pointer: coarse)').matches;
  /** Own throws in this visit, for the lessons. */
  private made = 0;
  private counting: ReadonlySet<Rest> | null = null;
  private advice: Extra['spot'] = null;
  /** What the menu covers of the screen. */
  private cover: Extra['cover'] = QUIET.cover;
  /** The rival's line of the moment, and after which throw it was said. */
  private line = { at: -9, text: '' };
  /** The key pressed, not held, since this menu is on the screen. */
  private fresh = '';
  /** A step in the browser's history stands for "inside", so that Back of a phone goes up in the menus. */
  private inside = false;

  constructor(private readonly root: HTMLElement) {
    this.hud = new Hud({ spin: (r) => this.controls.spin(r), menu: () => this.open('pause'), music: () => this.change({ music: { ...this.settings.music, on: !this.settings.music.on } }) });
    this.controls = new Controls(this.canvas, {
      lane: () => this.lane,
      mayAim: () => this.free && (this.practice !== null || this.match?.phase === 'aim'),
      mayBrush: () => this.free && (this.practice ? this.practice.lane.phase === 'kick' || this.practice.lane.phase === 'slide' : this.match?.phase === 'throw' && !this.match.isBot(this.match.lane.team)),
      watching: () => this.free && this.match !== null && (this.match.phase === 'think' || this.match.phase === 'replay' || (this.match.phase === 'throw' && this.match.isBot(this.match.lane.team))),
      launch: () => this.launch(),
      changed: (what) => {
        if (what === 'spin' || what === 'step') this.sound.ui('move');
        this.refresh();
      },
      skip: () => {
        if (this.practice?.report) this.rack();
        else this.match?.skip();
      },
    }, television);
    // Nothing has its place yet: until the start only the colour of the page is seen. A TV takes a second or two.
    root.hidden = true;
    root.append(this.canvas, this.score.root, this.hud.root, this.panel, this.counter, this.toast, this.probe);
    root.classList.toggle('tv', television);
    this.listen();
    startApp(() => this.reopen('settings'));
  }

  start(): void {
    this.root.hidden = false;
    this.apply();
    this.scene.setPond(evenPond());
    this.resize();
    const shared = parseAddress(location.search);
    if (shared) {
      const level = shared.rival ?? this.settings.rival;
      const s = this.saved;
      const foe = s?.sides[1];
      if (s && s.seed === shared.seed && s.ends === (shared.ends ?? s.ends) && foe?.kind === 'bot' && foe.level === level) this.resume();
      else this.begin({ version: 1, seed: shared.seed, ends: shared.ends ?? this.settings.ends, sides: [{ kind: 'human' }, { kind: 'bot', level }], throws: [] });
    } else this.open(this.settings.met ? 'home' : 'first');
    requestAnimationFrame((t) => {
      this.last = t;
      this.loop(t);
    });
  }

  private get lane(): Lane | null {
    return this.practice?.lane ?? this.match?.lane ?? null;
  }
  /** Nothing lies over the ice. */
  private get free(): boolean {
    return !!this.panel.hidden;
  }
  get playing(): boolean {
    return this.practice !== null || this.match !== null;
  }

  // ---- Input ----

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
    window.addEventListener('popstate', () => {
      if (!this.inside) return;
      this.inside = false;
      this.back();
      // The step back may have been used up inside: the next one must stay in the game too.
      this.remember();
    });
    this.panel.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('button')) this.sound.ui('press');
    });
  }

  private key(e: KeyboardEvent): boolean {
    const k = keyOf(e);
    if (k === 'Escape' || k === 'GoBack' || k === 'BrowserBack') return e.repeat || this.escape();
    if (k === 'KeyM' && !e.repeat) {
      this.quieter();
      return true;
    }
    if (!this.free) {
      // A key held since the throw (the brush) or since another menu presses nothing here.
      if (!e.repeat) this.fresh = k;
      else if (this.fresh !== k || k === 'Enter' || k === 'Space') return true;
      const used = navigate(this.panel, k);
      if (used === 'moved') this.sound.ui('move');
      return used !== null;
    }
    // The buttons after a throw take the arrows and OK, but not a key that is still held from the brush.
    if (this.hud.root.classList.contains('offers') && (e.repeat || navigate(this.hud.actions, k))) return true;
    return this.controls.key(e);
  }

  /** Esc, Back. False when there is nowhere to go back to: the app may close. */
  private escape(): boolean {
    if (!this.free) return this.path.length > 1 || this.playing ? (this.back(), true) : false;
    if (this.match?.phase === 'replay') this.match.skip();
    else if (!this.controls.back()) this.open('pause');
    return true;
  }

  // ---- Menus ----

  open(name: ScreenName, page = 0): void {
    const greeted = this.path[0]?.name === 'first' && name !== 'first';
    if (name === 'home' || name === 'first' || name === 'pause' || name === 'result') this.path = [];
    // From the rules on to the exercises: "Back" from there leads to the menu, not into the rules again.
    if (name === 'exercises' && this.path[this.path.length - 1]?.name === 'rules') this.path.pop();
    const top = this.path[this.path.length - 1];
    if (top?.name === name) top.page = page;
    else this.path.push({ name, page });
    if (greeted) this.meet();
    this.show();
  }

  /** The first visit is over; "Back" from the lesson leads to the main menu. */
  private meet(): void {
    this.change({ met: true });
    this.path = this.path.filter((p) => p.name !== 'first');
    if (this.path[0]?.name !== 'home') this.path.unshift({ name: 'home', page: 0 });
  }

  private show(focus = true): void {
    const { name, page } = this.path[this.path.length - 1]!;
    this.controls.cancel();
    this.fresh = '';
    this.panel.hidden = false;
    this.panel.replaceChildren(build(name, this, page));
    this.root.dataset.screen = name;
    if (focus) (this.panel.querySelector<HTMLElement>('[data-default]') ?? this.panel.querySelector<HTMLElement>('[data-nav]'))?.focus({ preventScroll: true });
    // The pond moves over into the free part of the screen, if there is one.
    const r = this.panel.firstElementChild!.getBoundingClientRect();
    const wide = r.width / innerWidth;
    this.cover = r.height < innerHeight * 0.95 ? { left: 0, bottom: r.height / innerHeight } : { left: wide < 0.8 ? wide : 0, bottom: 0 };
    this.remember();
    this.refresh();
  }

  /** Builds the menu on the screen anew if it is this one: something in it has changed. */
  private reopen(name: ScreenName): void {
    if (!this.free && this.path[this.path.length - 1]?.name === name) this.show();
  }

  back(): void {
    if (this.free) {
      this.escape();
      return;
    }
    const top = this.path[this.path.length - 1]!;
    if (this.path.length > 1) this.path.pop();
    else {
      if (top.name === 'result') this.leave();
      else if (this.playing) this.close();
      return;
    }
    this.sound.ui('back');
    this.show();
  }

  /** From a menu back to the ice. */
  private close(): void {
    this.panel.hidden = true;
    this.panel.replaceChildren();
    this.path = [];
    delete this.root.dataset.screen;
    this.canvas.focus({ preventScroll: true });
    this.controls.begin();
    this.remember();
    this.refresh();
  }

  /** Keeps one step in the browser's history while there is something to go back from. */
  private remember(): void {
    const want = this.free || this.path.length > 1 || this.playing;
    if (want && !this.inside) {
      history.pushState('inside', '');
      this.inside = true;
    }
  }

  change(patch: Partial<Settings>): void {
    const before = this.settings;
    this.settings = { ...before, ...patch };
    saveSettings(this.settings);
    this.apply();
    if (patch.language !== undefined && patch.language !== before.language) {
      this.line = { at: -9, text: '' };
      this.resize();
    }
    // The settings show their own changes; any other menu is built anew.
    if (patch.language || ((patch.music || patch.effects) && this.path[this.path.length - 1]?.name !== 'settings')) this.renew();
  }

  /** The key M: the music off, then the sounds too, then everything again. */
  private quieter(): void {
    const { effects, music } = this.settings;
    const all = !music.on && !effects.on;
    this.change(all ? { effects: { ...effects, on: true }, music: { ...music, on: true } } : music.on ? { music: { ...music, on: false } } : { effects: { ...effects, on: false } });
    if (this.path[this.path.length - 1]?.name === 'settings') this.renew();
    this.toast.textContent = all ? this.t.allSound : this.settings.effects.on ? this.t.noMusic : this.t.silence;
    this.toast.hidden = false;
    clearTimeout(this.toasting);
    this.toasting = window.setTimeout(() => (this.toast.hidden = true), 1600);
  }

  /** The menu on the screen, if any, with the new settings and the focus where it was. */
  private renew(): void {
    if (this.free) return;
    const at = [...this.panel.querySelectorAll('[data-nav]')].indexOf(document.activeElement as HTMLElement);
    this.show(false);
    this.panel.querySelectorAll<HTMLElement>('[data-nav]')[at]?.focus({ preventScroll: true });
  }

  private apply(): void {
    const { settings: s } = this;
    this.language = pickLanguage(s.language);
    this.t = STRINGS[this.language];
    document.documentElement.lang = this.language;
    document.title = this.t.title;
    this.hud.setText(this.t);
    this.hud.setMusic(s.music.on, this.t);
    this.sound.configure(s.effects, s.music);
    this.counter.hidden = !s.fps && new URLSearchParams(location.search).get('fps') !== '1';
  }

  private resize(): void {
    const s = getComputedStyle(this.probe);
    const px = (v: string): number => parseFloat(v) || 0;
    const [w, hgt] = [innerWidth, innerHeight];
    const kind = this.layout?.kind;
    this.layout = computeLayout(w, hgt, television, { top: px(s.paddingTop), right: px(s.paddingRight), bottom: px(s.paddingBottom), left: px(s.paddingLeft) });
    const l = this.layout;
    this.root.style.setProperty('--text', `${l.text}px`);
    this.root.style.setProperty('--pad', `${l.pad}px`);
    this.root.dataset.kind = l.kind;
    this.scene.resize(w, hgt, this.quality.scale(w, hgt));
    this.hud.layout(l);
    this.score.layout(l.score);
    this.scene.place({ inset: l.inset, gauge: l.gauge, text: l.text }, this.t.zones);
    if (kind !== undefined && !this.free && this.path[this.path.length - 1]!.name === 'rules') this.show();
  }

  // ---- Matches and exercises ----

  names(r: MatchRecord): [string, string] {
    if (r.sides.every((s) => s.kind === 'human')) return this.t.teams;
    return r.sides.map((s) => (s.kind === 'human' ? this.t.you : this.t.rivals[RIVALS[s.level]!.id].name)) as [string, string];
  }
  private who(team: Team): Who {
    const { sides } = this.match!.record;
    return sides[team].kind === 'bot' ? 'rival' : sides.every((s) => s.kind === 'human') ? 'team' : 'you';
  }

  play(level: number): void {
    this.change({ rival: level });
    // The very first match is on even ice.
    const even = Object.keys(this.notebook.rivals).length === 0;
    this.begin({ version: 1, seed: randomSeed(), ends: this.settings.ends, sides: [{ kind: 'human' }, { kind: 'bot', level }], ...(even ? { even } : {}), throws: [] });
  }

  daily(): void {
    const day = today();
    if (this.saved?.day === day) {
      this.resume();
      return;
    }
    const seed = daySeed(day);
    this.begin({ version: 1, seed, ends: 4, sides: [{ kind: 'human' }, { kind: 'bot', level: mix(seed, 5) % RIVALS.length }], day, throws: [] });
  }

  two(): void {
    const person: Side = { kind: 'human' };
    this.begin({ version: 1, seed: randomSeed(), ends: this.settings.ends, sides: [person, person], throws: [] });
  }

  resume(): void {
    if (this.saved) this.begin(this.saved);
  }

  rematch(): void {
    const { record } = this.match!;
    this.begin({ version: 1, seed: randomSeed(), ends: record.ends, sides: record.sides, throws: [] });
  }

  private begin(record: MatchRecord): void {
    const lane = this.lane;
    this.practice = null;
    this.match?.leave();
    this.line = { at: -9, text: '' };
    if (!this.settings.met) this.change({ met: true });
    if (parseAddress(location.search)?.seed !== record.seed) this.forget();
    this.match = new Match(structured(record), {
      tell: (e) => this.hear(e),
      save: (r) => {
        this.saved = r;
        saveMatch(r);
      },
      changed: () => this.changed(),
      choose: (r) => this.bots.choose(r),
    }, lane ? { aim: lane.aim, pull: lane.pull, rot: lane.rot } : undefined);
    this.scene.setPond(this.match.pond);
    this.scene.settle();
    const foe = record.sides.find((s) => s.kind === 'bot');
    this.scene.guest = null;
    if (foe?.kind === 'bot') {
      const { match } = this;
      void emblemPicture(RIVALS[foe.level]!.id).then((p) => match === this.match && (this.scene.guest = p), () => undefined);
    }
    this.panel.hidden = true;
    this.match.start();
    if (this.free) this.close();
  }

  exercise(index: number): void {
    const { lane } = this;
    this.match?.leave();
    this.match = null;
    this.scene.guest = null;
    this.practice = new Practice(index, (e) => this.hear(e), lane ?? undefined);
    this.scene.setPond(this.practice.pond);
    this.close();
  }

  private rack(): void {
    this.practice?.rack();
    this.close();
  }

  replay(): void {
    const { match } = this;
    if (!match) return;
    const end = match.lastNews?.type === 'end' && match.phase === 'summary' ? match.lastNews.end : null;
    const i = match.decisive(end);
    if (i < 0) return;
    this.close();
    match.replay(i);
  }

  /** To the main menu; the match waits there. */
  leave(): void {
    this.match?.leave();
    this.match = this.practice = null;
    this.saved = loadMatch() ?? (this.saved && this.saved.throws.length > 0 ? this.saved : null);
    this.scene.guest = null;
    this.forget();
    this.open('home');
  }

  /** The address stops pointing at a certain match. */
  private forget(): void {
    if (!location.search.includes('seed=')) return;
    const q = new URLSearchParams(location.search);
    for (const k of ['seed', 'rival', 'ends']) q.delete(k);
    history.replaceState(history.state, '', `${location.pathname}${q.toString() ? `?${q}` : ''}`);
  }

  private launch(): void {
    this.made++;
    if (this.match) this.match.launch();
    else {
      const { lane } = this.practice!;
      if (lane.phase !== 'aim') return;
      lane.launch({ aim: round(lane.aim, 4), d: round(lengthOf(lane.pull), 3), rot: lane.rot, seed: Math.floor(Math.random() * 1e9) });
      this.refresh();
    }
  }

  /** The match has moved on to another phase. */
  private changed(): void {
    const m = this.match;
    if (!m) return;
    this.counting = m.phase === 'summary' || m.phase === 'over' || (m.phase === 'aim' && this.settings.hints && m.state.phase === 'end') ? new Set(standing(m.lane.rest).counting) : null;
    if (m.phase === 'aim') this.controls.begin();
    if (m.phase === 'look' && m.state.phase === 'over') this.finished(m);
    if (m.phase === 'summary' && m.lastNews?.type === 'end' && m.lastNews.result.team !== null && this.who(m.lastNews.result.team) !== 'rival') this.sound.good();
    if (m.phase === 'over') {
      if (this.who(m.state.winner!) !== 'rival') this.sound.win();
      this.open('result');
    } else this.refresh();
  }

  private finished(m: Match): void {
    this.saved = null;
    saveMatch(null);
    // Read anew: another tab may have written into it.
    this.notebook = note(loadNotebook(), m.record, m.state.score, m.state.winner!);
    saveNotebook(this.notebook);
  }

  private hear(e: LaneEvent): void {
    const lane = this.lane!;
    const pan = lane.me.x * 0.25;
    if (e.type === 'launch') this.sound.launch(e.power);
    else if (e.type === 'hit') {
      this.sound.hit(e.speed, pan);
      if (e.speed > 0.5) this.scene.burst(lane.me.x, lane.me.y + 0.16, Math.min(1.5, e.speed));
    } else if (e.type === 'block') this.sound.thud(e.speed, pan);
    else if (e.type === 'stop' && this.quality.settle()) this.resize();
  }

  // ---- What is written over the ice ----

  /** Brings the hint, the buttons and the score in line with the state of the game. */
  private refresh(): void {
    const { hud } = this;
    const lane = this.lane;
    const shown = lane !== null && this.free;
    hud.root.hidden = !shown;
    this.score.root.hidden = !this.match || !(this.free || this.path[0]?.name === 'pause');
    this.advice = null;
    if (this.match) {
      const m = this.match;
      const busy = m.phase === 'aim' || m.phase === 'think' || m.phase === 'throw' || m.phase === 'replay';
      this.score.show(this.t, m.shown, this.names(m.record), busy ? m.lane.team : null, m.record.ends);
    }
    if (!shown) return;
    hud.setSpin(lane.rot, television && this.controls.step === 'spin');
    if (this.practice) this.refreshPractice(this.practice);
    else this.refreshMatch(this.match!);
  }

  private how(): string {
    const { how } = this.t;
    return television ? (this.controls.step === 'spin' ? how.remoteSpin : how.remoteAim) : this.touch ? how.touch : how.mouse;
  }
  private brush(): Note {
    const { brush } = this.t;
    return { title: `${brush.title}.`, text: television ? brush.remote : this.touch ? brush.touch : brush.mouse };
  }
  private metres(d: number | null): string {
    return d === null || d === Infinity ? this.t.missed : this.t.metres(number(d, 2, this.language));
  }

  private refreshPractice(practice: Practice): void {
    const { t, hud } = this;
    const { lane, report } = practice;
    if (report) {
      const last = practice.index === TASKS.length - 1;
      hud.mode('still');
      hud.say({ title: t.reports[report.id], text: `${lane.me.out ? '' : t.toCentre(number(report.distance, 2, this.language))} ${report.ok ? '' : t.change}`.trim(), tone: report.ok ? 'good' : 'plain' });
      hud.offer([
        { label: t.again, run: () => this.rack(), main: !report.ok },
        { label: last ? t.finish : t.next, run: () => (last ? this.leave() : this.exercise(practice.index + 1)), main: report.ok },
      ]);
      return;
    }
    hud.offer([]);
    if (lane.phase === 'aim') {
      hud.mode(this.controls.pulling ? 'pull' : 'aim');
      hud.say({ title: t.tasks[practice.task.id].goal, text: this.how() });
    } else {
      hud.mode('slide');
      hud.say(this.brush());
    }
  }

  private refreshMatch(m: Match): void {
    const { t, hud } = this;
    const { hints } = this.settings;
    const { lane } = m;
    const names = this.names(m.record);
    const people = m.record.sides.every((s) => s.kind === 'human');
    if (m.phase !== 'summary') hud.offer([]);
    if (m.phase === 'aim') {
      hud.mode(this.controls.pulling ? 'pull' : 'aim');
      const own = m.record.throws.filter((_, i) => m.states[i]!.turn === lane.team).length;
      const hint = hints ? advise(m.state, lane.team, m.pond, people ? 99 : own) : null;
      const lesson = hints && this.made < LESSONS;
      this.advice = hint?.spot ?? null;
      const title = people ? `${t.turnOf(names[lane.team])}.` : undefined;
      if (lesson && m.state.phase !== 'end') hud.say({ title: t.hints[hint!.id], text: this.how() });
      else if (television && this.controls.step === 'spin' && lesson) hud.say({ title, text: this.how() });
      else hud.say(hint ? { title, text: t.hints[hint.id] } : title ? { title } : null);
    } else if (m.phase === 'think' || (m.phase === 'throw' && m.isBot(lane.team))) {
      hud.mode('watch');
      const text = this.speak(m);
      const hurry = m.phase === 'throw' && hints && m.record.throws.length < 6 ? (television ? t.hurry.remote : t.hurry.press) : '';
      hud.say(text ? { title: `${names[lane.team]}:`, text } : hurry ? { text: hurry } : null);
    } else if (m.phase === 'throw') {
      hud.mode('slide');
      hud.say(hints && this.made <= LESSONS ? this.brush() : null);
    } else if (m.phase === 'look') {
      hud.mode('watch');
      const { me, others } = lane;
      const before = m.states[m.states.length - 2]!;
      const after: Rest[] = [...others, ...(me.out ? [] : [{ x: me.x, y: me.y, team: lane.team, ang: 0 }])];
      const o = outcome(before.stones, inPlay(after), me, lane.team);
      const duel = before.phase !== 'end' && o.distance !== null;
      const said = this.comment(m, o.id);
      if (said) hud.say({ title: `${names[lane.team]}:`, text: said });
      else if (duel) hud.say({ text: t.toCentre(number(distance(me), 2, this.language)) });
      else hud.say({ title: t.outcomes[o.id], text: o.distance === null ? '' : t.toCentre(number(o.distance, 2, this.language)), tone: o.id === 'centre' && !m.isBot(lane.team) ? 'good' : 'plain' });
    } else if (m.phase === 'summary') this.refreshSummary(m, names);
    else if (m.phase === 'replay') {
      hud.mode('watch');
      hud.say({ text: t.replaying });
    }
  }

  private refreshSummary(m: Match, names: [string, string]): void {
    const { t, hud } = this;
    const n = m.lastNews!;
    hud.mode('still');
    const go = { label: t.next, run: () => m.skip(), main: true };
    if (n.type === 'end') {
      const { team, points } = n.result;
      const next = m.state;
      hud.say({
        title: team === null ? `${t.blank}.` : `${t.took(this.who(team), names[team], points)}.`,
        text: next.phase === 'extra' ? t.tied(next.score.join(':')) : t.starts(this.who(next.turn), names[next.turn]),
        tone: team !== null && this.who(team) !== 'rival' ? 'good' : 'plain',
      });
      hud.offer(m.decisive(n.end) >= 0 ? [go, { label: t.replay, run: () => this.replay() }] : [go]);
      return;
    }
    hud.offer([go]);
    const both = `${names[0]}: ${this.metres(n.draws[0])}. ${names[1]}: ${this.metres(n.draws[1])}.`;
    if (n.type === 'opening') {
      const who = this.who(n.hammer);
      hud.say({ title: `${who === 'team' ? t.lastThrowTeam(names[n.hammer]) : t.lastThrow(who, names[n.hammer])}.`, text: both, tone: who === 'rival' ? 'plain' : 'good' });
    } else hud.say({ title: t.tiedAgain, text: both });
  }

  /** What the rival says before a throw: about every other time. */
  private speak(m: Match): string {
    const at = m.record.throws.length;
    if (this.line.at === at) return this.line.text;
    const side = m.record.sides[m.state.turn];
    if (side.kind !== 'bot' || !m.answer) return '';
    const talk = this.t.talk[RIVALS[side.level]!.id];
    const dice = mix(m.record.seed, 303, at) >>> 0;
    const lines = at < 2 ? talk.start : talk[m.answer.plan.kind];
    const silent = !lines || (at >= 2 && (dice % 5 < 2 || this.line.at >= at - 1));
    const text = silent ? '' : lines[(dice >>> 4) % lines.length]!;
    // Not the same words twice running.
    this.line = { at: text && text === this.line.text ? this.line.at : text ? at : this.line.at, text: text && text === this.line.text ? '' : text || this.line.text };
    return this.line.at === at ? this.line.text : '';
  }

  /** What the rival says about the throw that has just been made. */
  private comment(m: Match, id: string): string {
    const at = m.record.throws.length - 1;
    if (!m.isBot(m.lane.team) || m.states[at]!.phase !== 'end' || this.line.at === at) return '';
    const side = m.record.sides[m.lane.team];
    const dice = mix(m.record.seed, 304, at) >>> 0;
    const good = id === 'centre' || id === 'takes';
    const bad = id === 'short' || id === 'gone' || id === 'past';
    if (side.kind !== 'bot' || (!good && !bad) || dice % 3 > 0) return '';
    const lines = this.t.talk[RIVALS[side.level]!.id][good ? 'good' : 'bad'];
    return lines[(dice >>> 4) % lines.length]!;
  }

  // ---- Every frame ----

  private loop(t: number): void {
    requestAnimationFrame((n) => this.loop(n));
    if (this.quality.rests(t - this.last)) return;
    const dt = Math.max(0.001, Math.min(0.25, (t - this.last) / 1000));
    this.last = t;
    const lane = this.lane ?? this.idle;
    const live = this.free && this.playing;
    this.quality.frame(dt, live && lane.phase === 'slide');
    if (live) {
      this.controls.frame(dt);
      this.match?.frame(dt * this.rush);
      const before = this.practice?.report ?? null;
      this.practice?.frame(dt * this.rush);
      if (this.practice && this.practice.report !== before) {
        if (this.practice.report?.ok) this.sound.good();
        this.refresh();
      }
    }
    const s = lane.slide;
    const moving = live && lane.phase === 'slide';
    this.sound.frame(moving ? lane.speed : 0, moving && s ? s.sweep : 0, moving && this.inSnow(lane));
    this.sound.calm(!live || (lane.phase !== 'slide' && lane.phase !== 'kick'));
    this.scene.frame(dt, lane, this.extra(lane), !live && this.playing && this.match?.phase !== 'over');
    if (!this.counter.hidden) this.counter.textContent = `${Math.round(this.quality.fps)} · ${Math.round(this.quality.worst)} ms · ${this.scene.size}`;
  }

  /** Where the stone in play is on the page: for the browser checks. */
  get stoneAt(): { x: number; y: number; r: number } | null {
    const lane = this.lane;
    if (!lane || lane.phase === 'idle' || lane.me.out) return null;
    const p = this.scene.cam.project(lane.me.x, lane.me.y);
    const q = this.canvas.width / innerWidth;
    return { x: p.x / q, y: p.y / q, r: (p.k * 0.16) / q };
  }

  private inSnow(lane: Lane): boolean {
    const { x, y } = lane.me;
    return lane.ice.snow.some((s) => ((x - s.x) / s.a) ** 2 + ((y - s.y) / s.b) ** 2 < 1);
  }

  private extra(lane: Lane): Extra {
    const step = television ? this.controls.step : null;
    if (this.practice) return { ...QUIET, aiming: true, gauge: true, house: this.practice.report !== null, step, spot: this.practice.task.spot ?? null };
    const m = this.match;
    if (!m) return { ...QUIET, map: false, cover: this.cover };
    const human = m.phase === 'aim';
    return {
      ...QUIET, aiming: human || (m.phase === 'think' && m.answer !== null) || m.phase === 'replay', gauge: human, step: human ? step : null, team: lane.team,
      house: m.phase === 'look' || m.phase === 'summary' || m.phase === 'over', counting: this.counting, spot: this.advice, ghost: m.ghost,
      map: this.free || m.phase !== 'over', cover: m.phase === 'over' && !this.free ? this.cover : QUIET.cover,
    };
  }
}

/** A copy that shares nothing. (structuredClone came to browsers after Chrome 90.) */
const structured = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
