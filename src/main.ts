import './ui/fonts.css';
import './ui/app.css';
import { App } from './ui/app.ts';

const app = new App(document.getElementById('app')!);
// The small map and the gauge are drawn with the game's font, so wait for it, but not for long.
const fonts = ["700 20px 'Arsenal'", "400 20px 'Fixel Text'", "600 20px 'Fixel Text'"].map((f) => document.fonts.load(f, 'Аa1'));
void Promise.race([Promise.allSettled(fonts), new Promise((r) => setTimeout(r, 1500))]).then(() => app.start());

// For the browser checks (tools/e2e) and for a look at the state from the console.
Object.assign(window, { kryha: app });
