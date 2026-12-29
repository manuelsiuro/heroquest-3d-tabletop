// Bots play a land's whole campaign around a real host, through real sockets, and what the host costs is measured.
// Usage: npx tsx scripts/dev/lanRun.ts [--region=coast] [--players=4] [--quests=99] [--cuts=0.01]
// --cuts: the share of orders during which somebody's line is cut.
import { mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { playStory, sitDown, together, type Wire } from '../../bot/botTable';
import { startHost } from '../../server/host';
import { REGION_IDS } from '../../src/content/world/region';
import { chaptersOf } from '../../src/content/world/regions';
import { Link } from '../../src/table/link';
import type { Room } from '../../src/table/types';

const option = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const region = REGION_IDS.find((id) => id === option('region')) ?? 'vale';
const players = Number(option('players') ?? 4);
const cuts = Number(option('cuts') ?? 0);
const data = mkdtempSync(join(tmpdir(), 'ashen-lan-run-'));
const complaints: string[] = [];

const host = await startHost({ game: data, data, port: 0, tell: (l) => complaints.push(l) });
const soon = async (ok: () => unknown) => {
  while (!ok()) await new Promise((r) => setTimeout(r, 1));
};
await fetch(`http://localhost:${host.port}/desk/new`, { method: 'POST', headers: { 'x-desk': '1' } });
const links: Link[] = [];
for (let i = 0; i < players; i++) {
  const link = new Link({ url: `ws://localhost:${host.port}/table`, code: host.code, role: 'classic', keep: () => {}, onState: () => {} });
  links.push(link);
  await soon(() => link.state.line === 'open');
  link.say({ m: 'enter', name: `Bot ${i + 1}` });
  await soon(() => link.state.you);
}

const took: number[] = [];
let cut = 0;
const newest = () => links.reduce((a, b) => (b.state.room!.rev > a.state.room!.rev ? b : a));
const wire: Wire = {
  room: () => newest().state.room as unknown as Room,
  async send(by, order) {
    const from = performance.now();
    const going = links.find((l) => l.state.you === by)!.send(order);
    const cutNow = Math.random() < cuts;
    if (cutNow) links[Math.floor(Math.random() * links.length)].cut(), cut++;
    const why = await going;
    if (!cutNow) took.push(performance.now() - from);
    await soon(() => links.every((l) => l.state.line === 'open' && l.state.you && l.state.room!.rev === newest().state.room!.rev && l.state.room!.here.length === players));
    return why;
  },
};

const start = Date.now();
await sitDown(wire);
await together(wire, wire.room().leader!, { o: 'begin', region, difficulty: 'standard' });
const won = await playStory(wire, Number(option('quests') ?? 99));
const { id, rev } = wire.room();
const size = (dir: string): number => readdirSync(dir, { withFileTypes: true }).reduce((n, f) => n + (f.isDirectory() ? size(join(dir, f.name)) : statSync(join(dir, f.name)).size), 0);
took.sort((a, b) => a - b);
const at = (share: number) => took[Math.floor((took.length - 1) * share)].toFixed(1);
console.log(`${region}, ${players} players: ${won} of ${chaptersOf({ region }).length} chapters won, ${rev} turns in ${((Date.now() - start) / 1000).toFixed(0)} s, ${cut} lines cut`);
console.log(`an order, there and back and on the disk: ${at(0.5)} ms (95%: ${at(0.95)}, most: ${at(1)})`);
console.log(`the table's folder: ${(size(join(data, 'tables', id)) / 1000).toFixed(0)} kB; memory: ${(process.memoryUsage().rss / 1e6).toFixed(0)} MB`);
for (const c of complaints) console.log('!', c);
for (const l of links) l.close();
await host.close();
rmSync(data, { recursive: true, force: true });
process.exit(complaints.length ? 1 : 0);
