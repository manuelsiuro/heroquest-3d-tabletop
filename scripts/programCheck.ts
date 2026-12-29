// Tries the program that `npm run program` made (`npm run program:check [its file]`): starts it on a folder of
// its own, plays a quest around it through real sockets, kills it, starts it twice, and stops it from its page.

import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { playStory, sitDown, together, type Wire } from '../bot/botTable';
import { Link } from '../src/table/link';
import type { Room } from '../src/table/types';

const system = `${{ darwin: 'mac', win32: 'windows', linux: 'linux' }[process.platform as 'linux']}-${process.arch}`;
const usual = join('program', system, 'Ashen Vaults', { darwin: 'Ashen Vaults', win32: 'Ashen Vaults.exe', linux: 'ashen-vaults' }[process.platform as 'linux']);
const file = resolve(process.argv[2] ?? usual);
const data = mkdtempSync(join(tmpdir(), 'ashen program ')); // (with a space, as in most people's folders)
const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const must = (ok: unknown, what: string) => {
  if (!ok) throw new Error(what);
  console.log(`ok    ${what}`);
};
async function soon<T>(what: () => T | Promise<T>, said: string, most = 60_000): Promise<NonNullable<T>> {
  for (const end = Date.now() + most; Date.now() < end; await pause(20)) {
    const got = await what();
    if (got) return got;
  }
  throw new Error(`not in time: ${said}`);
}

interface State {
  pid: number;
  code: string;
  open: string | null;
}
/** (as a double click does, but for the browser; elsewhere than in its folder) */
const start = () => {
  const child = spawn(file, ['--no-open', `--data=${data}`], { cwd: tmpdir(), stdio: ['ignore', 'pipe', 'pipe'] });
  let said = '';
  for (const out of [child.stdout, child.stderr]) out.on('data', (d: Buffer) => (said += String(d)));
  const over = new Promise<number | null>((ok) => child.once('exit', ok));
  return { child, over, said: () => said };
};
let port = 0;
const desk = async (what: string, body?: string) => (await fetch(`http://localhost:${port}/desk/${what}`, { method: what === 'state' ? 'GET' : 'POST', headers: { 'x-desk': '1' }, body })).json();
const up = (child: ChildProcess) =>
  soon(async () => {
    if (child.exitCode !== null) throw new Error('it stopped at once');
    try {
      const at = JSON.parse(readFileSync(join(data, 'host.json'), 'utf8')) as { pid: number; port: number };
      port = at.port;
      const s = port && at.pid === child.pid ? ((await desk('state')) as State) : null;
      return s?.pid === child.pid ? s : null;
    } catch {
      return null;
    }
  }, 'the program answers');

const links: Link[] = [];
let one = start();
try {
  must(existsSync(file), file);
  const from = Date.now();
  let state = await up(one.child);
  must(true, `starts in ${((Date.now() - from) / 1000).toFixed(1)} s, on port ${port}`);
  const page = await (await fetch(`http://localhost:${port}/`)).text();
  must(page.includes('ashen-host'), 'serves the game');
  const parts = [...page.matchAll(/(?:src|href)="\.\/(assets\/[^"]+)"/g)].map((m) => m[1]);
  const game = join(file, '..', 'game');
  for (const part of [...parts, `voice/fr/${readdirSync(join(game, 'voice', 'fr'))[0]}`, `models/${readdirSync(join(game, 'models'))[0]}`]) {
    const res = await fetch(`http://localhost:${port}/${part}`);
    must(res.ok && (await res.arrayBuffer()).byteLength > 0, `serves ${part}`);
  }

  const { id } = (await desk('new', 'Check')) as { id: string };
  for (let i = 0; i < 2; i++) {
    const link = new Link({ url: `ws://localhost:${port}/table`, code: state.code, role: 'classic', keep: () => {}, onState: () => {} });
    links.push(link);
    await soon(() => link.state.line === 'open', 'the line is open');
    link.say({ m: 'enter', name: `Bot ${i + 1}` });
    await soon(() => link.state.you, 'a player sits');
  }
  const wire: Wire = {
    room: () => links.reduce((a, b) => (b.state.room!.rev > a.state.room!.rev ? b : a)).state.room as unknown as Room,
    async send(by, order) {
      const why = await links.find((l) => l.state.you === by)!.send(order);
      await soon(() => links.every((l) => l.state.room!.rev === wire.room().rev), 'everybody is told');
      return why;
    },
  };
  await sitDown(wire);
  must((await together(wire, wire.room().leader!, { o: 'begin', region: 'vale', difficulty: 'story' })) === null, 'a story begins');
  must((await playStory(wire, 1)) === 1, 'two players win its first chapter');

  const two = start();
  must((await two.over) === 0 && two.said().includes(`localhost:${port}/`), 'a second start leads to the first');

  const { rev } = wire.room();
  one.child.kill('SIGKILL');
  await one.over;
  one = start();
  state = await up(one.child);
  must(state.open === id, 'killed and started again, it opens the same table');
  await soon(() => links.every((l) => l.state.line === 'open' && l.state.you && l.state.room!.here.length === 2), 'everybody is back');
  must(wire.room().rev >= rev && wire.room().campaign!.completed.length === 1, 'nothing is lost');

  await desk('quit');
  must((await one.over) === 0 && !existsSync(join(data, 'host.json')), 'stops from its page');
  must(!one.said().includes('Error'), 'without a complaint');
} catch (e) {
  console.error(one.said());
  throw e;
} finally {
  for (const l of links) l.close();
  one.child.kill('SIGKILL');
  await one.over;
  rmSync(data, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
