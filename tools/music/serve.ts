// npm run music: a page to listen to all the melodies and to mark which of
// them fit the game. The marks go to .music/marks.json, for whoever chooses.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer, type Plugin } from 'vite';
import { TUNE_IDS } from '../../src/audio/tunes.ts';

const DIR = resolve(import.meta.dirname, '../../.music');
const FILE = resolve(DIR, 'marks.json');
const PAGE = '/kryha/tools/music/index.html';

const saved = (): Record<string, unknown> => {
  try {
    return JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, unknown>;
  } catch {
    return {}; // nothing is marked yet
  }
};

const marks: Plugin = {
  name: 'kryha-marks',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const path = req.url?.split('?')[0];
      if (path === '/') {
        res.writeHead(302, { Location: PAGE });
        res.end();
      } else if (path !== '/kryha/marks') next();
      else if (req.method !== 'POST') {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(saved()));
      } else {
        let body = '';
        req.on('data', (part: Buffer) => (body += part.toString()));
        req.on('end', () => {
          try {
            const { id, ...mark } = JSON.parse(body) as { id: string };
            if (!(TUNE_IDS as readonly string[]).includes(id)) throw new Error(`no such melody: ${id}`);
            mkdirSync(DIR, { recursive: true });
            writeFileSync(FILE, `${JSON.stringify({ ...saved(), [id]: mark }, null, 2)}\n`);
            res.statusCode = 204;
          } catch (e) {
            res.statusCode = 400;
            console.error(e);
          }
          res.end();
        });
      }
    });
  },
};

const server = await createServer({ plugins: [marks], server: { port: 5185, strictPort: true } });
await server.listen();
console.log('The melodies: http://localhost:5185/');
