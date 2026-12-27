// The menus. Every screen is built anew when it opens; what its buttons do
// is up to the page (app.ts). All of them fit without scrolling, from a
// small phone to a television, and are walked with arrows, OK and Back.

import { VOLUMES } from '../audio/sound.ts';
import type { MatchRecord } from '../core/record.ts';
import { stateOf } from '../core/record.ts';
import { RIVALS } from '../core/rivals.ts';
import type { Match } from '../game/match.ts';
import { dayOf } from '../game/address.ts';
import { TASKS } from '../game/practice.ts';
import type { Notebook, Settings } from '../game/storage.ts';
import { applyUpdate, canInstall, fullscreenAvailable, install, packaged, television, toggleFullscreen, updateReady } from '../platform/app.ts';
import { h } from './dom.ts';
import { emblem } from './emblems.ts';
import { figure } from './figures.ts';
import type { Language, Strings } from './i18n.ts';
import { note, speaker } from './icons.ts';
import type { Layout } from './layout.ts';
import { mark } from './score.ts';
import { button, choice, volume } from './widgets.ts';

export type ScreenName = 'home' | 'first' | 'rivals' | 'exercises' | 'rules' | 'notebook' | 'settings' | 'pause' | 'result';

export interface Host {
  readonly t: Strings;
  readonly language: Language;
  readonly settings: Settings;
  readonly notebook: Notebook;
  readonly saved: MatchRecord | null;
  readonly match: Match | null;
  readonly layout: Layout | null;
  /** A match or an exercise is under the menu. */
  readonly playing: boolean;
  /** Names of the two sides. */
  names(r: MatchRecord): [string, string];
  change(patch: Partial<Settings>): void;
  open(name: ScreenName, page?: number): void;
  back(): void;
  resume(): void;
  play(level: number): void;
  daily(): void;
  two(): void;
  exercise(index: number): void;
  rematch(): void;
  replay(): void;
  leave(): void;
}

/** A line of a menu: big words, a smaller line under them, a stone in front of the one in focus. */
function item(label: string, run: () => void, sub = '', first = false): HTMLButtonElement {
  return h('button.item', { type: 'button', 'data-nav': true, 'data-default': first, onclick: run }, h('span.words', null, h('b', null, label), sub ? h('small', null, sub) : null));
}

const head = (title: string): HTMLElement => h('h2', null, title);
const foot = (...children: HTMLElement[]): HTMLElement => h('div.foot', null, ...children);
const backButton = (o: Host): HTMLElement => button(o.t.back, () => o.back());

/** The other language, in its own words, the music and the sounds: at hand from the first screen, without the settings. */
function quick(o: Host): HTMLElement {
  const { t, settings: s } = o;
  const other = o.language === 'uk' ? 'en' : 'uk';
  const language = button(t.languages[other], () => o.change({ language: other }));
  language.lang = other;
  const toggle = (picture: string, label: string, run: () => void, kind: string): HTMLElement => {
    const sign = h('span');
    sign.innerHTML = picture;
    const b = button(sign, run, `sign ${kind}`);
    b.setAttribute('aria-label', label);
    b.title = label;
    return b;
  };
  const { music, effects } = s;
  return h('div.quick', null, language, h('div.pair', null,
    toggle(note(music.on), music.on ? t.musicOff : t.musicOn, () => o.change({ music: { ...music, on: !music.on } }), 'music'),
    toggle(speaker(effects.on), effects.on ? t.soundOff : t.soundOn, () => o.change({ effects: { ...effects, on: !effects.on } }), 'speaker')));
}

const picture = (id: (typeof RIVALS)[number]['id']): HTMLElement => {
  const el = h('span.object');
  el.innerHTML = emblem(id);
  return el;
};

/** The rival and the score of today's pond, if it has been played. */
export const today = (): string => dayOf(new Date());

const SCREENS: Record<ScreenName, (o: Host, page: number) => HTMLElement> = {
  home(o) {
    const { t, saved } = o;
    const items: HTMLElement[] = [];
    if (saved) {
      const s = stateOf(saved);
      const names = o.names(saved);
      const who = saved.sides.every((x) => x.kind === 'human') ? t.two : t.versus(names[saved.sides[0].kind === 'bot' ? 0 : 1]);
      items.push(item(t.goOn, () => o.resume(), s.phase === 'opening' ? t.savedStart(who) : t.savedMatch(who, s.end + 1, s.score.join(':')), true));
    }
    const day = today();
    const [, m, d] = day.split('-').map(Number) as [number, number, number];
    const was = o.notebook.days[day];
    items.push(
      item(t.play, () => o.open('rivals'), '', !saved),
      item(t.daily, () => o.daily(), was ? `${t.day(d, m)}, ${t.todayWas(was.score.join(':'))}` : t.day(d, m)),
      item(t.two, () => o.two()),
      item(t.practice, () => o.open('exercises')),
      item(t.rules, () => o.open('rules')),
      item(t.notebook, () => o.open('notebook')),
      item(t.settings, () => o.open('settings')),
    );
    return h('div.sheet.home', null, quick(o), h('header', null, h('h1', null, t.title), h('p.tagline', null, t.tagline)), h('nav.items', null, ...items));
  },

  first(o) {
    const { t } = o;
    return h('div.sheet.first', null, quick(o), h('h1', null, t.title), h('div.body', null, head(t.first.title), h('p', null, t.first.text)),
      h('nav.items', null, item(t.first.learn, () => o.open('rules'), '', true), item(t.first.skip, () => o.open('home'))));
  },

  rivals(o) {
    const { t, notebook, settings } = o;
    const cards = RIVALS.map((r, i) => {
      const tally = notebook.rivals[r.id];
      return h('button.rival', { type: 'button', 'data-nav': true, 'data-default': i === settings.rival, onclick: () => o.play(i) }, picture(r.id),
        h('span.words', null, h('b', null, t.rivals[r.id].full), h('small', null, t.rivals[r.id].manner)), tally ? h('span.tally', null, t.tally(...tally)) : null);
    });
    return h('div.sheet.wide.rivals', null, head(t.chooseRival), h('div.cards', null, ...cards),
      foot(backButton(o), choice(t.length, ([2, 4] as const).map((value) => ({ value, label: t.lengths[value]! })), settings.ends, (ends) => o.change({ ends }))));
  },

  exercises(o) {
    const { t } = o;
    return h('div.sheet.exercises', null, head(t.practice), h('nav.items', null, ...TASKS.map((x, i) => item(t.tasks[x.id].name, () => o.exercise(i), t.tasks[x.id].goal, i === 0))), foot(backButton(o)));
  },

  rules(o, page) {
    const { t, layout } = o;
    const { title, text } = t.rulesPages[page]!;
    const last = page === t.rulesPages.length - 1;
    const size = layout?.text ?? 16;
    const w = layout?.kind === 'tall' ? Math.min(innerWidth * 0.34, innerHeight * 0.17) : Math.min(innerHeight * 0.27, size * 13);
    const next = last
      ? o.playing ? button(t.finish, () => o.back(), 'main') : button(t.toPractice, () => o.open('exercises'), 'main')
      : button(t.next, () => o.open('rules', page + 1), 'main');
    next.dataset.default = '';
    return h('div.sheet.rules', null, figure(page, Math.round(w)),
      h('div.body', null, h('p.count', null, `${page + 1} / ${t.rulesPages.length}`), head(title), h('p', null, text), foot(next, ...(page === 0 ? [backButton(o)] : [button(t.previous, () => o.open('rules', page - 1)), button(t.menu, () => o.back())]))));
  },

  notebook(o) {
    const { t, notebook } = o;
    const rows = RIVALS.map((r) => {
      const tally = notebook.rivals[r.id];
      return h('li', null, picture(r.id), h('span.words', null, t.rivals[r.id].name), h('span.tally', null, tally ? t.tally(...tally) : '·'));
    });
    const days = Object.entries(notebook.days).sort(([a], [b]) => (a < b ? 1 : -1)).slice(0, 4).map(([day, r]) => {
      const [, m, d] = day.split('-').map(Number) as [number, number, number];
      return h('li', null, h('span.words', null, t.day(d, m), h('small', null, t.rivals[RIVALS[r.rival]!.id].name)), h('span.tally', null, t.tally(...r.score)));
    });
    return h('div.sheet.wide.notebook', null, head(t.notebook), h('p.about', null, t.bookNote),
      h('div.book', null, h('ul.page', null, ...rows), h('div.page', null, h('h3', null, t.bookDays), days.length > 0 ? h('ul', null, ...days) : h('p', null, t.bookNoDays))), foot(backButton(o)));
  },

  settings(o) {
    const { t, settings: s } = o;
    const flag = (label: string, key: 'hints' | 'fps'): HTMLElement =>
      choice(label, [{ value: true, label: t.yes }, { value: false, label: t.no }], s[key], (v) => o.change({ [key]: v }));
    const extra: HTMLElement[] = [];
    if (television || packaged) extra.push(flag(t.counter, 'fps'));
    const buttons: HTMLElement[] = [];
    if (updateReady()) buttons.push(button(t.update, () => applyUpdate()));
    if (canInstall()) buttons.push(button(t.install, () => void install()));
    if (fullscreenAvailable() && !television) buttons.push(button(t.fullscreen, () => void toggleFullscreen()));
    return h('div.sheet.settings', null, head(t.settings), h('div.rows', null,
      volume(t.effects, VOLUMES, s.effects, (effects) => o.change({ effects })),
      volume(t.music, VOLUMES, s.music, (music) => o.change({ music })),
      flag(t.hintsLabel, 'hints'),
      choice(t.language, (['auto', 'uk', 'en'] as const).map((value) => ({ value, label: t.languages[value] })), s.language, (language) => o.change({ language })),
      ...extra), buttons.length > 0 ? h('div.more', null, ...buttons) : null, foot(backButton(o)));
  },

  pause(o) {
    const { t, match } = o;
    return h('div.sheet.pause', null, h('div.top', null, head(t.pause), quick(o)), match ? h('p.about', null, match.record.day ? t.daily : t.pondNumber(match.record.seed)) : null,
      h('nav.items', null, item(t.goOn, () => o.back(), '', true), item(t.rules, () => o.open('rules')), item(t.settings, () => o.open('settings')), item(t.home, () => o.leave())));
  },

  result(o) {
    const { t, match } = o;
    const { state, record } = match!;
    const names = o.names(record);
    const winner = state.winner!;
    const people = record.sides.every((s) => s.kind === 'human');
    const mine = record.sides[winner].kind === 'human' && !people;
    const foe = record.sides.find((s) => s.kind === 'bot');
    const rival = foe?.kind === 'bot' ? RIVALS[foe.level]! : null;
    const byDraw = state.score[0] === state.score[1];
    const table = h('table.ends');
    const row = (team: 0 | 1): HTMLElement => {
      const name = h('th');
      name.innerHTML = mark(team);
      name.append(names[team]);
      return h('tr', null, name, ...state.table.map((e) => h('td', null, e.team === team ? String(e.points) : '·')), h('td.total', null, String(state.score[team])));
    };
    table.append(row(0), row(1));
    const box = h('div.verdict', null, head(t.wins(people ? 'team' : mine ? 'you' : 'rival', names[winner])), byDraw ? h('p.about', null, t.byDraw) : null, table);
    if (rival) {
      const line = h('blockquote', null, picture(rival.id), h('p', null, mine ? t.talk[rival.id].lost : t.talk[rival.id].won));
      box.append(line);
    }
    const level = foe?.kind === 'bot' ? foe.level : -1;
    const up = mine && !record.day && level < RIVALS.length - 1 ? RIVALS[level + 1]! : null;
    const items = [
      up ? item(t.nextRival(t.rivals[up.id].name), () => o.play(level + 1), '', true) : null,
      record.day ? null : item(t.rematch, () => o.rematch(), '', !up),
      match!.decisive() >= 0 ? item(t.replay, () => o.replay()) : null,
      item(t.home, () => o.leave(), '', !!record.day),
    ].filter((x): x is HTMLButtonElement => x !== null);
    return h('div.sheet.result', null, box, h('nav.items', null, ...items));
  },
};

export const build = (name: ScreenName, o: Host, page = 0): HTMLElement => SCREENS[name](o, page);
