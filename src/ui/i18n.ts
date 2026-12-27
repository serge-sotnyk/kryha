// All the texts of the game, in both languages side by side.

import type { ReportId, TaskId } from '../game/practice.ts';

export type Language = 'uk' | 'en';

const uk = {
  title: 'Крига',
  tagline: 'керлінг на сільському ставку',
  play: 'Грати',
  practice: 'Вправи',
  back: 'Назад',
  menu: 'Меню',
  goOn: 'Продовжити',
  home: 'На головну',
  zones: { guard: 'захист', house: 'дім', out: 'вибити' },
  spins: ['Обертання вліво', 'Без обертання', 'Обертання вправо'],
  spinNotes: ['Наприкінці камінь зверне ліворуч.', 'У середньому прямо, але камінь може вильнути.', 'Наприкінці камінь зверне праворуч.'],
  how: {
    mouse: 'Тягни мишкою вниз і вбік, відпусти. Shift робить рух точнішим. Обертання: Q, W, E або коліщатко.',
    touch: 'Тягни палець униз і вбік, відпусти.',
    remoteSpin: '← → обертання, OK далі',
    remoteAim: '← → мітла, ↑ ↓ сила, OK кинути',
  },
  brush: {
    title: 'Тепер щітка',
    mouse: 'Води мишкою туди-сюди або тримай ↑: камінь пройде далі й пряміше. Навскіс або ← →: візьме вбік.',
    touch: 'Швидко води пальцем туди-сюди: камінь пройде далі й пряміше. Навскіс: візьме вбік.',
    remote: '↑ або OK: далі й пряміше. ← →: убік.',
  },
  tasks: {
    draw: { name: 'Порожній дім', goal: 'Зупини камінь якнайближче до центру.' },
    guard: { name: 'За захист', goal: 'Обійди чужий камінь і сховайся за ним.' },
    hit: { name: 'Вибити', goal: 'Вибий чужий камінь із дому, а свій залиш.' },
    snow: { name: 'Сніг', goal: 'Сніг гальмує. Обійди його або протри щіткою.' },
    slant: { name: 'Навскіс', goal: 'Три навскіс праворуч і зупини камінь у колі на схемі.' },
  } satisfies Record<TaskId, { name: string; goal: string }>,
  reports: {
    out: 'Камінь вилетів за межі.', short: 'Не доїхав до межі.', centre: 'Точно в центр!', good: 'Гарний кидок!', near: 'Далеченько від центру.',
    hidden: 'Сховався за захистом!', touched: 'Зачепив захист.', open: 'У домі, але відкритий.', past: 'Повз дім.',
    cleared: 'Вибив і лишився!', bothGone: 'Вибив, але й твій вилетів.', stays: 'Чужий камінь досі в домі.',
    steered: 'Щітка довела!', notSteered: 'Доїхав сам. А тепер зі щіткою.', missedSpot: 'Не в те коло.',
  } satisfies Record<ReportId, string>,
  toCentre: (m: string) => `${m} м до центру.`,
  change: 'Зміни щось одне й кинь ще раз.',
  again: 'Ще раз',
  next: 'Далі',
  finish: 'Готово',
};

export type Strings = typeof uk;

const en: Strings = {
  title: 'Kryha',
  tagline: 'curling on a village pond',
  play: 'Play',
  practice: 'Exercises',
  back: 'Back',
  menu: 'Menu',
  goOn: 'Continue',
  home: 'Main menu',
  zones: { guard: 'guard', house: 'house', out: 'knock out' },
  spins: ['Spin to the left', 'No spin', 'Spin to the right'],
  spinNotes: ['The stone turns left towards the end.', 'Straight on average, but the stone may wander.', 'The stone turns right towards the end.'],
  how: {
    mouse: 'Drag down and aside, let go. Shift makes it finer. Spin: Q, W, E or the wheel.',
    touch: 'Drag your finger down and aside, let go.',
    remoteSpin: '← → spin, OK to go on',
    remoteAim: '← → broom, ↑ ↓ strength, OK to throw',
  },
  brush: {
    title: 'Now the brush',
    mouse: 'Move the mouse to and fro, or hold ↑: the stone goes farther and straighter. Slanted, or ← →: it goes aside.',
    touch: 'Rub quickly to and fro: the stone goes farther and straighter. Slanted: it goes aside.',
    remote: '↑ or OK: farther and straighter. ← →: aside.',
  },
  tasks: {
    draw: { name: 'Empty house', goal: 'Stop the stone as near to the centre as you can.' },
    guard: { name: 'Behind a guard', goal: 'Go round the other stone and hide behind it.' },
    hit: { name: 'Knock out', goal: 'Knock the other stone out of the house and keep yours in.' },
    snow: { name: 'Snow', goal: 'Snow brakes. Go round it or sweep through.' },
    slant: { name: 'Slanted', goal: 'Sweep slanted to the right and stop in the circle on the map.' },
  },
  reports: {
    out: 'The stone flew off the sheet.', short: 'It did not reach the line.', centre: 'Right in the centre!', good: 'A good throw!', near: 'Rather far from the centre.',
    hidden: 'Hidden behind the guard!', touched: 'It touched the guard.', open: 'In the house, but in the open.', past: 'Past the house.',
    cleared: 'Knocked out, and yours stays!', bothGone: 'Knocked out, but yours is gone too.', stays: 'The other stone is still in the house.',
    steered: 'The brush did it!', notSteered: 'It came by itself. Now with the brush.', missedSpot: 'Not in that circle.',
  },
  toCentre: (m) => `${m} m to the centre.`,
  change: 'Change one thing and throw again.',
  again: 'Again',
  next: 'Next',
  finish: 'Done',
};

export const STRINGS: Record<Language, Strings> = { uk, en };

export type LanguageSetting = 'auto' | Language;

/** The game speaks Ukrainian unless the browser asks for another language. */
export function pickLanguage(setting: LanguageSetting): Language {
  if (setting !== 'auto') return setting;
  const wanted = navigator.languages.length > 0 ? navigator.languages : [navigator.language];
  for (const l of wanted) {
    const two = l.slice(0, 2).toLowerCase();
    if (two === 'uk' || two === 'en') return two;
  }
  return 'en';
}

export const number = (v: number, digits: number, language: Language): string => {
  const s = v.toFixed(digits).replace('-', '−');
  return language === 'uk' ? s.replace('.', ',') : s;
};
