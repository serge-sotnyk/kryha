// The score in the corner: who plays, how many stones they still have, the
// points, the end, and what the end would bring if it finished now.

import type { Team } from '../core/physics.ts';
import { inHouse, standing, THROWS, throwsLeft, type State } from '../core/rules.ts';
import { TEAM } from '../view/stones.ts';
import { h, place } from './dom.ts';
import type { Strings } from './i18n.ts';
import type { Box } from '../view/inset.ts';

/** A stone from above, with the handle of its team. */
export const mark = (team: Team, kind = ''): string =>
  `<svg class="mark ${kind}" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9.4" fill="#3b464f"/><circle cx="10" cy="10" r="6.7" fill="${TEAM[team].main}"/>${
    team === 0 ? '<circle cx="10" cy="10" r="2.4" fill="#5a3d00"/>' : '<path d="M5.4 10h9.2" stroke="#fff" stroke-width="2.8"/>'}</svg>`;

export class Score {
  readonly root = h('div.score');
  private readonly rows: { row: HTMLElement; name: HTMLElement; left: HTMLElement; points: HTMLElement }[];
  private readonly now = h('p.now');
  private key = '';

  constructor() {
    this.rows = ([0, 1] as const).map((team) => {
      const [name, left, points] = [h('span.name'), h('span.left', { 'aria-hidden': true }), h('b.points')];
      const row = h('div.side');
      row.innerHTML = mark(team);
      row.append(name, left, points);
      return { row, name, left, points };
    });
    this.root.append(...this.rows.map((r) => r.row), this.now);
  }

  layout(box: Box): void {
    place(this.root, box);
  }

  /** `turn`: whose throw is on the screen; null when nobody throws. */
  show(t: Strings, s: State, names: readonly [string, string], turn: Team | null, ends: number, points: readonly [number, number] = s.score): void {
    const key = JSON.stringify([t.title, s.phase, s.end, s.shot, s.hammer, points, names, turn, s.stones, s.draws]);
    if (key === this.key) return;
    this.key = key;
    const total = s.phase === 'end' ? THROWS : 1;
    this.rows.forEach((r, i) => {
      const team = i as Team;
      r.name.textContent = names[i]!;
      r.points.textContent = String(points[i]);
      r.row.classList.toggle('turn', turn === team);
      const left = throwsLeft(s, team);
      // The last stone of an end is the dearest one: it has a ring.
      r.left.innerHTML = s.phase === 'over' ? '' : Array.from({ length: total }, (_, k) => `<i class="${k < left ? 'on' : ''}${s.hammer === team && k === 0 ? ' last' : ''}"></i>`).join('');
    });
    let line: string;
    if (s.phase === 'opening') line = t.opening;
    else if (s.phase === 'extra') line = t.extra;
    else if (s.phase === 'over') line = t.finished;
    else {
      const c = standing(s.stones);
      line = `${t.end(s.end + 1, ends)}. ${c.team === null ? (s.stones.some(inHouse) ? t.nowEqual : t.nowEmpty) : t.now(names[c.team]!, c.points)}`;
    }
    this.now.textContent = line;
  }
}
