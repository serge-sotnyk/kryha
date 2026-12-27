// Takes the pictures for both READMEs: `npm run build && npm run screenshots`
// (needs Google Chrome). The results are committed, in docs/screenshots/.
// The positions are real: two rivals play the match up to that throw.

import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, type Page } from 'playwright-core';
import { preview } from 'vite';
import { think, type BotThrow } from '../src/core/bot.ts';
import { play, pullOf } from '../src/core/physics.ts';
import { pondOf } from '../src/core/pond.ts';
import { flat, type MatchRecord } from '../src/core/record.ts';
import { RIVALS } from '../src/core/rivals.ts';
import { createRng, mix } from '../src/core/rng.ts';
import { openingState, settle } from '../src/core/rules.ts';
import type { App } from '../src/ui/app.ts';

const ROOT = resolve(import.meta.dirname, '..');
const PORT = 4195;
/** Who has won and lost with whom, for the list of the rivals. */
const NOTEBOOK = { version: 1, rivals: { tymko: [5, 1], olia: [3, 2], panas: [2, 2], hnat: [1, 3], motria: [0, 1] }, days: {} };

/** A match against a rival after so many throws, and a good throw to go on with. */
function stage(seed: number, level: number, count: number): { record: MatchRecord; next: BotThrow } {
  const { ice } = pondOf(seed);
  const rng = createRng(mix(seed, 9));
  const record: MatchRecord = { version: 1, seed, ends: 4, sides: [{ kind: 'human' }, { kind: 'bot', level }], throws: [] };
  const seen = [0, 0];
  let state = openingState(seed);
  for (let i = 0; ; i++) {
    const team = state.turn;
    const last = i === count;
    const t = think({ state, ice, rival: RIVALS[team === 1 ? level : last ? 7 : 5]!, seen: seen[team]!++, seed: mix(seed, 101, i) >>> 1, rng });
    if (last) return { record, next: t };
    const slide = play(state.stones, t.shot, team, t.brush, ice);
    record.throws.push({ aim: t.shot.aim, d: t.shot.d, rot: t.shot.rot, brush: t.brush, after: flat(slide.rest()) });
    state = settle(state, slide.rest(), seed, record.ends).state;
  }
}

async function begin(page: Page, { record, next }: ReturnType<typeof stage>): Promise<void> {
  await page.evaluate((r) => (window.kryha as unknown as { begin: (r: unknown) => void }).begin(r), record);
  await page.waitForTimeout(2500); // the eye comes to the stone
  await page.evaluate(([aim, pull, rot]) => {
    const { lane } = (window.kryha as App).match!;
    lane.aim = aim!;
    lane.pull = pull!;
    lane.rot = rot as -1 | 0 | 1;
  }, [next.shot.aim, pullOf(next.shot.d), next.shot.rot]);
  await page.waitForTimeout(200);
}

const [evening, morning] = [stage(505, 3, 25), stage(362, 4, 17)];
const server = await preview({ root: ROOT, preview: { port: PORT, strictPort: true }, logLevel: 'error' });
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
try {
  await Promise.all((['uk', 'en'] as const).map(async (language) => {
    const dir = resolve(ROOT, 'docs/screenshots', language);
    mkdirSync(dir, { recursive: true });
    const open = async (width: number, height: number, deviceScaleFactor: number): Promise<Page> => {
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor });
      await page.addInitScript(([l, book]) => {
        localStorage.setItem('kryha.settings', JSON.stringify({ version: 1, met: true, language: l }));
        localStorage.setItem('kryha.notebook', JSON.stringify(book));
      }, [language, NOTEBOOK] as const);
      await page.goto(`http://localhost:${PORT}/kryha/`);
      await page.waitForSelector('.item');
      return page;
    };

    const wide = await open(1280, 720, 1.25);
    await begin(wide, morning);
    await wide.screenshot({ path: `${dir}/aim.jpg`, quality: 86 });
    await begin(wide, evening);
    await wide.evaluate(() => (window.kryha as App).match!.launch());
    await wide.keyboard.down('ArrowUp');
    // Time stops when the stone is near the red line.
    await wide.waitForFunction(() => {
      const app = window.kryha as App;
      if (app.match!.lane.me.y < 11.6) return false;
      app.rush = 0;
      return true;
    }, undefined, { polling: 'raf', timeout: 15000 });
    await wide.waitForTimeout(500);
    await wide.screenshot({ path: `${dir}/brush.jpg`, quality: 86 });

    const phone = await open(390, 700, 2);
    await phone.evaluate(() => (window.kryha as App).open('rivals'));
    await phone.waitForTimeout(500);
    await phone.screenshot({ path: `${dir}/rivals.png` });
  }));
} finally {
  await browser.close();
  await server.close();
}
