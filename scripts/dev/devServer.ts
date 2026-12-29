/**
 * The dev dashboard's back end (`npm run dev`, then /dev/): runs the project checks the Checks
 * page asks for, and keeps the baselines the fingerprint checks compare against. Dev server only,
 * never in a build.
 *
 * It runs nothing but the npm scripts named in SERVER_CHECKS, and it answers only to this
 * computer (the dev server also listens on the network, for phones) and only to pages it serves.
 * Everything it writes goes to `.devdata/` (git-ignored), but the heroes' portraits.
 *
 *   POST /__dev/run/<check>           run the check's npm script; streams NDJSON {out} lines, then {end, ms}
 *   GET|PUT /__dev/baseline/<name>    a saved fingerprint (rules.txt, scene.json); 204 when none yet
 *   PUT /__dev/fx/current/<file>.png  an effects screenshot; GET /__dev/fx/<set> lists a set
 *   POST /__dev/fx/clear | promote    empty the current set | move it over the baseline (the
 *                                     current set holds the shots that differ, or all of them
 *                                     when there was no baseline)
 *   PUT /__dev/portrait/<hero>        a hero's face, into public/portraits/
 *   POST /__dev/lan/start | kill      the host of the Table page, with tables of its own | gone at once
 *   POST /__dev/lan/bots/<n>          so many bots beside whoever is at its table (0: they leave)
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import type { Plugin } from 'vite';

/** Check id → npm script. */
const SERVER_CHECKS: Record<string, string> = {
  test: 'test',
  typecheck: 'typecheck',
  deadcode: 'deadcode',
  cycles: 'cycles',
  rules: 'rules:hash',
  delve: 'delve:wins',
  build: 'build',
};
const BASELINES = new Set(['rules.txt', 'scene.json']);
const FX_SETS = new Set(['baseline', 'current']);
const HEROES = new Set(['sellsword', 'runesmith', 'ranger', 'arcanist']);
const PNG = /^[\w.-]+\.png$/;
const DATA = '.devdata';
const MAX_BODY = 32 * 1024 * 1024;

/** Another than the players' own host (server/main.ts). */
export const LAN_PORT = 5391;

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

export function devDashboard(): Plugin {
  let root = process.cwd();
  const data = (...p: string[]) => join(root, DATA, ...p);
  const running = new Map<string, ChildProcess>();

  function run(id: string, res: ServerResponse) {
    const script = SERVER_CHECKS[id];
    if (!script) return send(res, 404, `no check "${id}"`);
    if (running.has(id)) return send(res, 409, `"${id}" is already running`);
    res.writeHead(200, { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' });
    const line = (o: object) => res.write(JSON.stringify(o) + '\n');
    const t0 = Date.now();
    const child = spawn('npm', ['run', '--silent', script], {
      cwd: root,
      env: checkEnv(),
      // its own process group, so stopping it also stops what npm started
      detached: process.platform !== 'win32',
      shell: process.platform === 'win32',
    });
    running.set(id, child);
    child.stdout.on('data', (d: Buffer) => line({ out: d.toString() }));
    child.stderr.on('data', (d: Buffer) => line({ out: d.toString() }));
    child.on('error', (e) => line({ out: `${e.message}\n` }));
    child.on('close', (code) => {
      running.delete(id);
      line({ end: code ?? 1, ms: Date.now() - t0 });
      res.end();
    });
    // the page stopped the check or went away
    res.on('close', () => {
      if (running.get(id) !== child || child.pid === undefined) return;
      try {
        if (process.platform === 'win32') child.kill();
        else process.kill(-child.pid, 'SIGTERM');
      } catch {
        // already gone
      }
    });
  }

  /** The host of the Table page, and its bots: they go with this server. */
  let host: ChildProcess | null = null;
  let bots: ChildProcess | null = null;
  const tsx = (...args: string[]) => spawn(process.execPath, ['--import', 'tsx', ...args], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
  const letGo = () => [host, bots].forEach((c) => c?.kill());
  async function lan(what: string, n: number, res: ServerResponse) {
    if (what === 'bots') {
      bots?.kill();
      bots = n ? tsx('scripts/dev/lanBots.ts', `--port=${LAN_PORT}`, `--bots=${Math.min(3, n)}`) : null;
      return send(res, 204);
    }
    if (what === 'kill') {
      host?.kill('SIGKILL');
      return send(res, 204);
    }
    if (what !== 'start') return send(res, 404, 'not found');
    if (!host || host.exitCode !== null || host.signalCode !== null) {
      // (the pages come from this server: the host has none of its own)
      const empty = data('lan', 'game');
      await mkdir(empty, { recursive: true });
      await writeFile(join(empty, 'index.html'), '');
      host = tsx('server/main.ts', `--port=${LAN_PORT}`, `--data=${data('lan')}`, `--game=${empty}`);
    }
    send(res, 204);
  }

  async function route(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url ?? '/', 'http://x');
    const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    const m = req.method ?? 'GET';
    if (parts[0] === 'run' && parts.length === 2 && m === 'POST') return run(parts[1], res);

    if (parts[0] === 'baseline' && parts.length === 2 && BASELINES.has(parts[1])) {
      const file = data('baselines', parts[1]);
      // no baseline yet: an empty answer, not an error
      if (m === 'GET') return sendFile(res, file, parts[1].endsWith('.json') ? 'application/json' : 'text/plain', 204);
      if (m === 'PUT') {
        await mkdir(data('baselines'), { recursive: true });
        await writeFile(file, await body(req));
        return send(res, 204);
      }
    }

    if (parts[0] === 'portrait' && parts.length === 2 && m === 'PUT' && HEROES.has(parts[1])) {
      await mkdir(join(root, 'public/portraits'), { recursive: true });
      await writeFile(join(root, 'public/portraits', `${parts[1]}.webp`), await body(req));
      return send(res, 204);
    }

    if (parts[0] === 'lan' && m === 'POST') return lan(parts[1], Number(parts[2] ?? 0) || 0, res);

    if (parts[0] === 'fx') {
      if (m === 'POST' && parts[1] === 'clear') {
        await rm(data('fx', 'current'), { recursive: true, force: true });
        return send(res, 204);
      }
      if (m === 'POST' && parts[1] === 'promote') {
        await mkdir(data('fx', 'baseline'), { recursive: true });
        const files = await readdir(data('fx', 'current')).catch(() => [] as string[]);
        for (const f of files.filter((f) => PNG.test(f))) await rename(data('fx', 'current', f), data('fx', 'baseline', f));
        return send(res, 204);
      }
      const set = parts[1];
      if (FX_SETS.has(set) && parts.length === 2 && m === 'GET') {
        const files = await readdir(data('fx', set)).catch(() => [] as string[]);
        return send(res, 200, JSON.stringify(files.filter((f) => PNG.test(f)).sort()), 'application/json');
      }
      if (FX_SETS.has(set) && parts.length === 3 && PNG.test(parts[2])) {
        const file = data('fx', set, parts[2]);
        if (m === 'GET') return sendFile(res, file, 'image/png');
        if (m === 'PUT' && set === 'current') {
          await mkdir(data('fx', set), { recursive: true });
          await writeFile(file, await body(req));
          return send(res, 204);
        }
      }
    }
    send(res, 404, 'not found');
  }

  return {
    name: 'ashen-dev-dashboard',
    apply: 'serve',
    config: () => ({ server: { watch: { ignored: [`**/${DATA}/**`] } } }),
    configResolved(c) {
      root = c.root;
    },
    configureServer(server) {
      process.once('exit', letGo);
      // (it also starts anew by itself, when its settings change)
      server.httpServer?.once('close', letGo);
      server.middlewares.use('/__dev', (req, res) => {
        // this computer only, and only pages served here (a fetch from another site says cross-site)
        const site = req.headers['sec-fetch-site'];
        if (!LOOPBACK.has(req.socket.remoteAddress ?? '') || (req.method !== 'GET' && site && site !== 'same-origin'))
          return send(res, 403, 'the dev dashboard answers only to this computer');
        route(req, res).catch((e: Error) => send(res, 500, e.message));
      });
      const print = server.printUrls.bind(server);
      server.printUrls = () => {
        print();
        const local = server.resolvedUrls?.local[0];
        if (local) server.config.logger.info(`  ➜  Dev dashboard: ${local}dev/`);
      };
    },
  };
}

/**
 * The environment a check runs in: the terminal's, without what the dev server set for itself
 * (NODE_ENV=development would make the build a development bundle and the tests run in it).
 */
function checkEnv() {
  const env: Record<string, string | undefined> = { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' };
  delete env.NODE_ENV;
  for (const k of Object.keys(env)) if (k.startsWith('VITE_') || k.startsWith('npm_')) delete env[k];
  return env;
}

function send(res: ServerResponse, status: number, text = '', type = 'text/plain') {
  if (res.headersSent) return void res.end();
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(text);
}

async function sendFile(res: ServerResponse, file: string, type: string, missing = 404) {
  try {
    const bytes = await readFile(file);
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
    res.end(bytes);
  } catch {
    send(res, missing);
  }
}

function body(req: IncomingMessage): Promise<Buffer> {
  return new Promise((ok, fail) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) {
        fail(new Error('body too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => ok(Buffer.concat(chunks)));
    req.on('error', fail);
  });
}
