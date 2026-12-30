// The host (server/) behind real sockets: who gets in, what this computer alone may ask, lines that are
// cut, and a program that is killed in the middle of the game.
import { type ChildProcess, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket as Raw } from 'ws';
import { playStory, sitDown, together, type Wire } from '../bot/botTable';
import { pick, unlike } from '../bot/fuzz';
import { alone } from '../server/alone';
import { startHost, type Host, type HostOptions } from '../server/host';
import { Shelf } from '../server/shelf';
import { chaptersOf } from '../src/content/world/regions';
import { companyGets, newCampaign } from '../src/engine/campaign';
import { dayOf } from '../src/engine/daily';
import { readSaveFile } from '../src/game/transfer';
import { SAVE_VERSION } from '../src/game/storage';
import { rng } from '../src/lib/math';
import { getBundledScenarios } from '../src/scenario/bundled';
import { deactivateCustomScenario } from '../src/scenario/customScenarios';
import { Link, type LinkOptions } from '../src/table/link';
import { PROTOCOL } from '../src/table/protocol';
import { hostStep, roomStep } from '../src/table/room';
import { COMPANION, companionsAct, playerOf } from '../src/table/seats';
import type { Order, PlayerId, Room } from '../src/table/types';

const FIRST = chaptersOf({ region: 'vale' })[0].id;
let dir: string;
let host: Host | null = null;
const links: Link[] = [];

const game = () => join(dir, 'game');
const data = () => join(dir, 'data');

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'ashen-host-'));
  mkdirSync(join(game(), 'assets'), { recursive: true });
  writeFileSync(join(game(), 'index.html'), '<!doctype html><title>game</title>');
  writeFileSync(join(game(), 'assets', 'a.js'), '0123456789');
  writeFileSync(join(dir, 'secret.txt'), 'secret');
});
afterEach(async () => {
  for (const l of links.splice(0)) l.close();
  await host?.close();
  host = null;
  rmSync(dir, { recursive: true, force: true });
});

/** (the same dice at each run of the tests) */
let seed = 0;
const start = async (limits: HostOptions['limits'] = {}) => (host = await startHost({ game: game(), data: data(), port: 0, seed: () => ++seed, limits: { grace: 60, ...limits }, tell: (l) => void errors.push(l) }));
const errors: string[] = [];

/** Something true before long. */
async function soon(what: () => unknown, said: string, most = 8000) {
  for (const end = Date.now() + most; Date.now() < end; await new Promise((ok) => setTimeout(ok, 5))) if (what()) return;
  throw new Error(`not in time: ${said}`);
}

interface Dev {
  link: Link;
  words: string[];
  refused: string[];
}
const at = (port: number, code: string, more: Partial<LinkOptions> = {}): Dev => {
  const d: Dev = { words: [], refused: [], link: null as never };
  d.link = new Link({ url: `ws://localhost:${port}/table`, code, role: 'classic', keep: (w) => void d.words.push(w), onState: () => {}, onRefused: (w) => void d.refused.push(w), ...more });
  links.push(d.link);
  return d;
};
const open = async (d: Dev) => (await soon(() => d.link.state.line === 'open', 'the line is open'), d);
const asks = async (what: string, body?: string, id = '', head: Record<string, string> = { 'x-desk': '1' }) => {
  const res = await fetch(`http://localhost:${host!.port}/desk/${what}${id && `/${id}`}`, { method: body === undefined ? 'GET' : 'POST', body, headers: head });
  return { status: res.status, body: (await res.json()) as Record<string, never> };
};

/** Devices around a table; the last one told is waited for. */
class Around implements Wire {
  constructor(public devs: Dev[]) {}
  room = () => this.devs.map((d) => d.link.state.room!).reduce((a, b) => (b.rev > a.rev ? b : a)) as unknown as Room;
  of = (id: PlayerId) => this.devs.find((d) => d.link.state.you === id)!;
  send = (by: PlayerId, order: Order) => this.of(by).link.send(order);
}

async function sat(n: number, port = host!.port, code = host!.code): Promise<Around> {
  const devs: Dev[] = [];
  for (let i = 0; i < n; i++) {
    const d = await open(at(port, code));
    d.link.say({ m: 'enter', name: `Bot ${i}` });
    await soon(() => d.link.state.you, `bot ${i} sits`);
    devs.push(d);
  }
  await soon(() => devs.every((d) => d.link.state.room?.here.length === n), 'all here');
  return new Around(devs);
}

describe('the door', () => {
  it('serves the game, its parts, and nothing beside it', async () => {
    const { port } = await start();
    const url = `http://localhost:${port}`;
    expect(await (await fetch(url)).text()).toContain('game');
    const js = await fetch(`${url}/assets/a.js`);
    expect(js.headers.get('content-type')).toContain('javascript');
    expect((await fetch(`${url}/assets/a.js`, { headers: { 'if-none-match': js.headers.get('etag')! } })).status).toBe(304);
    const part = await fetch(`${url}/assets/a.js`, { headers: { range: 'bytes=2-4' } });
    expect([part.status, await part.text(), part.headers.get('content-range')]).toEqual([206, '234', 'bytes 2-4/10']);
    expect((await fetch(`${url}/assets/a.js`, { headers: { range: 'bytes=20-30' } })).status).toBe(416);
    const raw = (path: string, headers: Record<string, string> = {}) =>
      new Promise<number>((ok) => request({ port, path, headers }, (res) => (res.resume(), ok(res.statusCode!))).end());
    for (const path of ['/../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '/assets/../../secret.txt', '/%00', '/%', '/assets', '/sw.js']) expect(await raw(path), path).toBe(404);
    // a page from elsewhere that gives itself this computer's address
    expect(await raw('/', { host: 'evil.example.com' })).toBe(403);
    expect((await fetch(url, { method: 'POST', body: 'x' })).status).toBe(405);
  });

  it('lets in who knows the word, and no page from elsewhere', async () => {
    const { port, code } = await start({ wrong: 3 });
    const no = at(port, 'WRONG');
    await soon(() => no.link.state.line === 'closed', 'refused');
    expect(no.link.state.why).toBe('code');
    await open(at(port, code.toLowerCase()));

    const raw = (headers: Record<string, string>, first?: string) =>
      new Promise<string>((ok) => {
        const ws = new Raw(`ws://localhost:${port}/table`, { headers });
        ws.on('unexpected-response', (_q, res) => ok(String(res.statusCode)));
        ws.on('error', () => ok('error'));
        ws.on('open', () => (first ? ws.send(first) : ok('open')));
        ws.on('message', (m) => ok(String(m)));
      });
    expect(await raw({ origin: 'https://evil.example.com' })).toBe('401');
    expect(await raw({ origin: `http://localhost:${port}` })).toBe('open');
    expect(await raw({}, JSON.stringify({ m: 'hello', v: PROTOCOL + 1, code, role: 'pad' }))).toContain('version');
    expect(await raw({}, JSON.stringify({ m: 'order', id: 'x', order: { o: 'halt' } }))).toContain('code');
    expect(await raw({}, 'nonsense')).toContain('refused');
    // whoever tries word after word is not heard any more, even with the right one
    for (let i = 0; i < 3; i++) await raw({}, JSON.stringify({ m: 'hello', v: PROTOCOL, code: `NO${i}`, role: 'pad' }));
    expect(await raw({}, JSON.stringify({ m: 'hello', v: PROTOCOL, code, role: 'pad' }))).toContain('bye');
  });

  it('answers the desk on this computer, and only to its own page', async () => {
    await start();
    expect((await asks('state', undefined, '', {})).status).toBe(404);
    expect((await asks('state', undefined, '', { 'x-desk': '1', origin: 'https://evil.example.com' }).catch(() => ({ status: 403 }))).status).toBe(403);
    expect((await asks('constructor')).status).toBe(404);
    expect((await asks('open', '', 'aaaaaaaa')).status).toBe(400);
    const { body } = await asks('new', 'Friday');
    const state = (await asks('state')).body as unknown as { open: string; tables: Array<{ id: string; name: string }> };
    expect(state.open).toBe(body.id);
    expect(state.tables).toMatchObject([{ id: body.id, name: 'Friday' }]);
    expect((await asks('remove', '', body.id)).status).toBe(200);
    expect(readdirSync(join(data(), 'tables'))).toEqual([]);
  });

  it('answers the desk by this computer’s own names alone, and in no other page’s frame', async () => {
    const { port } = await start();
    const by = (host: string) =>
      new Promise<number>((ok, no) => {
        request({ port, host: '127.0.0.1', path: '/desk/state', headers: { host, origin: `http://${host}`, 'x-desk': '1' } }, (res) => (res.resume(), ok(res.statusCode!))).on('error', no).end();
      });
    expect([await by('evil.local'), await by(`192.168.1.20:${port}`), await by(`localhost:${port}`), await by('127.0.0.1')]).toEqual([403, 403, 200, 200]);
    expect((await fetch(`http://localhost:${port}/`)).headers.get('content-security-policy')).toContain('frame-ancestors');
  });

  it('is not kept shut by lines on which nobody says who they are', async () => {
    const { port, code } = await start({ hello: 300 });
    const mute = Array.from({ length: 20 }, () => new Raw(`ws://localhost:${port}/table`));
    let gone = 0;
    for (const m of mute) m.on('error', () => {}).on('close', () => gone++);
    await soon(() => gone === 20, 'all let go', 4000);
    await open(at(port, code));
  });

  it('lets go of a device that floods it', async () => {
    const { port, code } = await start();
    const d = await open(at(port, code));
    for (let i = 0; i < 200; i++) d.link.say({ m: 'ping', at: i });
    await soon(() => d.link.state.line === 'lost', 'let go');
  });
});

describe('players', () => {
  it('come back by their device, their number, or the leader’s word', async () => {
    const { port, code } = await start();
    await asks('new', 'Friday');
    const a = await open(at(port, code));
    a.link.say({ m: 'enter', name: 'Ana', colour: 'sky', pin: '1234' });
    await soon(() => a.link.state.you, 'Ana sits');
    const b = await open(at(port, code));
    b.link.say({ m: 'enter', name: ' ana ' });
    await soon(() => b.refused.includes('lan.err.name'), 'one Ana only');
    b.link.say({ m: 'enter', name: 'Ben', colour: 'sky' });
    await soon(() => b.link.state.you, 'Ben sits');
    const ben = b.link.state.you!;
    const ana = a.link.state.you!;
    expect(b.link.state.room!.players.map((p) => p.name)).toEqual(['Ana', 'Ben']);
    expect(new Set(b.link.state.room!.players.map((p) => p.colour)).size).toBe(2);
    expect(readFileSync(join(data(), 'players.json'), 'utf8')).not.toMatch(/1234"/);
    expect(readFileSync(join(data(), 'players.json'), 'utf8')).not.toContain(b.words[0]);

    // the same device, without the table's word
    b.link.close();
    await soon(() => !a.link.state.room!.here.includes(ben), 'Ben has left');
    const again = await open(at(port, 'NOPE', { device: b.words[0] }));
    expect(again.link.state.you).toBe(ben);
    again.link.close();

    // another device: the leader says whether it is Ben
    const c = await open(at(port, code));
    expect(c.link.state.known).toMatchObject([{ id: ana, pin: true }, { id: ben, pin: false }]);
    c.link.say({ m: 'enter', as: ben });
    await soon(() => a.link.state.knocks.length, 'the leader is asked');
    expect(c.link.state.waiting).toBe(true);
    a.link.say({ m: 'admit', knock: a.link.state.knocks[0].knock, yes: false });
    await soon(() => c.refused.includes('lan.err.no'), 'no');
    c.link.say({ m: 'enter', as: ben });
    await soon(() => a.link.state.knocks.length, 'the leader is asked again');
    // (only the leader's word counts)
    c.link.say({ m: 'admit', knock: a.link.state.knocks[0].knock, yes: true });
    await soon(() => c.refused.includes('lan.err.leader'), 'not one’s own');
    a.link.say({ m: 'admit', knock: a.link.state.knocks[0].knock, yes: true });
    await soon(() => c.link.state.you === ben, 'yes');

    // with a number, nobody needs to be asked
    const d = await open(at(port, code));
    d.link.say({ m: 'enter', as: ana, pin: '9999' });
    await soon(() => d.refused.includes('lan.err.pin'), 'a wrong number');
    d.link.say({ m: 'enter', as: ana, pin: '1234' });
    await soon(() => d.link.state.you === ana, 'the right one');

    // somebody known from another table may take a number there
    await asks('new', 'Saturday');
    await soon(() => a.link.state.line === 'open' && !a.link.state.known.length, 'an empty table');
    c.link.say({ m: 'enter', name: 'Ben', pin: '4321' });
    await soon(() => a.link.state.known.some((p) => p.id === ben && p.pin), 'Ben, with a number');
  });

  it('take a number once they sit, change it, and give it up; nobody else’s', async () => {
    const { port, code } = await start();
    await asks('new', 'Sunday');
    const a = await open(at(port, code));
    a.link.say({ m: 'pin', pin: '1111' });
    await soon(() => a.refused.includes('lan.err.stranger'), 'nobody sits there yet');
    a.link.say({ m: 'enter', name: 'Ana' });
    await soon(() => a.link.state.you, 'Ana sits');
    const ana = a.link.state.you!;
    const has = (d: typeof a) => d.link.state.known.find((p) => p.id === ana)?.pin;
    const b = await open(at(port, code));
    expect([has(a), has(b)]).toEqual([false, false]);
    a.link.say({ m: 'pin', pin: '2468' });
    await soon(() => has(a) && has(b), 'both screens know');
    expect(readFileSync(join(data(), 'players.json'), 'utf8')).not.toMatch(/2468"/);
    a.link.say({ m: 'pin', pin: '1357' });
    await soon(() => a.link.state.line === 'open', 'changed');
    b.link.say({ m: 'enter', as: ana, pin: '2468' });
    await soon(() => b.refused.includes('lan.err.pin'), 'the old one is no good');
    b.link.say({ m: 'enter', as: ana, pin: '1357' });
    await soon(() => b.link.state.you === ana, 'the new one is');
    a.link.say({ m: 'pin', pin: '' });
    await soon(() => has(a) === false && has(b) === false, 'none any more');
  });

  it('keeps a shared screen out of the seats, and holds the phones back until it has shown what happened', async () => {
    const { port, code } = await start();
    await asks('new', '');
    const tv = await open(at(port, code, { role: 'display' }));
    tv.link.say({ m: 'enter', name: 'TV' });
    await soon(() => tv.refused.length, 'a screen does not play');
    const pad = await open(at(port, code, { role: 'pad' }));
    pad.link.say({ m: 'enter', name: 'Ana' });
    await soon(() => pad.link.state.you, 'Ana sits');
    const rev = pad.link.state.room!.rev;
    expect(pad.link.state.seen).toBeLessThan(rev);
    tv.link.say({ m: 'seen', rev });
    await soon(() => pad.link.state.seen === rev, 'shown');
    tv.link.close();
    await soon(() => pad.link.state.seen === null, 'no screen, no waiting');
  });
});

describe('whoever comes back', () => {
  it('needs one line only, however long they were away', async () => {
    const { port, code } = await start();
    await asks('new', '');
    const [a] = (await sat(1)).devs;
    const lines: string[] = [];
    const again = await open(at(port, code, { onState: (s) => void (lines.at(-1) !== s.line && lines.push(s.line)) }));
    again.link.say({ m: 'enter', name: 'Ben' });
    await soon(() => a.link.state.room!.here.length === 2, 'Ben sits');
    // (the first attempt comes after the table has been told that he is gone)
    const { rev } = a.link.state.room!;
    again.link.cut();
    await soon(() => a.link.state.room!.rev === rev + 2 && again.link.state.room!.rev === rev + 2, 'gone, and back');
    await new Promise((ok) => setTimeout(ok, 300));
    expect(lines).toEqual(['open', 'lost', 'open']);
    expect(again.link.state.room!.rev).toBe(a.link.state.room!.rev);
  });

  it('is let in by whoever leads now', async () => {
    const { port, code } = await start();
    await asks('new', '');
    const { devs } = await sat(3);
    const [a, b, c] = devs;
    const id = c.link.state.you!;
    c.link.close();
    const other = await open(at(port, code));
    other.link.say({ m: 'enter', as: id });
    await soon(() => a.link.state.knocks.length, 'the leader is asked');
    a.link.close();
    await soon(() => b.link.state.knocks.length, 'the next one is asked');
    b.link.say({ m: 'admit', knock: b.link.state.knocks[0].knock, yes: true });
    await soon(() => other.link.state.you === id, 'in');
  });

  it('waits for nobody when the last one who could say so is gone', async () => {
    const { port, code } = await start();
    await asks('new', '');
    const [a] = (await sat(1)).devs;
    const id = a.link.state.you!;
    const other = await open(at(port, code));
    other.link.say({ m: 'enter', as: id });
    await soon(() => a.link.state.knocks.length, 'asked');
    a.link.close();
    await soon(() => other.link.state.you === id, 'in');
    expect(other.link.state.room!.here).toEqual([id]);
  });

  it('leaves no question behind when the table is closed', async () => {
    const { port, code } = await start();
    await asks('new', '');
    const w = await sat(2);
    const [a, b] = w.devs;
    const { id } = w.room();
    const other = await open(at(port, code));
    other.link.say({ m: 'enter', as: b.link.state.you! });
    await soon(() => a.link.state.knocks.length, 'the leader is asked');
    await asks('close', '');
    await soon(() => !a.link.state.room, 'closed');
    await asks('open', '', id);
    await soon(() => a.link.state.you, 'open again');
    expect(a.link.state.knocks).toEqual([]);
  });

  it('finds a talk that is open on a shared screen, and none once its player has left the table', async () => {
    const { port, code } = await start();
    await asks('new', '');
    const [a] = (await sat(1)).devs;
    const talk = { hero: 'ranger', folk: 'chandler', node: 'hello' } as const;
    a.link.say({ m: 'talk', talk });
    const tv = await open(at(port, code, { role: 'display' }));
    await soon(() => tv.link.state.talk, 'the talk');
    expect(tv.link.state.talk).toEqual(talk);
    a.link.say({ m: 'leave' });
    await soon(() => !tv.link.state.talk, 'the end of the talk');
  });

  it('is known by their table, though the list of players is damaged', async () => {
    await start();
    await asks('new', '');
    const w = await sat(2);
    const [{ id }] = w.room().players;
    const table = w.room().id;
    for (const d of w.devs) d.link.close();
    await host!.close();
    writeFileSync(join(data(), 'players.json'), '{"v":1,"pla');
    await start();
    expect(readdirSync(data()).filter((f) => f.startsWith('players.damaged-'))).toHaveLength(1);
    await asks('open', '', table);
    const d = await open(at(host!.port, host!.code));
    d.link.say({ m: 'enter', as: id });
    await soon(() => d.link.state.room?.here.includes(id), 'here');
    expect(d.link.state.you).toBe(id);
  });
});

describe('saves', () => {
  it('gives a company from a game alone a table, and gives it back', async () => {
    await start();
    const c = companyGets(newCampaign(undefined, 'standard', 'coast'), 123);
    expect((await asks('import', '{}')).body.why).toBe('lan.err.save.broken');
    expect((await asks('import', JSON.stringify({ version: SAVE_VERSION + 1 }))).body.why).toBe('lan.err.save.version');
    const { body } = await asks('import', JSON.stringify({ version: SAVE_VERSION, campaign: c, quest: null, book: null, scenarios: [], settings: null }));
    const out = await (await fetch(`http://localhost:${host!.port}/desk/export/${body.id}`)).text();
    const file = readSaveFile(out);
    expect(typeof file).toBe('object');
    expect(unlike((file as { campaign: object }).campaign, c)).toBeNull();
  });

  it('stands by what is on the disk when something else cannot be written', async () => {
    await start();
    await asks('new', '');
    const w = await sat(1);
    const by = w.room().players[0].id;
    await sitDown(w);
    await together(w, by, { o: 'begin', region: 'vale', difficulty: 'story' });
    const { id } = w.room();
    // (a folder where the file would be written: what a full disk does)
    const blocked = join(data(), 'players.json.new');
    mkdirSync(join(blocked, 'x'), { recursive: true });
    expect(await playStory(w, 1)).toBe(1);
    expect(w.room().campaign!.completed).toHaveLength(1);
    expect(new Shelf(join(data(), 'tables')).load(id)!.campaign!.completed).toHaveLength(1);
    expect(errors.splice(0).length).toBeGreaterThan(0);
    rmSync(blocked, { recursive: true, force: true });

    // a quest whose end cannot be written goes on, and is there at the next start
    expect(await together(w, by, { o: 'setOut', quest: chaptersOf({ region: 'vale' })[1].id })).toBeNull();
    const table = join(data(), 'tables', id, 'table.json.new');
    mkdirSync(join(table, 'x'), { recursive: true });
    expect(await w.send(by, { o: 'abandon' })).toBe('lan.err.disk');
    rmSync(table, { recursive: true, force: true });
    const { active } = w.room().quest!.state;
    expect(await w.send(by, { o: 'act', hero: active, a: { a: 'roll' } })).toBeNull();
    expect(errors.splice(0)).toHaveLength(1);
    expect(unlike(new Shelf(join(data(), 'tables')).load(id)!.quest!.state, w.room().quest!.state)).toBeNull();
  }, 30_000);

  it('gives a table away without touching the scenario another one is with', async () => {
    await start();
    const [one, two] = getBundledScenarios();
    const tables: string[] = [];
    let w!: Around;
    for (const { id } of [one, two]) {
      tables.push((await asks('new', '')).body.id);
      for (const l of links.splice(0)) l.close();
      w = await sat(1);
      expect(await w.send(w.room().players[0].id, { o: 'tale', pack: id })).toBeNull();
    }
    expect((await fetch(`http://localhost:${host!.port}/desk/export/${tables[0]}`)).status).toBe(200);
    expect(await w.send(w.room().players[0].id, { o: 'act', hero: w.room().quest!.state.active, a: { a: 'roll' } })).toBeNull();
  });

  it('is never without a table: its last backup stands in for a damaged one, whatever moment it stopped at', () => {
    const shelf = new Shelf(join(data(), 'tables'));
    let room = shelf.create('Friday', 1);
    const clock = { now: 5, seed: () => 3, pack: () => null };
    const take = (out: ReturnType<typeof roomStep>) => {
      expect(out.error).toBeUndefined();
      const next = out.turns.at(-1)!.room;
      shelf.save(room, next, clock.now++);
      room = next;
    };
    const file = (...f: string[]) => join(data(), 'tables', room.id, ...f);
    take(hostStep(room, { h: 'join', player: { id: 'p', name: 'Ana', colour: 'sky' } }, clock));
    take(roomStep(room, 'p', { o: 'begin', region: 'vale', difficulty: 'standard' }, clock));
    take(roomStep(room, 'p', { o: 'setOut', quest: FIRST }, clock));
    const early = readFileSync(file('quest.json'), 'utf8');
    take(roomStep(room, 'p', { o: 'act', hero: room.quest!.state.active, a: { a: 'roll' } }, clock));
    expect(unlike(shelf.load(room.id)!.quest!.state, JSON.parse(JSON.stringify(room.quest!.state)))).toBeNull();
    // the quest is over, and the computer stops before its file is gone
    const last = readFileSync(file('quest.json'), 'utf8');
    take(roomStep(room, 'p', { o: 'abandon' }, clock));
    writeFileSync(file('quest.json'), last);
    expect(shelf.load(room.id)!.quest).toBeNull();
    // or in the middle of writing the next
    take(roomStep(room, 'p', { o: 'setOut', quest: FIRST }, clock));
    writeFileSync(file('quest.json'), early);
    expect(shelf.load(room.id)!.quest).toBeNull();
    writeFileSync(file('table.json'), '{"v":1,"id":');
    const saved = shelf.load(room.id)!;
    expect(saved.players[0].name).toBe('Ana');
    expect(saved.campaign).not.toBeNull();
    expect(shelf.list()[0].broken).toBeUndefined();
    for (let i = 0; i < 9; i++) {
      take(roomStep(room, 'p', { o: 'abandon' }, clock));
      take(roomStep(room, 'p', { o: 'setOut', quest: FIRST }, clock));
    }
    expect(shelf.backups(room.id)).toHaveLength(10);
  });
});

describe('scenarios', () => {
  const [one, two] = getBundledScenarios();
  const both = { ...one, id: 'my/pack …', title: { en: 'Mine', fr: 'Le mien' }, chapters: [one.chapters[0], two.chapters[0]] };

  it('keeps those put on this computer, and tells the devices of them', async () => {
    await start();
    await asks('new', 'Friday');
    const w = await sat(1);
    const packs = () => w.devs[0].link.state.packs;
    const bundled = getBundledScenarios().length;
    await soon(() => packs().length === bundled, 'those of the game');
    expect((await asks('scenario', '{"version":1}')).body).toEqual({ why: 'lan.err.pack.broken' });
    expect((await asks('scenario', JSON.stringify(both))).status).toBe(200);
    await soon(() => packs().length === bundled + 1, 'one more');
    expect(packs()[0]).toMatchObject({ id: both.id, chapters: 2, title: both.title });
    await host!.close();
    await start();
    const [mine] = (await asks('state')).body.scenarios as Array<{ key: string }>;
    expect((await asks('unscenario', '', mine.key)).status).toBe(200);
    expect((await asks('state')).body.scenarios).toEqual([]);
  });

  it('goes on with a chapter, or with today’s vault, after the host was away', async () => {
    await start();
    await asks('new', 'Friday');
    const { devs } = await sat(1);
    const [{ link }] = devs;
    await asks('scenario', JSON.stringify(both));
    const device = devs[0].words.at(-1)!;
    const again = async () => {
      link.close();
      await host!.close();
      deactivateCustomScenario();
      await start();
      const [{ id }] = (await asks('state')).body.tables as Array<{ id: string }>;
      expect((await asks('open', '', id)).status).toBe(200);
      const d = await open(at(host!.port, host!.code, { device }));
      await soon(() => d.link.state.you, 'back');
      return d.link;
    };
    const act = async (l: Link) => {
      const { state } = l.state.room!.quest!;
      expect(await l.send({ o: 'act', hero: state.active, a: { a: state.heroes.some((h) => h.id === state.active && h.turn.rolled) ? 'end' : 'roll' } })).toBeNull();
      return l.state.room!;
    };
    // (without a prologue it sets out at once; no company of the table's own has to be there)
    expect(await link.send({ o: 'tale', pack: both.id })).toBeNull();
    const before = await act(link);
    let now = await again();
    expect(now.state.room).toMatchObject({ at: 'tale', campaign: null, pack: { id: both.id } });
    expect(unlike(now.state.room!.quest!.state, before.quest!.state)).toBeNull();
    await act(now);
    expect(await now.send({ o: 'abandon' })).toBeNull();
    expect(await now.send({ o: 'turn', to: 'land' })).toBeNull();
    const day = dayOf(new Date());
    expect(await now.send({ o: 'daily', day })).toBeNull();
    const vault = await act(now);
    now = await again();
    expect(now.state.room!.quest!.day).toBe(day);
    expect(unlike(now.state.room!.quest!.state, vault.quest!.state)).toBeNull();
    // what was put aside is still there
    expect(await now.send({ o: 'abandon' })).toBeNull();
    expect(await now.send({ o: 'turn', to: 'tale' })).toBeNull();
    expect(await now.send({ o: 'chapter' })).toBeNull();
  });
});

describe('the program', () => {
  it('says that a port is taken, and stops there', async () => {
    const { port } = await start();
    await expect(startHost({ game: game(), data: join(dir, 'other'), port })).rejects.toMatchObject({ code: 'EADDRINUSE' });
  });

  it('is alone with its saves', async () => {
    const file = join(data(), 'host.json');
    const first = await alone(data());
    expect(first.running).toBeUndefined();
    // this very process again: its number was another program's before
    first.at(1234);
    expect((await alone(data(), 0)).running).toBeUndefined();
    // a program that is there, and answers
    const { port } = await start();
    const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore' });
    const other = createServer((_, res) => res.end(JSON.stringify({ pid: child.pid })));
    await new Promise<void>((ok) => other.listen(0, ok));
    try {
      const at = (other.address() as AddressInfo).port;
      writeFileSync(file, JSON.stringify({ pid: child.pid, port: at }));
      const second = await alone(data(), 0);
      expect(second.running).toBe(at);
      second.release();
      expect(existsSync(file)).toBe(true);
      // its number, but not its host
      writeFileSync(file, JSON.stringify({ pid: child.pid, port }));
      expect((await alone(data(), 0)).running).toBeUndefined();
      // it was killed
      writeFileSync(file, JSON.stringify({ pid: child.pid, port: at }));
      child.kill('SIGKILL');
      await new Promise((ok) => child.once('exit', ok));
      const third = await alone(data());
      expect(third.running).toBeUndefined();
      third.release();
      expect(existsSync(file)).toBe(false);
      // cut while it was written
      writeFileSync(file, '');
      expect((await alone(data(), 1)).running).toBeUndefined();
    } finally {
      child.kill('SIGKILL');
      other.close();
    }
  });

  it('opens the last table again, and stops when it is asked to', async () => {
    let quit = 0;
    const again = async () => (host = await startHost({ game: game(), data: data(), port: 0, reopen: true, onQuit: () => void quit++ }));
    await again();
    expect((await asks('state')).body.open).toBeNull();
    const { id } = (await asks('new', '')).body as unknown as { id: string };
    await host!.close();
    await again();
    expect((await asks('state')).body.open).toBe(id);
    await asks('close', '');
    await host!.close();
    await again();
    expect((await asks('state')).body.open).toBeNull();
    // a table that has gone since
    await asks('open', '', id);
    await host!.close();
    rmSync(join(data(), 'tables', id), { recursive: true });
    await again();
    expect((await asks('state')).body.open).toBeNull();
    expect((await asks('quit', '')).status).toBe(200);
    await soon(() => quit === 1, 'asked to stop');
    await host!.close();
    await start();
    expect((await asks('quit', '')).status).toBe(400);
  });
});

describe('companions', () => {
  it('play the heroes nobody took, for a whole quest', async () => {
    await start({ leg: 0 });
    await asks('new', '');
    const w = await sat(2);
    expect(await together(w, w.room().leader!, { o: 'begin', region: 'vale', difficulty: 'story' })).toBeNull();
    expect(await playStory(w, 1)).toBe(1);
    expect(Object.values(w.room().seats).filter(Boolean)).toHaveLength(2);
  }, 60_000);

  it('take their turns though the host stopped just before', async () => {
    const { port } = await start();
    await asks('new', '');
    const w = await sat(2);
    expect(await together(w, w.room().leader!, { o: 'begin', region: 'vale', difficulty: 'story' })).toBeNull();
    expect(await together(w, w.room().leader!, { o: 'setOut', quest: FIRST })).toBeNull();
    // (no screen says it has shown anything, so the companions wait)
    for (const h of w.room().quest!.state.heroes) {
      const by = playerOf(w.room(), h.id);
      if (by !== COMPANION) expect(await w.send(by, { o: 'act', hero: h.id, a: { a: 'end' } })).toBeNull();
    }
    expect(companionsAct(w.room())).toBe(true);
    await host!.close();
    host = await startHost({ game: game(), data: data(), port, reopen: true, limits: { leg: 50 }, tell: (l) => void errors.push(l) });
    await soon(() => w.room().quest!.state.round === 2, 'the next round', 20_000);
  }, 40_000);
});

describe('a bad evening', () => {
  it('finds a host that was away as soon as it is back', async () => {
    const { port, code } = await start();
    const d = await open(at(port, code));
    await host!.close();
    await soon(() => d.link.state.line === 'lost', 'it is gone');
    await new Promise((ok) => setTimeout(ok, 700));
    host = await startHost({ game: game(), data: data(), port });
    await soon(() => d.link.state.line === 'open', 'back', 3500);
  });

  it('keeps what was asked until the table is open again', async () => {
    const { port } = await start();
    await asks('new', '');
    const w = await sat(2);
    const { id } = w.room();
    const [a, b] = w.devs;
    await host!.close();
    await soon(() => a.link.state.line === 'lost', 'it is gone');
    const asked = a.link.send({ o: 'say', text: 'still here' });
    host = await startHost({ game: game(), data: data(), port });
    // (back before anybody has opened a table)
    await soon(() => a.link.state.line === 'open' && !a.link.state.room, 'back, and no table');
    expect(await Promise.race([asked, new Promise((ok) => setTimeout(ok, 200, 'waits'))])).toBe('waits');
    await asks('open', '', id);
    expect(await asked).toBeNull();
    await soon(() => b.link.state.room?.chat.length, 'told');
    expect(b.link.state.room!.chat).toHaveLength(1);
    // another table is not the one it was asked of
    await asks('close', '');
    await soon(() => !a.link.state.room, 'closed');
    await host!.close();
    await soon(() => a.link.state.line === 'lost', 'gone again');
    const other = a.link.send({ o: 'say', text: 'for the first' });
    host = await startHost({ game: game(), data: data(), port });
    await asks('new', '');
    expect(await other).toBe('lan.err.gone');
  });

  it('plays on through cut lines, orders sent twice, and a host that is killed', async () => {
    let child: ChildProcess;
    const port = 20_000 + Math.floor(Math.random() * 20_000);
    const said: string[] = [];
    const run = () => {
      child = spawn(process.execPath, ['--import', 'tsx', 'server/main.ts', `--port=${port}`, `--data=${data()}`, `--game=${game()}`], { stdio: ['ignore', 'ignore', 'pipe'] });
      child.stderr!.on('data', (d: Buffer) => said.push(String(d)));
    };
    const up = async () => {
      for (let i = 0; i < 400; i++) {
        const res = await fetch(`http://localhost:${port}/desk/state`, { headers: { 'x-desk': '1' } }).catch(() => null);
        if (res) return (await res.json()) as { code: string; open: string | null; tables: Array<{ id: string }> };
        await new Promise((ok) => setTimeout(ok, 25));
      }
      throw new Error(`the host does not start: ${said.join('')}`);
    };
    const desk = (what: string) => fetch(`http://localhost:${port}/desk/${what}`, { method: 'POST', headers: { 'x-desk': '1' } });
    run();
    try {
      const { code } = await up();
      await desk('new');
      const w = await sat(3, port, code);
      const { id } = w.room();
      const r = rng(7);
      const done = { cut: 0, killed: 0 };
      const plain = w.send;
      let n = 0;
      w.send = async (by, order) => {
        n++;
        const d = w.of(by);
        const calm = !w.room().vote && order.o !== 'pick';
        const going = d.link.send(order);
        if (r() < 0.05) {
          // the line goes, perhaps before the order has left
          pick(r, w.devs).link.cut();
          done.cut++;
        }
        if (calm && order.o === 'act' && n % 70 === 0) {
          child.kill('SIGKILL');
          done.killed++;
          await new Promise((ok) => child.once('exit', ok));
          const kept = new Shelf(join(data(), 'tables')).load(id)!;
          // whatever a device was told is on the disk
          expect(kept.rev).toBeGreaterThanOrEqual(w.room().rev);
          run();
          await up();
          await desk(`open/${id}`);
        }
        const why = await going;
        await soon(() => w.devs.every((x) => x.link.state.line === 'open' && x.link.state.you && x.link.state.room!.here.length === 3 && x.link.state.room!.rev === w.room().rev), 'everybody back');
        return why;
      };
      await sitDown(w);
      expect(await together(w, w.room().leader!, { o: 'begin', region: 'vale', difficulty: 'story' })).toBeNull();
      expect(await playStory(w, 2)).toBe(2);
      w.send = plain;
      expect(done.cut).toBeGreaterThan(5);
      expect(done.killed).toBeGreaterThan(0);
      for (const d of w.devs) expect(unlike(d.link.state.room, w.room())).toBeNull();
      expect(said).toEqual([]);
    } finally {
      child!.kill('SIGKILL');
    }
  }, 180_000);
});

it('has nothing to complain about', () => expect(errors).toEqual([]));
