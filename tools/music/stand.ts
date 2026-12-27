// The page of `npm run music`. It is for the owner, so it speaks Ukrainian;
// it plays with the same code and as loud as the game does.

import { Music } from '../../src/audio/music.ts';
import { CHOSEN, TUNE_IDS, type TuneId } from '../../src/audio/tunes.ts';
import '../../src/ui/fonts.css';

const ABOUT: Record<TuneId, [name: string, text: string]> = {
  evening: ['Вечір', 'Та, що зараз у грі: бандура, повільно й сумно.'],
  morning: ['Ранок', 'Та сама манера, але світла й у півтора раза жвавіша.'],
  thaw: ['Відлига', 'Сопілка над струнами, легка й неспішна.'],
  sleigh: ['Санчата', 'Цимбали, швидка й весела.'],
  dance: ['Коломийка', 'Цимбали, найшвидша, з карпатським ладом.'],
  icicles: ['Бурульки', 'Скляні дзвіночки, прозора, майже без мелодії.'],
  waltz: ['Вальс', 'Дзвіночки й м’які струни, кружляє на три.'],
  road: ['Дорога', 'Самі струни, рівний крок, задумлива.'],
  lullaby: ['Колискова', 'Сопілка, найповільніша й найтихіша.'],
};
const MARKS = { yes: 'Так', maybe: 'Може', no: 'Ні' } as const;
interface Mark { mark?: keyof typeof MARKS; speed?: number; note?: string }

/** With pauses as in a game: so many seconds of quiet for the music, and so many while a stone slides. */
const [QUIET, SLIDE] = [14, 7];

const el = <T extends HTMLElement>(q: string, from: ParentNode = document): T => from.querySelector<T>(q)!;
const [now, turns, game, volume, list, savedAt] = [el('#now'), el<HTMLButtonElement>('#turns'), el<HTMLInputElement>('#game'), el<HTMLInputElement>('#volume'), el('#list'), el('#saved')];

let marks: Partial<Record<TuneId, Mark>> = {};
let ctx: AudioContext | null = null;
let music: Music | null = null;
/** What is played: nothing, one melody, or several by turns. */
let queue: readonly TuneId[] = [];
let since = 0;

const gain = (): number => (Number(volume.value) / 5) ** 1.6 * 0.5;
const speedText = (v: number): string => (v === 1 ? 'як є' : `${v > 1 ? 'швидше' : 'повільніше'} ${Math.round(Math.abs(v - 1) * 100)}%`);

function play(ids: readonly TuneId[]): void {
  queue = ids;
  if (ids.length === 0) return;
  if (!ctx || !music) {
    ctx = new AudioContext();
    music = new Music(ctx, gain(), ids);
    for (const id of TUNE_IDS) music.speeds[id] = marks[id]?.speed ?? 1;
  }
  void ctx.resume();
  since = ctx.currentTime;
  music.choose(ids);
}

async function save(id: TuneId, patch: Mark): Promise<void> {
  marks[id] = { ...marks[id], ...patch };
  try {
    const r = await fetch('/kryha/marks', { method: 'POST', body: JSON.stringify({ id, ...marks[id] }) });
    if (!r.ok) throw new Error(String(r.status));
    savedAt.textContent = `Збережено: ${ABOUT[id][0]}.`;
  } catch {
    savedAt.textContent = 'Не збереглося: стенд не запущений. Запусти npm run music і познач ще раз.';
  }
  show();
}

const cards = new Map<TuneId, HTMLElement>();
for (const [i, id] of TUNE_IDS.entries()) {
  const card = document.createElement('article');
  const [name, text] = ABOUT[id];
  card.innerHTML = `
    <button class="play" type="button"></button>
    <div><h2>${i + 1}. ${name}</h2><p>${text}</p></div>
    <div class="marks" role="group" aria-label="Чи годиться як фон">${Object.entries(MARKS).map(([m, t]) => `<button type="button" data-mark="${m}">${t}</button>`).join('')}</div>
    <div class="more">
      <label>Темп <input type="range" min="0.6" max="1.5" step="0.05"><output></output></label>
      <input type="text" maxlength="300" placeholder="Що не так або що сподобалося" aria-label="Нотатка: ${name}">
    </div>`;
  el('.play', card).onclick = () => play(queue.length === 1 && queue[0] === id ? [] : [id]);
  for (const b of card.querySelectorAll<HTMLElement>('[data-mark]')) {
    const m = b.dataset.mark as keyof typeof MARKS;
    b.onclick = () => void save(id, { mark: marks[id]?.mark === m ? undefined : m });
  }
  const speed = el<HTMLInputElement>('[type=range]', card);
  speed.oninput = () => (el('output', card).textContent = speedText(Number(speed.value)));
  speed.onchange = () => {
    if (music) music.speeds[id] = Number(speed.value);
    if (queue.length === 1 && queue[0] === id) play(queue); // from the beginning, to compare
    void save(id, { speed: Number(speed.value) });
  };
  const note = el<HTMLInputElement>('[type=text]', card);
  note.onchange = () => void save(id, { note: note.value.trim() });
  cards.set(id, card);
  list.append(card);
}

/** The marks on the cards. */
function show(): void {
  for (const [id, card] of cards) {
    const m = marks[id] ?? {};
    for (const b of card.querySelectorAll<HTMLElement>('[data-mark]')) b.setAttribute('aria-pressed', String(b.dataset.mark === m.mark));
    el<HTMLInputElement>('[type=range]', card).value = String(m.speed ?? 1);
    el('output', card).textContent = speedText(m.speed ?? 1);
    const note = el<HTMLInputElement>('[type=text]', card);
    if (document.activeElement !== note) note.value = m.note ?? '';
  }
}

const liked = (): TuneId[] => TUNE_IDS.filter((id) => marks[id]?.mark === 'yes');
turns.onclick = () => {
  const ids = liked();
  if (ids.length > 0) play(ids);
  else savedAt.textContent = now.textContent = 'Спершу познач щось словом «Так»';
};
volume.oninput = () => {
  if (music) music.volume = gain();
};
window.addEventListener('keydown', (e) => {
  const at = e.target as HTMLElement;
  if (at.matches('[type=text]') || e.ctrlKey || e.metaKey || e.altKey) return;
  const id = TUNE_IDS[Number(e.key) - 1];
  if (id) play([id]);
  else if (e.code === 'Space' && !at.matches('button, [type=checkbox]')) {
    e.preventDefault();
    play([]);
  }
});

let shown = '';
function tick(): void {
  if (!ctx || !music) return;
  const slide = game.checked && (ctx.currentTime - since) % (QUIET + SLIDE) > QUIET;
  music.frame(queue.length > 0 && !slide);
  const id = queue.length > 0 ? music.playing : null;
  const text = id === null ? 'Тиша' : slide ? 'Камінь їде, музика мовчить' : `Грає: ${ABOUT[id][0]}`;
  if (text + id === shown) return;
  shown = text + id;
  now.textContent = text;
  for (const [k, card] of cards) {
    card.classList.toggle('on', k === id);
    const alone = queue.length === 1 && queue[0] === k;
    const b = el('.play', card);
    b.textContent = alone ? '■' : '▶';
    b.setAttribute('aria-label', `${alone ? 'Зупинити' : 'Слухати'}: ${ABOUT[k][0]}`);
  }
}
for (const [k, card] of cards) [el('.play', card).textContent, el('.play', card).ariaLabel] = ['▶', `Слухати: ${ABOUT[k][0]}`];
// A timer, not frames: the music goes on when the page is in the background.
setInterval(tick, 50);

try {
  marks = (await (await fetch('/kryha/marks')).json()) as typeof marks;
} catch {
  savedAt.textContent = 'Оцінки не завантажилися.';
}
if (Object.keys(marks).length === 0) for (const id of CHOSEN) marks[id] = { mark: 'yes' };
show();
