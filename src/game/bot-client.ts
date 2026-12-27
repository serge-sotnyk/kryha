// Asks the bot worker for a throw. Without workers, or if one fails, the
// page thinks by itself, only shorter.

import type { BotThrow } from '../core/bot.ts';
import type { MatchRecord } from '../core/record.ts';
import { PATIENCE, solve, type BotReply, type BotRequest } from './bot-solve.ts';

export interface WorkerLike {
  onmessage: ((e: MessageEvent<BotReply>) => void) | null;
  onerror: ((e: ErrorEvent) => void) | null;
  postMessage(r: BotRequest): void;
  terminate(): void;
}

const spawn = (): WorkerLike => new Worker(new URL('./bot-worker.ts', import.meta.url), { type: 'module' });
/** A person waits two seconds at most. After that the page answers; a worker that was late twice running is not asked again. */
const LATE = 1800;

export class BotClient {
  private worker: WorkerLike | null = null;
  private id = 0;
  private misses = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly create: () => WorkerLike = spawn, private readonly late = LATE) {}

  choose(record: MatchRecord): Promise<BotThrow> {
    const request: BotRequest = { id: ++this.id, record, patience: PATIENCE };
    clearTimeout(this.timer);
    return new Promise((resolve) => {
      const here = (patience: number): void => {
        clearTimeout(this.timer);
        resolve(solve({ ...request, patience }));
      };
      const broken = (): void => {
        this.misses = 2;
        this.worker?.terminate();
        this.worker = null;
        here(300);
      };
      if (this.misses >= 2) {
        here(300);
        return;
      }
      try {
        this.worker ??= this.create();
        this.worker.onmessage = ({ data }) => {
          if (data.id !== request.id) return; // the answer to a match that has been left
          this.misses = 0;
          clearTimeout(this.timer);
          resolve(data.answer);
        };
        this.worker.onerror = broken;
        this.worker.postMessage(request);
      } catch {
        broken();
        return;
      }
      this.timer = setTimeout(() => {
        this.misses++;
        here(100);
      }, this.late);
    });
  }
}
