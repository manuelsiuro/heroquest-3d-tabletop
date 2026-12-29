// A long evening on a bad network: bots play table after table (every land, the Deep Vaults, today's vault, the
// scenarios) around a host in a program of its own. Each device is behind a line that lags, stands still and
// breaks, and the host is killed now and then; what it had told must be there when it is back.
// Usage: npx tsx scripts/dev/lanSoak.ts [--minutes=240] [--players=4] [--think=0] [--kill=10] [--calm]
// --think: how long each player waits before an order, in ms; --kill: the host is killed every so many minutes (0: never); --calm: a good network.
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { connect, createServer, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unlike } from '../../bot/fuzz';
import { playDay, playDelve, playStory, playTale, sitDown, together, type Wire } from '../../bot/botTable';
import { REGION_IDS } from '../../src/content/world/region';
import { dayOf } from '../../src/engine/daily';
import { activateFor } from '../../src/scenario/customScenarios';
import { Link } from '../../src/table/link';
import { stairs } from '../../src/table/room';
import type { Room } from '../../src/table/types';

const option = (name: string, usual: number) => Number(process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? usual);
const minutes = option('minutes', 240);
const players = option('players', 4);
const think = option('think', 0);
const kill = option('kill', 10);
const calm = process.argv.includes('--calm');
const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const until = async (ok: () => unknown, what: string, ms = 90_000) => {
  for (const from = Date.now(); !ok(); await pause(2)) if (Date.now() - from > ms) throw new Error(`waited in vain: ${what}`);
};
const between = (a: number, b: number) => a + Math.random() * (b - a);

// ---------------------------------------------------------------- the host
const data = mkdtempSync(join(tmpdir(), 'ashen-soak-'));
const game = join(data, 'game');
mkdirSync(game);
writeFileSync(join(game, 'index.html'), '');
const port = 20_000 + Math.floor(Math.random() * 20_000);
const complaints: string[] = [];
let child: ChildProcess;
const desk = async (what: string) => (await fetch(`http://localhost:${port}/desk/${what}`, { method: what === 'state' ? 'GET' : 'POST', headers: { 'x-desk': '1' } })).json() as Promise<{ code: string; open: string | null; scenarios: Array<{ key: string }> }>;
async function up() {
  child = spawn(process.execPath, ['--import', 'tsx', 'server/main.ts', `--port=${port}`, `--data=${data}`, `--game=${game}`], { stdio: ['ignore', 'ignore', 'pipe'] });
  child.stderr!.on('data', (d: Buffer) => complaints.push(String(d).trim()));
  for (let i = 0; i < 400; i++) {
    const s = await desk('state').catch(() => null);
    if (s) return s;
    await pause(25);
  }
  throw new Error(`the host does not start: ${complaints.join('\n')}`);
}
const memory = () => Number(execFileSync('ps', ['-o', 'rss=', '-p', String(child.pid)])) / 1000;

// ---------------------------------------------------------------- the network
const count = { orders: 0, cut: 0, stood: 0, killed: 0, refused: 0, again: 0 };
/** One line, both ways: what goes in comes out later, in order, unless the line is still or broken. */
function carry(from: Socket, to: Socket) {
  let last = 0;
  const waiting: Buffer[] = [];
  from.on('data', (d: Buffer) => {
    const now = Date.now();
    let late = calm ? 0 : between(1, 12);
    if (!calm && Math.random() < 0.02) late += between(100, 600);
    // (a phone at the end of the garden: nothing for a while, then everything at once, or the line is given up first)
    if (!calm && Math.random() < 0.0006) (late += between(3_000, 16_000)), count.stood++;
    last = Math.max(last, now + late);
    waiting.push(d);
    // (whichever timer is first, the pieces keep their order)
    setTimeout(() => {
      const next = waiting.shift()!;
      if (to.writable) to.write(next);
    }, last - now);
  });
  from.on('close', () => to.destroy());
  from.on('error', () => to.destroy());
}
const network = createServer((a) => {
  const b = connect(port, '127.0.0.1');
  carry(a, b);
  carry(b, a);
  if (!calm) {
    const end = setTimeout(() => (a.destroy(), count.cut++), between(20_000, 240_000));
    a.on('close', () => clearTimeout(end));
  }
});
await new Promise<void>((ok) => network.listen(0, '127.0.0.1', ok));
const way = `ws://127.0.0.1:${(network.address() as { port: number }).port}/table`;

// ---------------------------------------------------------------- the players
const { code } = await up();
const links = Array.from({ length: players }, () => {
  const link: Link = new Link({ url: way, code, role: 'classic', keep: () => {}, onState: () => {} });
  return link;
});
const newest = () => links.reduce((a, b) => ((b.state.room?.rev ?? -1) > (a.state.room?.rev ?? -1) ? b : a)).state.room as unknown as Room;
const everybody = (table: string) => {
  const r = newest();
  return links.every((l) => l.state.line === 'open' && l.state.you && l.state.room?.id === table && l.state.room.rev === r.rev && l.state.room.here.length === players);
};
let learnt = '';
let table = '';
const took: number[] = [];
let killAt = Date.now() + kill * 60_000;
const kept = (r: Room) => JSON.parse(JSON.stringify({ quest: r.quest && { state: r.quest.state, tally: r.quest.tally, log: r.quest.log }, campaign: r.campaign, run: r.run, book: r.book, seats: r.seats, stairs: stairs(r), at: r.at, way: r.way })) as unknown;

const wire: Wire = {
  room() {
    const r = newest();
    const id = r.at === 'tale' && r.quest && !r.quest.day ? r.quest.state.questId : '';
    if (id && id !== learnt) activateFor(r.pack!, (learnt = id));
    return r;
  },
  async send(by, order) {
    if (think) await pause(between(0.5, 1.5) * think);
    if (kill && Date.now() > killAt && !newest().vote) {
      const was = kept(newest());
      child.kill('SIGKILL');
      await new Promise((ok) => child.once('exit', ok));
      count.killed++;
      await up();
      await until(() => everybody(table), 'everybody back after the host');
      killAt = Date.now() + kill * 60_000;
      const other = unlike(was, kept(newest()));
      if (other) throw new Error(`the host came back with another table at turn ${newest().rev}: ${other.slice(0, 500)}`);
    }
    const from = performance.now();
    const why = await links.find((l) => l.state.you === by)!.send(order);
    took.push(performance.now() - from);
    count.orders++;
    await until(() => everybody(table), 'everybody back');
    // (somebody was away for a moment, and the others had settled it without them)
    if (why && order.o === 'pick' && !newest().vote) return null;
    return why;
  },
};

// ---------------------------------------------------------------- the evening
const started = Date.now();
const over = () => Date.now() - started > minutes * 60_000;
const size = (dir: string): number => readdirSync(dir, { withFileTypes: true }).reduce((n, f) => n + (f.isDirectory() ? size(join(dir, f.name)) : statSync(join(dir, f.name)).size), 0);
function tell() {
  const t = took.splice(0).sort((a, b) => a - b);
  const at = (share: number) => (t[Math.floor((t.length - 1) * share)] ?? 0).toFixed(0);
  console.log(`${((Date.now() - started) / 60_000).toFixed(0)} min: ${JSON.stringify(count)}; order ${at(0.5)} ms (99%: ${at(0.99)}, most ${at(1)}); host ${memory().toFixed(0)} MB; tables ${(size(join(data, 'tables')) / 1000).toFixed(0)} kB; ${complaints.length} complaints`);
}
const clock = setInterval(tell, 600_000);

async function sitAt(name: string) {
  table = ((await (await fetch(`http://localhost:${port}/desk/new`, { method: 'POST', headers: { 'x-desk': '1' }, body: name })).json()) as { id: string }).id;
  await until(() => links.every((l) => l.state.room?.id === table), 'the new table');
  for (const [i, l] of links.entries()) {
    // (what is not an order is not sent again when the line breaks)
    for (let k = 0; !l.state.you; k++) {
      if (k > 20) throw new Error('a player cannot sit down');
      l.say({ m: 'enter', name: `Bot ${i + 1}` });
      await until(() => l.state.you, 'a seat', 5_000).catch(() => {});
    }
  }
  await until(() => everybody(table), 'everybody at the table');
  await sitDown(wire);
}

const failed: string[] = [];
const packs = () => links[0].state.packs.map((p) => p.id);
for (let n = 0; !over(); n++) {
  const region = REGION_IDS[n % REGION_IDS.length];
  await sitAt(`Evening ${n + 1}`);
  const parts: Array<[string, () => Promise<unknown>]> = [
    ['begin', () => together(wire, wire.room().leader!, { o: 'begin', region, difficulty: 'standard' })],
    [`story of ${region}`, () => playStory(wire, 4)],
    ['daily', () => playDay(wire, dayOf(new Date()))],
    ['delve', () => playDelve(wire, `delve-long-2-0-${1 + Math.floor(Math.random() * 9999)}`, (r) => stairs(r)?.quest ?? null)],
    ...packs().map((id): [string, () => Promise<unknown>] => [`scenario ${id}`, () => playTale(wire, id, 4)]),
    [`rest of ${region}`, () => playStory(wire)],
  ];
  for (const [what, play] of parts) {
    // (an answer that got lost with a host that was killed may leave a bot with a plan that no longer holds: it thinks again)
    for (let k = 0; !over(); k++) {
      try {
        await play();
        break;
      } catch (e) {
        const why = String(e);
        if (!why.includes('is refused') || k >= 5) {
          failed.push(`${what}: ${why}`);
          console.log(`! ${what}: ${why}`);
          break;
        }
        count.again++;
        console.log(`  again, ${what}: ${why.slice(0, 200)} (killed ${count.killed}, over: ${newest().over?.state.questId ?? 'nothing'}, rev ${newest().rev})`);
        if (newest().quest && what !== 'begin' && !what.includes(' of ')) await together(wire, wire.room().here[0], { o: 'abandon' });
        if (newest().at === 'tale') await together(wire, wire.room().here[0], { o: 'turn', to: 'land' });
      }
    }
  }
}
tell();
clearInterval(clock);
for (const c of complaints) console.log('!', c.slice(0, 2000));
for (const l of links) l.close();
child!.kill('SIGTERM');
await new Promise((ok) => child.once('exit', ok));
rmSync(data, { recursive: true, force: true });
console.log(failed.length || complaints.length ? 'not well' : 'all well');
process.exit(failed.length || complaints.length ? 1 : 0);
