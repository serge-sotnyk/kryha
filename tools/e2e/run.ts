// Plays the built game in Google Chrome with every kind of control and on
// every size of screen: `npm run build && npm run e2e`. The matches run
// several times faster than life; the scenarios run side by side.
// Screenshots go to .e2e/.
//
//   npm run e2e -- remote touch     only the scenarios whose names contain these words

import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, type BrowserContextOptions, type CDPSession, type Page } from 'playwright-core';
import { preview } from 'vite';
import type { App } from '../../src/ui/app.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const SHOTS = resolve(ROOT, '.e2e');
const PORT = 4197;
const SITE = `http://localhost:${PORT}/kryha/`;
const AT_ONCE = 5;

declare global {
  interface Window { kryha: App }
}

interface Setup extends BrowserContextOptions {
  settings?: Record<string, unknown>;
  query?: string;
  /** How many times faster than life. */
  rush?: number;
}

class Game {
  readonly problems: string[] = [];

  constructor(readonly page: Page, private readonly name: string) {
    page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/registration blocked by Playwright/.test(m.text()) && this.problems.push(`console: ${m.text()}`));
    page.on('pageerror', (e) => this.problems.push(`error: ${e.stack ?? e.message}`));
    page.on('request', (r) => !/^(http:\/\/localhost|data:|blob:)/.test(r.url()) && this.problems.push(`foreign request: ${r.url()}`));
  }

  check(ok: unknown, what: string): void {
    if (!ok) this.problems.push(what);
  }
  shot(tag: string): Promise<unknown> {
    return this.page.screenshot({ path: `${SHOTS}/${this.name}-${tag}.png` });
  }
  wait(ms: number): Promise<void> {
    return this.page.waitForTimeout(ms);
  }
  async keys(...names: string[]): Promise<void> {
    for (const k of names) {
      await this.page.keyboard.press(k);
      await this.wait(30);
    }
  }
  focused(): Promise<string> {
    return this.page.evaluate(() => document.activeElement?.querySelector('b')?.textContent ?? document.activeElement?.textContent ?? '');
  }
  screen(): Promise<string> {
    return this.page.evaluate(() => document.getElementById('app')!.dataset.screen ?? '');
  }

  state() {
    return this.page.evaluate(() => {
      const { match: m, practice, settings } = window.kryha;
      return {
        phase: m?.phase ?? null,
        human: m?.phase === 'aim',
        throws: m?.record.throws.length ?? 0,
        score: m?.state.score.join(':') ?? '',
        winner: m?.state.winner ?? null,
        lane: (m ?? practice)?.lane.phase ?? null,
        aim: (m ?? practice)?.lane.aim ?? 0,
        pull: (m ?? practice)?.lane.pull ?? 0,
        rot: (m ?? practice)?.lane.rot ?? 0,
        brushed: m?.record.throws.map((t) => t.brush.length) ?? [],
        sides: m?.record.sides.map((s) => s.kind).join() ?? '',
        task: practice?.task.id ?? null,
        report: practice?.report?.id ?? null,
        sound: settings.effects.on,
      };
    });
  }

  /** Waits for a person's turn; false when the match is over. Presses OK or taps at the pauses if asked to. */
  async turn(): Promise<boolean> {
    await this.page.waitForFunction(() => ['aim', 'over'].includes(window.kryha.match?.phase ?? ''), undefined, { timeout: 30000 });
    await this.wait(280); // presses right after the turn has passed are ignored on purpose
    return (await this.state()).human;
  }

  /** Nothing scrolls, sticks out, is cut off, or covers the stone. */
  async fits(where: string): Promise<void> {
    // The eye may still be on its way back from the house.
    await this.page.evaluate(async () => {
      const at = (): number => (window.kryha.stoneAt?.y ?? 0) + 3 * (window.kryha.stoneAt?.x ?? 0);
      const waits = (): boolean => (window.kryha.match ?? window.kryha.practice)?.lane.phase === 'aim' && !document.querySelector('.sheet');
      for (let i = 0, still = 0, last = NaN; i < 240 && still < 4 && (i < 4 || waits()); i++) {
        const y = at();
        still = Math.abs(y - last) < 0.3 ? still + 1 : 0;
        last = y;
        await new Promise((r) => requestAnimationFrame(r));
      }
    });
    const out = await this.page.evaluate(() => {
      const bad: string[] = [];
      const page = document.documentElement;
      if (page.scrollWidth > innerWidth || page.scrollHeight > innerHeight) bad.push('the page scrolls');
      const seen = (e: Element): boolean => e.getClientRects().length > 0;
      for (const e of document.querySelectorAll('.button, .choice, .option, .item, .rival, .round, .note p, .score > *, .sheet h1, .sheet h2, .sheet p, .sheet li, .figure, .ends, .foot')) {
        const r = e.getBoundingClientRect();
        if (seen(e) && (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)) bad.push(`${e.className || e.tagName} "${(e.textContent ?? '').slice(0, 30)}" sticks out`);
      }
      for (const e of document.querySelectorAll<HTMLElement>('.name, .now, .option, .caption, .button, .item b, .rival b, .tally')) {
        if (seen(e) && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') bad.push(`"${e.textContent}" is cut`);
      }
      // Words of a menu do not lie on each other.
      const words = [...document.querySelectorAll('.sheet :is(h1, h2, h3, p, b, small, .caption, .option, .tally, .button)')].filter(seen);
      words.forEach((a, i) => words.slice(i + 1).forEach((b) => {
        if (a.contains(b) || b.contains(a)) return;
        const [p, q] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
        if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 2 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 4) bad.push(`"${a.textContent}" lies on "${b.textContent}"`);
      }));
      // The score is as tall as its panel.
      const score = document.querySelector<HTMLElement>('.score');
      if (score && seen(score) && score.scrollHeight > score.clientHeight + 1) bad.push('the score is cut');
      const note = document.querySelector<HTMLElement>('.note');
      if (note && seen(note) && note.scrollHeight > note.clientHeight + 2) bad.push(`the hint is too long: "${note.textContent}"`);
      const s = window.kryha.stoneAt;
      if (s && !document.querySelector('.sheet')) {
        if (s.x - s.r < 0 || s.x + s.r > innerWidth || s.y - s.r * 2 < 0 || s.y + s.r > innerHeight) bad.push(`the stone is off the screen: ${Math.round(s.x)}, ${Math.round(s.y)}`);
        for (const e of document.querySelectorAll('.round, .note p, .score, .actions .button')) {
          const r = e.getBoundingClientRect();
          if (seen(e) && s.x + s.r > r.left && s.x - s.r < r.right && s.y + s.r > r.top && s.y - s.r * 1.6 < r.bottom) bad.push(`${e.className || e.tagName} covers the stone`);
        }
      }
      return [...new Set(bad)];
    });
    for (const o of out) this.problems.push(`${where}: ${o}`);
  }
}

type Scenario = [name: string, setup: Setup, run: (g: Game) => Promise<void>];
const known = { met: true, ends: 2, language: 'uk' };

/** A throw by hand: from a free place on the ice down and aside, and then the brush to and fro. */
async function drag(g: Game, dx: number, dy: number, sweep: boolean): Promise<void> {
  const { page } = g;
  const { width, height } = page.viewportSize()!;
  const [x, y] = [width * 0.5, height * 0.45];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 3 });
  await g.fits('pulling');
  await page.mouse.move(x + dx, y + dy, { steps: 3 });
  await page.mouse.up();
  if (!sweep) return;
  await g.wait(250);
  for (let i = 0; i < 14; i++) await page.mouse.move(x + (i % 2 ? 150 : -150), y, { steps: 2 });
}

async function swipe(cdp: CDPSession, points: [number, number][], ms = 12): Promise<void> {
  const send = (type: string, p: [number, number][]): Promise<unknown> => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: p.map(([x, y]) => ({ x, y })) });
  await send('touchStart', [points[0]!]);
  for (const p of points.slice(1)) {
    await send('touchMove', [p]);
    await new Promise((r) => setTimeout(r, ms));
  }
  await send('touchEnd', []);
}

/** What is left of a match, by people on both sides or against a rival, thrown from inside: only the course is checked. */
const quickly = (g: Game): Promise<void> => g.page.evaluate(async () => {
  const { match: m } = window.kryha;
  for (let i = 0; m!.phase !== 'over' && i < 20000; i++) {
    if (m!.phase === 'aim') {
      m!.lane.aim = -1.2 + 0.3 * Math.sin(i * 1.7);
      m!.lane.pull = 0.48;
      m!.launch();
    }
    m!.frame(0.1);
    if (m!.phase === 'think' && !m!.answer) await new Promise((r) => setTimeout(r, 5));
  }
});

const SCREENS = [[360, 640], [390, 844], [640, 360], [844, 390], [768, 1024], [1024, 768], [1366, 768], [1920, 1080]] as const;

const scenarios: Scenario[] = [
  ['mouse', { viewport: { width: 1366, height: 768 }, settings: known, rush: 5 }, async (g) => {
    await g.page.click('.item:has-text("Грати")');
    g.check((await g.screen()) === 'rivals', 'two presses must be enough: the first one opens the rivals');
    await g.page.click('.rival:has-text("Гнат")');
    let mine = 0;
    while (await g.turn()) {
      const before = await g.state();
      if (mine === 1) {
        // The spin by the right button, by the wheel, by the buttons; a tiny pull is taken back.
        await g.page.mouse.click(700, 400, { button: 'right' });
        g.check((await g.state()).rot !== before.rot, 'the right button does not change the spin');
        await g.page.click('.spins button:nth-child(3)');
        g.check((await g.state()).rot === 1, 'the button does not change the spin');
        await drag(g, 0, 8, false);
        g.check((await g.state()).phase === 'aim', 'a tiny pull has thrown the stone');
      }
      if (mine === 2) await g.shot('aim');
      await g.fits('aiming');
      await drag(g, 100, 155 + (mine % 3) * 4, true);
      if (mine === 2) await g.shot('slide');
      await g.fits('sliding');
      mine++;
      if (mine === 5) {
        await g.page.waitForFunction(() => window.kryha.match?.phase === 'summary', undefined, { timeout: 20000 });
        await g.fits('the score of an end');
        await g.shot('end');
        await g.page.click('.actions .button:has-text("Далі")');
      }
    }
    const s = await g.state();
    g.check(mine >= 9, `only ${mine} own throws in a match`);
    g.check(s.brushed.filter((n) => n > 3).length >= 6, `the brush was hardly used: ${s.brushed}`);
    g.check((await g.screen()) === 'result', 'no result');
    await g.wait(500);
    await g.fits('the result');
    await g.shot('result');
    const book = await g.page.evaluate(() => JSON.parse(localStorage['kryha.notebook'] ?? 'null'));
    g.check(book?.rivals.hnat?.[0] + book?.rivals.hnat?.[1] === 1, 'the notebook does not know the match');
    g.check(await g.page.evaluate(() => localStorage['kryha.match'] === undefined), 'a finished match is still stored');
    if (await g.page.locator('.item:has-text("Повтор")').count()) {
      await g.page.click('.item:has-text("Повтор")');
      g.check((await g.state()).phase === 'replay', 'no replay');
      await g.page.waitForFunction(() => window.kryha.match?.phase === 'over', undefined, { timeout: 15000 });
      g.check((await g.screen()) === 'result', 'the replay does not come back to the result');
    }
    await g.page.click('.item:has-text("Ще партію")');
    await g.turn();
    g.check((await g.state()).throws < 2, 'no new match');
  }],

  ['touch', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, settings: known, rush: 5 }, async (g) => {
    const cdp = await g.page.context().newCDPSession(g.page);
    await g.page.tap('.item:has-text("Грати")');
    await g.page.tap('.rival:has-text("Оля")');
    let mine = 0;
    while (await g.turn()) {
      await g.fits('aiming');
      if (mine === 2) await g.shot('aim');
      if (mine === 1) {
        await g.page.tap('.spins button:nth-child(1)');
        g.check((await g.state()).rot === -1, 'the spin button does not work with a finger');
        await g.page.tap('.spins button:nth-child(3)');
      }
      await swipe(cdp, [[180, 400], [230, 480], [282, 558 + (mine % 3) * 4]]);
      await g.wait(200);
      const rub: [number, number][] = Array.from({ length: 26 }, (_, i) => [i % 2 ? 330 : 80, 560]);
      await swipe(cdp, rub);
      if (mine === 2) await g.shot('slide');
      mine++;
    }
    const s = await g.state();
    g.check(mine >= 9, `only ${mine} own throws in a match`);
    g.check(s.brushed.filter((n) => n > 3).length >= 6, `the brush was hardly used: ${s.brushed}`);
    await g.wait(500);
    await g.fits('the result');
    await g.shot('result');
  }],

  ['keyboard', { viewport: { width: 1280, height: 720 }, settings: known, rush: 5 }, async (g) => {
    await g.keys('ArrowDown', 'ArrowUp', 'Enter');
    g.check((await g.screen()) === 'rivals', 'Enter does not open the rivals');
    await g.keys('ArrowDown', 'ArrowRight', 'Enter');
    let mine = 0;
    while (await g.turn()) {
      if (mine === 0) {
        // Letters work in the Ukrainian layout: the key by its place.
        const press = (key: string, code: string): Promise<void> => g.page.evaluate(([k, c]) => {
          for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { key: k!, code: c!, bubbles: true, cancelable: true }));
        }, [key, code]);
        await press('й', 'KeyQ');
        g.check((await g.state()).rot === -1, 'Q does not work in the Ukrainian layout');
        await press('ц', 'KeyW');
        g.check((await g.state()).rot === 0, 'W does not work in the Ukrainian layout');
        await press('у', '');
        g.check((await g.state()).rot === 1, 'E does not work without the code of the key');
        // M: the music off, then the sounds too, then everything again.
        const heard = async (): Promise<string> => {
          await press('ь', 'KeyM');
          return g.page.evaluate(() => [window.kryha.settings.effects.on, window.kryha.settings.music.on].join());
        };
        const steps = [await heard(), await heard(), await heard()].join(' ');
        g.check(steps === 'true,false false,false true,true', `M switches the sound in another way: ${steps}`);
        const a = await g.state();
        await g.keys('ArrowRight', 'ArrowUp');
        await g.page.keyboard.press('Shift+ArrowRight');
        const b = await g.state();
        g.check(Math.abs(b.aim - a.aim - 0.025) < 1e-6 && Math.abs(b.pull - a.pull - 0.01) < 1e-6, 'the steps of the arrows are not 2 cm and 1%');
      }
      if (mine === 1) {
        await g.keys('Escape');
        g.check((await g.screen()) === 'pause', 'Esc does not open the menu');
        await g.keys('Escape');
        g.check((await g.screen()) === '' && (await g.state()).phase === 'aim', 'Esc does not close the menu');
        await g.wait(300);
      }
      await g.keys(...Array.from({ length: 3 + (mine % 4) }, () => 'ArrowLeft'));
      await g.keys('Enter');
      await g.page.keyboard.down(mine % 3 ? 'ArrowUp' : 'ArrowRight');
      // The key stays down past the end of the throw: it must not begin the next one.
      await g.page.waitForFunction((n) => window.kryha.match!.record.throws.length > n, (await g.state()).throws, { timeout: 20000 });
      await g.page.keyboard.up(mine % 3 ? 'ArrowUp' : 'ArrowRight');
      mine++;
    }
    g.check(mine >= 9, `only ${mine} own throws in a match`);
    await g.shot('result');
  }],

  ['remote', { viewport: { width: 960, height: 540 }, deviceScaleFactor: 2, query: '?tv=1', rush: 5 }, async (g) => {
    // The first visit, with a TV remote only: arrows, OK and Back.
    await g.shot('first');
    g.check((await g.screen()) === 'first', 'the first visit is not greeted');
    // The language and the sound are at hand at once: to the side of the menu, and back.
    await g.keys('ArrowRight');
    g.check((await g.focused()) === 'English', `an arrow to the side leads to "${await g.focused()}", not to the language`);
    await g.keys('Enter');
    g.check((await g.focused()) === 'Українська' && (await g.page.locator('.item:has-text("Show me how")').count()) === 1, 'the first screen does not change the language');
    await g.keys('Enter', 'ArrowRight', 'ArrowRight', 'Enter');
    g.check(!(await g.state()).sound, 'the first screen does not switch the sounds off');
    await g.keys('Enter', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft');
    g.check((await g.state()).sound, 'the first screen does not switch the sounds on again');
    g.check((await g.focused()) === 'Показати, як грати', `an arrow back leads to "${await g.focused()}"`);
    await g.keys('ArrowDown', 'Enter');
    g.check((await g.screen()) === 'home', 'one press must be enough to decline the lesson');
    // The music alone, from the main menu, and back to "Play".
    const music = (): Promise<boolean> => g.page.evaluate(() => window.kryha.settings.music.on);
    await g.keys('ArrowRight', 'ArrowRight', 'Enter');
    g.check(!(await music()) && (await g.state()).sound, 'the arrows do not lead from the main menu to the note');
    await g.keys('Enter', 'ArrowLeft', 'ArrowLeft');
    g.check((await music()) && (await g.focused()).startsWith('Грати'), `the arrows lead back to "${await g.focused()}"`);
    await g.keys('Enter');
    await g.fits('the rivals');
    await g.keys('ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowLeft', 'ArrowRight');
    await g.keys('ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp');
    await g.page.evaluate(() => window.kryha.change({ ends: 2 }));
    const who = await g.focused();
    await g.keys('Enter');
    g.check((await g.state()).sides.includes('bot'), `OK on "${who}" does not begin a match`);
    g.check(await g.page.evaluate(() => window.kryha.match!.record.even), 'the very first match is not on even ice');
    let mine = 0;
    while (await g.turn()) {
      await g.fits('choosing the spin');
      if (mine === 1) {
        await g.keys('ArrowLeft', 'ArrowLeft');
        g.check((await g.state()).rot === -1, 'arrows do not change the spin');
        await g.keys('Enter', 'Escape');
        g.check((await g.screen()) === '', 'Back from the broom opens the menu instead of the spin');
        await g.keys('ArrowRight', 'ArrowRight');
      }
      if (mine === 2) await g.shot('spin');
      await g.keys('Enter');
      const a = await g.state();
      if (mine === 1) {
        await g.page.keyboard.down('ArrowRight');
        await g.wait(900);
        await g.page.keyboard.up('ArrowRight');
        const b = await g.state();
        g.check(b.aim - a.aim > 0.2, `a held arrow moves the broom only ${(b.aim - a.aim).toFixed(2)} m`);
        await g.page.keyboard.down('ArrowLeft');
        await g.page.waitForFunction((x) => window.kryha.match!.lane.aim <= x, a.aim - 0.6, { timeout: 5000 });
        await g.page.keyboard.up('ArrowLeft');
      } else await g.keys('ArrowLeft', 'ArrowLeft', 'ArrowUp');
      if (mine === 2) await g.shot('aim');
      await g.fits('aiming');
      await g.keys('Enter');
      g.check((await g.state()).phase === 'throw', 'OK does not throw');
      await g.wait(150);
      await g.page.keyboard.down('ArrowUp');
      await g.wait(350);
      if (mine === 2) await g.shot('slide');
      await g.page.keyboard.up('ArrowUp');
      await g.page.keyboard.down('Enter'); // held: brushes on, and must not press anything afterwards
      await g.page.waitForFunction((n) => window.kryha.match!.record.throws.length > n, (await g.state()).throws, { timeout: 20000 });
      await g.page.keyboard.up('Enter');
      mine++;
      const s = await g.state();
      if (s.phase === 'look' && mine === 3) await g.shot('look');
    }
    g.check(mine >= 9, `only ${mine} own throws in a match`);
    await g.wait(600);
    // OK is still held from the brush and repeats by itself: it must not press a button of the result.
    await g.page.evaluate(() => {
      for (let i = 0; i < 5; i++) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', repeat: true, cancelable: true }));
    });
    g.check((await g.screen()) === 'result', 'a held OK leaves the result');
    await g.fits('the result');
    await g.shot('result');
    for (let i = 0; i < 6 && (await g.focused()) !== 'На головну'; i++) await g.keys('ArrowDown');
    if ((await g.focused()) !== 'На головну') await g.keys('ArrowRight');
    if ((await g.focused()) === 'На головну') await g.keys('Enter');
    else await g.keys('Escape');
    g.check((await g.screen()) === 'home', 'the result does not lead home');
    g.check(await g.page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', cancelable: true }))), 'Back in the main menu must be left to the system');
  }],

  ['two', { viewport: { width: 1024, height: 768 }, settings: known, rush: 6 }, async (g) => {
    await g.page.click('.item:has-text("Удвох")');
    await g.turn();
    await g.fits('two people');
    await g.shot('aim');
    for (let i = 0; i < 4; i++) {
      await g.turn();
      await drag(g, 95 + i * 6, 150, false);
      await g.wait(50);
    }
    await g.turn();
    g.check((await g.state()).sides === 'human,human' && (await g.state()).throws === 4, 'two people do not take turns');
    await quickly(g);
    await g.wait(300);
    await g.fits('the result of two');
    await g.shot('result');
    g.check(await g.page.evaluate(() => !localStorage['kryha.notebook'] || Object.keys(JSON.parse(localStorage['kryha.notebook']).rivals).length === 0), 'a match of two people is in the notebook');
  }],

  ['lesson', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, rush: 5 }, async (g) => {
    await g.fits('the first visit');
    await g.shot('first');
    await g.page.tap('.item:has-text("Показати")');
    for (let i = 0; i < 5; i++) {
      await g.fits(`page ${i + 1} of the rules`);
      await g.shot(`rules-${i + 1}`);
      await g.page.tap('.foot .main');
    }
    g.check((await g.screen()) === 'exercises', 'the rules do not lead to the exercises');
    await g.page.tap('.item');
    const cdp = await g.page.context().newCDPSession(g.page);
    for (const task of ['draw', 'guard', 'hit', 'snow', 'slant']) {
      g.check((await g.state()).task === task, `not the exercise ${task}`);
      await g.fits(`exercise ${task}`);
      await g.wait(280);
      await swipe(cdp, [[180, 400], [240, 480], [280, 556]]);
      await g.page.waitForFunction(() => window.kryha.practice?.report, undefined, { timeout: 20000 });
      await g.wait(400);
      await g.fits(`the end of exercise ${task}`);
      if (task === 'guard') await g.shot('exercise');
      await g.page.tap(`.actions .button:nth-child(2)`);
    }
    g.check((await g.screen()) === 'home', 'the last exercise does not lead home');
  }],

  ['saved', { viewport: { width: 1366, height: 768 }, query: '?seed=123&rival=4', settings: known, rush: 6 }, async (g) => {
    await g.turn();
    const pond = await g.page.evaluate(() => JSON.stringify([window.kryha.match!.pond, window.kryha.match!.record.sides]));
    for (let i = 0; i < 3; i++) {
      await g.turn();
      await drag(g, 100, 155, false);
      await g.page.waitForFunction((n) => window.kryha.match!.record.throws.length > n, (await g.state()).throws);
    }
    await g.turn();
    const before = await g.page.evaluate(() => JSON.stringify(window.kryha.match!.state));
    await g.page.goto(SITE);
    await g.page.waitForSelector('.item');
    await g.fits('home with a match to go on with');
    await g.shot('home');
    g.check((await g.focused()) === 'Продовжити', 'the unfinished match is not the first thing');
    await g.keys('Enter');
    g.check(before === (await g.page.evaluate(() => JSON.stringify(window.kryha.match!.state))), 'the match goes on from another place');
    // The same address in another browser: the same pond and rival.
    const other = await g.page.context().browser()!.newContext();
    const page = await other.newPage();
    await page.goto(`${SITE}?seed=123&rival=4`);
    await page.waitForFunction(() => window.kryha?.match);
    g.check(pond === (await page.evaluate(() => JSON.stringify([window.kryha.match!.pond, window.kryha.match!.record.sides]))), 'the same address gives another match');
    await other.close();
    // The pond of the day.
    await g.keys('Escape');
    await g.page.click('.item:has-text("На головну")');
    await g.page.click('.item:has-text("Ставок дня")');
    const day = await g.page.evaluate(() => window.kryha.match!.record);
    const today = await g.page.evaluate(() => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); });
    g.check(day.seed === today && !!day.day, 'the pond of the day is not made from the date');
    await quickly(g);
    await g.wait(300);
    g.check(await g.page.evaluate(() => Object.keys(JSON.parse(localStorage['kryha.notebook']!).days).length === 1), 'the day is not in the notebook');
    await g.page.click('.item:has-text("На головну")');
    await g.page.click('.item:has-text("Записник")');
    await g.shot('notebook');
    g.check(await g.page.evaluate(() => Object.keys(localStorage).every((k) => k.startsWith('kryha'))), 'something in the storage does not begin with kryha');
  }],

  ['quick', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'en-US' }, async (g) => {
    const { page } = g;
    const on = (): Promise<string> => page.evaluate(() => [window.kryha.settings.effects.on, window.kryha.settings.music.on].join());
    // An English browser, a Ukrainian person: one tap on the first screen, and it stays so.
    g.check((await page.locator('.item:has-text("Show me how")').count()) === 1, 'an English browser is not greeted in English');
    await page.tap('.quick .button:has-text("Українська")');
    await g.fits('the first visit');
    await g.shot('first');
    await page.reload();
    await page.waitForSelector('.item:has-text("Показати")');
    // Declining the lesson is remembered, even if nothing is played.
    await page.tap('.item:has-text("Розберуся")');
    await page.reload();
    await page.waitForSelector('.item');
    g.check((await g.screen()) === 'home', 'the first visit is greeted twice');
    // The music and the sounds are switched apart, and stay so.
    await page.tap('.quick .music');
    g.check((await on()) === 'true,false', `the note does not switch the music off alone: ${await on()}`);
    await page.tap('.speaker');
    g.check((await on()) === 'false,false', `the speaker does not switch the sounds off: ${await on()}`);
    await page.reload();
    await page.waitForSelector('.speaker');
    await g.shot('muted');
    await page.tap('.speaker');
    g.check((await on()) === 'true,false', `the speaker switches more than the sounds: ${await on()}`);
    // And in the middle of a game.
    await page.evaluate(() => window.kryha.exercise(0));
    await page.tap('.hud .music');
    g.check((await g.screen()) === '' && (await on()) === 'true,true', 'the note over the ice does not switch the music on');
    await g.shot('exercise');
    await page.tap('.hud .music');
    g.check((await g.state()).lane === 'aim' && (await on()) === 'true,false', 'the note over the ice does not switch the music off');
    await page.tap('.menu');
    await page.tap('.speaker');
    g.check((await g.screen()) === 'pause' && (await on()) === 'false,false', 'no way to switch the sounds off in the menu of a game');
    await g.shot('pause');
  }],

  ['odd', { viewport: { width: 844, height: 390 }, settings: known }, async (g) => {
    const { page } = g;
    const ticks = (): Promise<number> => page.evaluate(() => (window.kryha.practice ?? window.kryha.match)!.lane.slide?.ticks ?? -1);
    // Enter in the middle of a pull throws once; letting the button go afterwards does nothing.
    await page.evaluate(() => window.kryha.exercise(0));
    await g.wait(400);
    await page.mouse.move(400, 100);
    await page.mouse.down();
    await page.mouse.move(430, 250, { steps: 4 });
    await g.keys('Enter');
    await g.wait(900);
    const before = await ticks();
    await page.mouse.up();
    await g.wait(100);
    g.check(before > 0 && (await ticks()) > before, 'letting the button go throws the stone once more');
    // The screen turns in the middle of a throw: the eye stays with the stone.
    await g.wait(1200);
    const y = await page.evaluate(() => window.kryha.scene.cam.y);
    await page.setViewportSize({ width: 390, height: 844 });
    await g.wait(60);
    g.check((await page.evaluate(() => window.kryha.scene.cam.y)) >= y, 'the camera jumps back when the screen turns');
    // Two fingers that hardly move are not brushing.
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: string, points: [number, number, number][]): Promise<unknown> => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: points.map(([x, py, id]) => ({ x, y: py, id })) });
    await page.evaluate(() => window.kryha.exercise(0));
    await g.wait(400);
    await page.evaluate(() => {
      const { lane } = window.kryha.practice!;
      lane.launch({ aim: -0.6, d: 18, rot: 1, seed: 1 });
    });
    await g.wait(1300);
    await touch('touchStart', [[40, 500, 0], [340, 500, 1]]);
    let most = 0;
    for (let i = 0; i < 12; i++) {
      await touch('touchMove', [[40 + (i % 2), 500, 0], [340 + (i % 2), 500, 1]]);
      await g.wait(20);
      most = Math.max(most, await page.evaluate(() => window.kryha.practice!.lane.hand.want));
    }
    await touch('touchEnd', []);
    g.check(most === 0, `two resting fingers brush with ${most}%`);
    // A phone's Back: takes the pull back, then opens the menu, and only then leaves.
    await page.evaluate(() => window.kryha.exercise(1));
    await g.wait(400);
    await page.mouse.move(200, 300);
    await page.mouse.down();
    await page.mouse.move(200, 400, { steps: 3 });
    await page.evaluate(() => history.back());
    await g.wait(200);
    g.check((await g.screen()) === '' && (await g.state()).lane === 'aim', 'Back does not take the pull back');
    await page.mouse.up();
    await page.evaluate(() => history.back());
    await g.wait(200);
    g.check((await g.screen()) === 'pause', 'the second Back does not open the menu');
    // "Done" on the last page of the rules leads out of them.
    await page.evaluate(() => {
      window.kryha.open('rules');
      window.kryha.open('rules', 4);
    });
    await g.wait(60);
    await page.click('.foot .main');
    g.check((await g.screen()) === 'pause', '"Done" does not leave the rules');
    // Esc leaves the rules from any page at once, and the exercises that one came to from the rules.
    await page.evaluate(() => window.kryha.leave());
    await page.click('.item:has-text("Правила")');
    for (let i = 0; i < 3; i++) await page.click('.foot .main');
    await page.keyboard.press('Escape');
    g.check((await g.screen()) === 'home', 'Esc does not lead from the rules straight to the menu');
    await page.click('.item:has-text("Правила")');
    for (let i = 0; i < 5; i++) await page.click('.foot .main');
    g.check((await g.screen()) === 'exercises', 'the rules do not lead to the exercises');
    await page.keyboard.press('Escape');
    g.check((await g.screen()) === 'home', 'Esc leads from the exercises back into the rules');
  }],

  ['offline', { viewport: { width: 1024, height: 768 }, settings: known, serviceWorkers: 'allow', rush: 6 }, async (g) => {
    await g.page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await g.wait(1200);
    await g.page.context().setOffline(true);
    await g.page.reload();
    await g.page.waitForSelector('.item');
    g.check((await g.page.evaluate(() => [...document.fonts].filter((f) => f.status === 'error').length)) === 0, 'fonts are missing offline');
    await g.page.evaluate(() => (window.kryha.rush = 6));
    await g.page.click('.item:has-text("Грати")');
    await g.page.click('.rival');
    await g.turn();
    await drag(g, 100, 155, false);
    await g.page.waitForFunction(() => window.kryha.match!.record.throws.length >= 2, undefined, { timeout: 20000 });
  }],

  ...SCREENS.flatMap(([width, height]) => ['uk', 'en'].map((language): Scenario => [`screen-${width}x${height}-${language}`, { viewport: { width, height }, settings: { ...known, language }, hasTouch: width < 900 }, menus])),
  ...([[960, 540], [1280, 720], [1920, 1080]] as const).flatMap(([width, height]) => ['uk', 'en'].map((language): Scenario => [`tv-${width}x${height}-${language}`, { viewport: { width, height }, query: '?tv=1', settings: { ...known, language } }, menus])),
];

/** Every menu and every moment of a match on one screen: the longest names, all the hints. */
async function menus(g: Game): Promise<void> {
  await g.page.evaluate(() => {
    const days = Object.fromEntries([1, 2, 3, 4, 5].map((d) => [`2026-12-2${d}`, { rival: 6, score: [12, 10] as [number, number], won: true }]));
    window.kryha.notebook = { version: 1, rivals: { tymko: [12, 30], sofiia: [10, 11], ovsii: [2, 14] }, days };
  });
  for (const name of ['first', 'home', 'rivals', 'exercises', 'notebook', 'settings'] as const) {
    await g.page.evaluate((n) => window.kryha.open(n), name);
    await g.wait(60);
    await g.fits(name);
    await g.shot(name);
  }
  for (let i = 0; i < 5; i++) {
    await g.page.evaluate((n) => window.kryha.open('rules', n), i);
    await g.fits(`rules ${i + 1}`);
  }
  // A match against the longest name.
  await g.page.evaluate(() => window.kryha.play(6));
  await g.turn();
  await g.fits('the first throw');
  await g.shot('match');
  const long = await g.page.evaluate(() => {
    const { t } = window.kryha;
    const note = document.querySelector<HTMLElement>('.note p')!;
    const bad: string[] = [];
    for (const text of [...Object.values(t.hints), ...Object.values(t.talk).flatMap((x) => Object.values(x).flat() as string[])]) {
      note.textContent = `${t.rivals.sofiia.name}: ${text}`;
      const box = note.parentElement!;
      if (box.scrollHeight > box.clientHeight + 2 || note.getBoundingClientRect().top < box.getBoundingClientRect().top - 2) bad.push(text);
      const s = window.kryha.stoneAt;
      if (s && note.getBoundingClientRect().top < s.y + s.r && note.getBoundingClientRect().left < s.x) bad.push(`over the stone: ${text}`);
    }
    return bad;
  });
  for (const l of long) g.problems.push(`too long for the hint: ${l}`);
  await g.page.evaluate(() => window.kryha.open('pause'));
  await g.fits('pause');
  await g.shot('pause');
  await g.page.evaluate(() => window.kryha.back());
  await quickly(g);
  await g.wait(700);
  await g.fits('the result');
  await g.shot('result');
}

async function main(words: string[]): Promise<void> {
  mkdirSync(SHOTS, { recursive: true });
  const server = await preview({ root: ROOT, preview: { port: PORT, strictPort: true }, logLevel: 'error' });
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] });
  const queue = scenarios.filter(([name]) => words.length === 0 || words.some((w) => name.includes(w)));
  let failed = 0;
  const work = async (): Promise<void> => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [name, { settings, query = '', rush = 1, ...options }, run] = next;
      const t0 = Date.now();
      const context = await browser.newContext({ locale: 'uk-UA', serviceWorkers: 'block', ...options });
      if (settings) await context.addInitScript((s) => (localStorage['kryha.settings'] ??= JSON.stringify(s)), settings);
      // tsx names functions with a helper that the page does not have.
      await context.addInitScript('globalThis.__name = (f) => f');
      // Before the start nothing without a place may be seen.
      await context.addInitScript(() => {
        const look = (): void => {
          const { kryha } = window;
          if (kryha?.layout) return;
          if (kryha && document.querySelector('.hud')!.getClientRects().length > 0) console.error('the page is seen before it is laid out');
          requestAnimationFrame(look);
        };
        look();
      });
      context.setDefaultTimeout(10000);
      const page = await context.newPage();
      const game = new Game(page, name);
      try {
        page.on('load', () => void page.evaluate((r) => (window.kryha.rush = r), rush).catch(() => undefined));
        await page.goto(SITE + query);
        await page.waitForFunction(() => window.kryha?.layout);
        await run(game);
      } catch (e) {
        game.problems.push(String((e as Error).message));
        await game.shot('failure').catch(() => undefined);
      }
      await context.close();
      const seconds = ((Date.now() - t0) / 1000).toFixed(0);
      console.log(`${game.problems.length === 0 ? '✓' : '✗'} ${name} (${seconds} s)`);
      for (const p of new Set(game.problems)) console.log(`    ${p}`);
      if (game.problems.length > 0) failed++;
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  await browser.close();
  await server.close();
  if (failed > 0) process.exitCode = 1;
}

await main(process.argv.slice(2));
