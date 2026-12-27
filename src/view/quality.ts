// How many pixels the picture has. The browser stretches it to the screen,
// the texts over it stay sharp. If a throw runs slowly, the next one is drawn
// with fewer pixels; the choice is remembered.

const LEVELS = [1, 0.8, 0.667, 0.5];
const KEY = 'kryha.quality';
/** Pixels at the best level: about 1920×1200; a TV starts from 1280×720. */
const MOST = 2_400_000;
const MOST_TV = 1280 * 720;
/** Below this many frames a second the picture gets smaller. */
const WANTED = 46;

export class Quality {
  private level = 0;
  private frames = 0;
  private time = 0;
  /** Frames in a second, for the counter. */
  fps = 60;
  worst = 0;

  constructor(private readonly tv: boolean) {
    try {
      // A computer or a phone may only have been busy last time: it tries one step better. A TV will not get faster.
      const last = (Number(localStorage.getItem(KEY)) || 0) - (tv ? 0 : 1);
      this.level = Math.max(0, Math.min(LEVELS.length - 1, last));
    } catch {
      // Storage is blocked: start from the best.
    }
  }

  /** Canvas pixels in a CSS pixel. */
  scale(w: number, h: number): number {
    const most = this.tv ? MOST_TV : MOST;
    const q = Math.min(window.devicePixelRatio || 1, Math.sqrt(most / (w * h)));
    return Math.max(Math.min(1, 480 / Math.min(w, h)), q * LEVELS[this.level]!);
  }

  /** Call every frame; `counts`: a stone is sliding. */
  frame(dt: number, counts: boolean): void {
    this.fps += (1 / dt - this.fps) * 0.06;
    this.worst = Math.max(this.worst * 0.985, dt * 1000);
    // A single long pause is something else: another tab, a full collection of garbage.
    if (!counts || dt > 0.2) return;
    this.frames++;
    this.time += dt;
  }

  /** After a throw: true if the picture has to be made anew, smaller. */
  settle(): boolean {
    const { frames, time } = this;
    this.frames = this.time = 0;
    if (time < 2 || frames / time >= WANTED || this.level >= LEVELS.length - 1 || document.hidden) return false;
    this.level++;
    try {
      localStorage.setItem(KEY, String(this.level));
    } catch {
      // Not remembered, then.
    }
    return true;
  }
}
