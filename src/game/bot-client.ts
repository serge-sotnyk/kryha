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
/** A worker that says nothing for so long is lost. */
const LOST = 6000;

export class BotClient {
  private worker: WorkerLike | null = null;
  private id = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly create: () => WorkerLike = spawn, private readonly lost = LOST) {}

  choose(record: MatchRecord): Promise<BotThrow> {
    const request: BotRequest = { id: ++this.id, record, patience: PATIENCE };
    clearTimeout(this.timer);
    return new Promise((resolve) => {
      const here = (): void => {
        clearTimeout(this.timer);
        this.worker?.terminate();
        this.worker = null;
        resolve(solve({ ...request, patience: 300 }));
      };
      try {
        this.worker ??= this.create();
      } catch {
        here();
        return;
      }
      this.worker.onmessage = ({ data }) => {
        if (data.id !== request.id) return; // the answer to a match that has been left
        clearTimeout(this.timer);
        resolve(data.answer);
      };
      this.worker.onerror = here;
      this.worker.postMessage(request);
      this.timer = setTimeout(here, this.lost);
    });
  }
}
