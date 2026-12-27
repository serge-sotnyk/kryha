// How many pixels the picture has, and how often it is drawn. What matters is
// an even step: 30 frames a second at equal intervals look better than 50
// that come now after one beat of the screen and now after two. The browser
// stretches the picture to the screen, the texts over it stay sharp.

interface Step { size: number; /** Drawn about 30 times a second, evenly, and not at every beat of the screen. */ calm: boolean }

/** From the best. A TV keeps the picture and gives up the frames first; a phone is near to the eyes and the finger. */
const STEPS: readonly Step[] = [{ size: 1, calm: false }, { size: 0.8, calm: false }, { size: 0.667, calm: false }, { size: 0.667, calm: true }, { size: 0.5, calm: true }];
const STEPS_TV: readonly Step[] = [{ size: 1, calm: false }, { size: 1, calm: true }, { size: 0.8, calm: true }, { size: 0.667, calm: true }, { size: 0.5, calm: true }];
const KEY = 'kryha.steps';
/** Pixels at the best level: about 1920×1200; a TV starts from 1280×720. */
const MOST = 2_400_000;
const MOST_TV = 1280 * 720;

/** Calm: the next frame is drawn at the first beat after this time, for screens of 50 to 120 Hz. Milliseconds. */
const REST = 26;
/** A frame is late if it took longer: a beat was missed. */
const LATE = 25;
const LATE_CALM = 42;
/** More late frames than this, and the step is uneven. At 30 a second a slip is seen better. */
const UNEVEN = 0.1;
const UNEVEN_CALM = 0.05;
/** Frames in a look at the pace, and frames of the start that say nothing. */
const LOOK = 60;
const START = 60;

export class Quality {
  private readonly steps: readonly Step[];
  private level = 0;
  private frames = 0;
  private late = 0;
  /** The same outside of throws, while a change would only touch the pace. */
  private seen = -START;
  private seenLate = 0;
  private uneven = 0;
  /** Frames in a second, for the counter. */
  fps = 60;
  worst = 0;

  constructor(private readonly tv: boolean) {
    this.steps = tv ? STEPS_TV : STEPS;
    try {
      // A computer or a phone may only have been busy last time: it tries one step better. A TV will not get faster.
      const last = (Number(localStorage.getItem(KEY)) || 0) - (tv ? 0 : 1);
      this.level = Math.max(0, Math.min(this.steps.length - 1, last));
    } catch {
      // Storage is blocked: start from the best.
    }
  }

  /** Canvas pixels in a CSS pixel. */
  scale(w: number, h: number): number {
    const most = this.tv ? MOST_TV : MOST;
    const q = Math.min(window.devicePixelRatio || 1, Math.sqrt(most / (w * h)));
    return Math.max(Math.min(1, 480 / Math.min(w, h)), q * this.steps[this.level]!.size);
  }

  /** Nothing is drawn at this beat of the screen, `ms` after the last frame. */
  rests(ms: number): boolean {
    return this.steps[this.level]!.calm && ms < REST;
  }

  /** Call for every frame that is drawn; `sliding`: a stone is on its way. */
  frame(dt: number, sliding: boolean): void {
    this.fps += (1 / dt - this.fps) * 0.06;
    this.worst = Math.max(this.worst * 0.985, dt * 1000);
    // A single long pause is something else: another tab, a new pond being painted.
    if (dt > 0.2) return;
    const late = dt * 1000 > (this.steps[this.level]!.calm ? LATE_CALM : LATE);
    if (sliding) {
      this.frames++;
      if (late) this.late++;
    }
    this.pace(late);
  }

  /** The pace alone may change at any moment, best of all in the first menu: nothing has to be painted anew. */
  private pace(late: boolean): void {
    const [now, next] = [this.steps[this.level]!, this.steps[this.level + 1]];
    if (now.calm || next?.size !== now.size) return;
    if (++this.seen > 0 && late) this.seenLate++;
    if (this.seen < LOOK) return;
    this.uneven = this.seenLate > LOOK * UNEVEN * 2 ? this.uneven + 1 : 0;
    this.seen = this.seenLate = 0;
    if (this.uneven >= 2) this.lower();
  }

  /** After a throw: true if the picture has to be made anew, smaller. */
  settle(): boolean {
    const { frames, late, level } = this;
    const most = frames * (this.steps[level]!.calm ? UNEVEN_CALM : UNEVEN);
    this.frames = this.late = 0;
    if (frames < LOOK || late <= most || level >= this.steps.length - 1 || document.hidden) return false;
    this.lower();
    return this.steps[level]!.size !== this.steps[this.level]!.size;
  }

  private lower(): void {
    this.level++;
    this.frames = this.late = 0;
    try {
      localStorage.setItem(KEY, String(this.level));
    } catch {
      // Not remembered, then.
    }
  }
}
