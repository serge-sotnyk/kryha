// Runs the rivals off the main thread, so that the picture stays smooth while they think.
import { solve, type BotReply, type BotRequest } from './bot-solve.ts';

addEventListener('message', (e: MessageEvent<BotRequest>) => postMessage({ id: e.data.id, answer: solve(e.data) } satisfies BotReply));
