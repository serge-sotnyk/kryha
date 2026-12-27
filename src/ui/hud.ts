// What lies over the ice during a game: the hint, the spin buttons, the menu
// button and the buttons after a throw. The score is in score.ts.

import type { Rot } from '../core/physics.ts';
import { h, place } from './dom.ts';
import type { Strings } from './i18n.ts';
import { icon, note } from './icons.ts';
import type { Layout } from './layout.ts';

export interface Action { label: string; run: () => void; main?: boolean }
export interface Note { title?: string; text?: string; tone?: 'good' | 'plain' }

/** aim: everything; pull, slide: nothing at the bottom; watch: the hint and the menu; still: the hint and the actions. */
export type HudMode = 'aim' | 'pull' | 'slide' | 'watch' | 'still';

const ARROWS = [
  '<path d="M18.6 15.6A7.4 7.4 0 1 0 5 12.6"/><path d="M1.9 9.6l3.1 3.6 3.6-3"/>',
  '<path d="M12 20V5"/><path d="M7 9.6L12 4.6l5 5"/>',
  '<path d="M5.4 15.6A7.4 7.4 0 1 1 19 12.6"/><path d="M22.1 9.6L19 13.2l-3.6-3"/>',
];

export class Hud {
  readonly root = h('div.hud');
  private readonly note = h('div.note', { role: 'status' });
  private readonly spins: HTMLButtonElement[];
  private readonly spin = h('div.spins', { role: 'group' });
  private readonly menu: HTMLButtonElement;
  private readonly music: HTMLButtonElement;
  readonly actions = h('div.actions');
  private now = '';

  constructor(on: { spin: (r: Rot) => void; menu: () => void; music: () => void }) {
    this.spins = ARROWS.map((a, i) => {
      const b = h('button.round', { type: 'button', tabindex: -1, onclick: () => on.spin((i - 1) as Rot) });
      b.innerHTML = icon(a);
      return b;
    });
    this.spin.append(...this.spins);
    this.menu = h('button.round.menu', { type: 'button', tabindex: -1, onclick: on.menu });
    this.menu.innerHTML = icon('<path d="M5 7.5h14M5 12h14M5 16.5h14"/>');
    this.music = h('button.round.music', { type: 'button', tabindex: -1, onclick: on.music });
    this.root.append(this.note, this.spin, this.music, this.menu, this.actions);
  }

  setText(t: Strings): void {
    this.spins.forEach((b, i) => {
      b.setAttribute('aria-label', t.spins[i]!);
      b.title = `${t.spins[i]!} (${'QWE'[i]!})`;
    });
    this.menu.setAttribute('aria-label', t.menu);
  }

  setMusic(on: boolean, t: Strings): void {
    this.music.innerHTML = note(on);
    this.music.setAttribute('aria-label', on ? t.musicOff : t.musicOn);
    this.music.title = on ? `${t.musicOff} (M)` : t.musicOn;
  }

  layout(l: Layout): void {
    const wrap = { ...l.message };
    place(this.note, wrap);
    place(this.spin, l.spin);
    place(this.menu, l.menu);
    place(this.music, l.music);
    // The buttons after a throw take the place of the spin buttons.
    if (l.kind === 'tall') place(this.actions, { ...l.spin, w: l.menu.x - l.spin.x - 8 });
    else place(this.actions, { x: l.message.x, y: l.spin.y, w: l.message.w, h: l.spin.h });
    this.root.dataset.kind = l.kind;
  }

  mode(m: HudMode): void {
    if (this.root.dataset.mode !== m) this.root.dataset.mode = m;
  }

  setSpin(rot: Rot, chosen: boolean): void {
    this.spins.forEach((b, i) => b.setAttribute('aria-pressed', String(i - 1 === rot)));
    this.spin.classList.toggle('chosen', chosen);
  }

  say(n: Note | null): void {
    const key = JSON.stringify(n);
    if (key === this.now) return;
    this.now = key;
    this.note.replaceChildren();
    this.note.hidden = !n;
    if (!n) return;
    const body = h('p');
    if (n.title) body.append(h('b', null, n.title), ' ');
    if (n.text) body.append(n.text);
    this.note.append(body);
    this.note.classList.toggle('good', n.tone === 'good');
  }

  /** Buttons to go on with; the first `main` one gets the focus. */
  offer(list: readonly Action[]): void {
    this.actions.replaceChildren(...list.map((a) => {
      const b = h('button.button', { type: 'button', 'data-nav': true, onclick: a.run }, a.label);
      if (a.main) b.classList.add('main');
      return b;
    }));
    this.root.classList.toggle('offers', list.length > 0);
    const first = this.actions.querySelector<HTMLElement>('.main') ?? this.actions.querySelector<HTMLElement>('button');
    first?.focus({ preventScroll: true });
  }
}
