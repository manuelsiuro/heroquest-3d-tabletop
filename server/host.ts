// The host: one table at a time, open to the devices of the house. It carries every order to the rules
// (src/table/room.ts), writes what came of it to the disk, and only then tells everybody.

import { randomBytes, randomInt } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import { patchOf, PROTOCOL, readMessage, shown, type Known, type Role, type ToDevice, type ToHost } from '../src/table/protocol';
import { hostStep, MOST_PLAYERS, roomStep, type Clock } from '../src/table/room';
import { headOf } from '../src/table/seats';
import { COLOURS, type HostOrder, type PlayerId, type Room, type RoomResult } from '../src/table/types';
import { isRaw } from '../src/game/saveCheck';
import { readJson, writeWhole } from './files';
import { Packs } from './packs';
import { People } from './people';
import { Shelf } from './shelf';
import { serveFile } from './web';

/** What the host allows, in milliseconds where it is a time. */
export const LIMITS = {
  message: 16_000,
  /** Messages a second, and how many at once. */
  rate: 30,
  burst: 90,
  devices: 16,
  /** A line on which nobody says hello is closed after this long; and how many of them one address may have. */
  hello: 5_000,
  strangers: 8,
  /** A device that has said nothing this long is gone. */
  silent: 15_000,
  /** A player whose last device is gone may be back at once: only after this long is the table told. */
  grace: 4_000,
  /** The next leg of a journey waits for the slowest screen, but no longer than this. */
  leg: 8_000,
  /** Wrong words (the table's, a number) an address may say in a minute. */
  wrong: 10,
  /** What a device may have waiting to be sent before it is let go (it comes back to the table as it is then). */
  waiting: 4_000_000,
  save: 20_000_000,
};

interface Device {
  ws: WebSocket;
  from: string;
  /** Known once it has said hello. */
  word: string | null;
  role: Role;
  player: PlayerId | null;
  /** The table it was last told whole: what happens there is told to those who know it. */
  table: string | null;
  seen: number;
  since: number;
  heard: number;
  /** Messages it may still send now. */
  left: number;
  filled: number;
}

interface Knock {
  id: string;
  as: PlayerId;
  device: Device;
}

export interface HostOptions {
  /** The built game. */
  game: string;
  /** Where the tables are kept. */
  data: string;
  port: number;
  /** Wound faster by tests. */
  limits?: Partial<typeof LIMITS>;
  tell?(line: string): void;
  /** Opens the table that was open last. */
  reopen?: boolean;
  /** The players ask, on the host's page, to stop the program. */
  onQuit?(): void;
}

export interface Host {
  port: number;
  code: string;
  /** Where the devices of the house find it. */
  addresses: string[];
  close(): Promise<void>;
}

const LOCAL = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
/** A name that only this house can have given: a page from elsewhere cannot pass for the host's own. */
const HOUSE = /^(localhost|\[[0-9a-f:.]+\]|\d{1,3}(\.\d{1,3}){3}|[a-z0-9-]+(\.local|\.lan|\.home)?)(:\d+)?$/i;

/** The desk's page is only ever opened by these names: any other that leads here was made to. */
const DESK_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

const sameHouse = ({ headers: { host = '', origin } }: IncomingMessage): boolean => {
  if (!HOUSE.test(host)) return false;
  if (origin === undefined) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
};

const houseAddresses = (): string[] =>
  Object.values(networkInterfaces())
    .flatMap((l) => (l ?? []).filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')).map((a) => a.address))
    // (a home's own networks before those of virtual machines and tunnels)
    .sort((a, b) => Number(b.startsWith('192.168.')) - Number(a.startsWith('192.168.')));

export async function startHost({ game, data, port, limits, tell = () => {}, reopen, onQuit }: HostOptions): Promise<Host> {
  const most = { ...LIMITS, ...limits };
  const people = new People(data);
  const shelf = new Shelf(join(data, 'tables'));
  const packs = new Packs(join(data, 'scenarios'));
  const devices = new Set<Device>();
  const knocks = new Map<string, Knock>();
  const wrongs = new Map<string, { n: number; since: number }>();
  /** Players whose last device has just gone. */
  const leaving = new Map<PlayerId, NodeJS.Timeout>();
  let room: Room | null = null;
  /** Since when the next leg of a journey waits, and for which turn. */
  let leg: { rev: number; since: number } | null = null;
  let shownRev: number | null = null;
  /** Who talks with a villager just now, for the shared screens. */
  let speaker: Device | null = null;

  const clock = (): Clock => ({ now: Date.now(), seed: () => randomInt(1, 2 ** 31 - 1), pack: packs.get });

  // -------------------------------------------------------------- telling

  function send(d: Device, m: ToDevice, raw = JSON.stringify(m)) {
    if (d.ws.readyState !== d.ws.OPEN) return;
    if (d.ws.bufferedAmount > most.waiting) return void d.ws.terminate();
    d.ws.send(raw);
  }
  function all(m: ToDevice, to: (d: Device) => boolean = () => true) {
    const raw = JSON.stringify(m);
    for (const d of devices) if (d.word && to(d)) send(d, m, raw);
  }
  function bye(d: Device, why: (ToDevice & { m: 'bye' })['why']) {
    send(d, { m: 'bye', why });
    d.ws.close();
  }

  const known = (): Known[] => (room?.players ?? []).map((p) => ({ ...p, here: room!.here.includes(p.id), pin: people.hasPin(p.id) }));
  const welcome = (d: Device) => {
    d.table = room?.id ?? null;
    send(d, { m: 'welcome', device: d.word!, you: d.player, known: known(), room: room && shown(room) });
  };

  // -------------------------------------------------------------- the table

  /** Keeps what came of an order and tells it. False: it could not be written, and nothing happened. */
  function take({ turns }: RoomResult): boolean {
    if (!turns.length || !room) return true;
    const was = room;
    const now = turns.at(-1)!.room;
    try {
      shelf.save(was, now, Date.now());
    } catch (e) {
      tell(`cannot save: ${String(e)}`);
      return false;
    }
    // (it is on the disk: whatever fails from here on, this is the table)
    room = now;
    let before = was;
    for (const { room: after, news } of turns) {
      all({ m: 'turn', patch: patchOf(before, after), news }, (d) => d.table === now.id);
      if (news.n === 'over' && after.over) safely(() => people.played(after.here, after.over!.won, Date.now()));
      before = after;
    }
    // (nobody is left to say whether it is them: as if they had come to an empty table)
    if (was.here.length && !now.here.length) for (const k of knocks.values()) setImmediate(() => void safely(() => answered(k, !people.hasPin(k.as), 'lan.err.pin')));
    else if (headOf(was) !== headOf(now)) for (const k of knocks.values()) asked(k);
    if (was.players !== now.players || was.here !== now.here) all({ m: 'known', known: known() }, (d) => !d.player);
    leg = now.quest?.travel && now.quest.travel !== was.quest?.travel ? { rev: now.rev, since: Date.now() } : now.quest?.travel ? leg : null;
    paced();
    return true;
  }

  const tellTable = (order: HostOrder): string | null => {
    if (!room) return 'lan.err.noTable';
    const out = hostStep(room, order, clock());
    return out.error ?? (take(out) ? null : 'lan.err.disk');
  };

  function order(d: Device, { id, order: o }: ToHost & { m: 'order' }) {
    if (!room || !d.player) return send(d, { m: 'refused', id, why: 'lan.err.stranger' });
    try {
      const out = roomStep(room, d.player, o, clock(), id);
      if (out.error) return send(d, { m: 'refused', id, why: out.error });
      if (!take(out)) return send(d, { m: 'refused', id, why: 'lan.err.disk' });
      send(d, { m: 'ok', id });
    } catch (e) {
      // (a flaw in the rules costs one order, never the evening)
      tell(`order ${JSON.stringify(o)} broke: ${e instanceof Error ? e.stack : String(e)}`);
      send(d, { m: 'refused', id, why: 'lan.err.broken' });
    }
  }

  /** What the shared screens have shown, for the phones beside them; and the next leg, once everybody has seen the last. */
  function paced() {
    const screens = [...devices].filter((d) => d.role === 'display' && d.word);
    const rev = screens.length ? Math.min(...screens.map((d) => d.seen)) : null;
    if (rev !== shownRev) {
      shownRev = rev;
      all({ m: 'seen', rev }, (d) => d.role === 'pad');
    }
    if (!leg) return;
    const watching = screens.length ? screens : [...devices].filter((d) => d.role === 'classic' && d.player);
    const { rev: to, since } = leg;
    if (!watching.every((d) => d.seen >= to) && Date.now() - since < most.leg) return;
    leg = null;
    // (after what is being told now)
    setImmediate(() => void safely(() => tellTable({ h: 'onward' })));
  }

  // -------------------------------------------------------------- who comes and goes

  const isHere = (id: PlayerId) => [...devices].some((d) => d.player === id);

  function sits(d: Device, id: PlayerId): void {
    d.player = id;
    clearTimeout(leaving.get(id));
    leaving.delete(id);
    const p = people.owner(d.word!);
    if (p) tellTable(room!.players.some((x) => x.id === id) ? { h: 'came', id } : { h: 'join', player: { id, name: p.name, colour: p.colour } });
    welcome(d);
    // (whoever asked for a player of the table while the leader was away)
    for (const k of knocks.values()) if (headOf(room!) === id) send(d, { m: 'knock', knock: k.id, as: k.as });
  }

  function rises(id: PlayerId) {
    if (isHere(id) || leaving.has(id)) return;
    leaving.set(
      id,
      setTimeout(() => {
        leaving.delete(id);
        if (!isHere(id)) safely(() => tellTable({ h: 'left', id }));
      }, most.grace),
    );
  }

  /** Whether an address has said too many wrong words of late. */
  const barred = (from: string): boolean => {
    const w = wrongs.get(from);
    return Boolean(w && w.n >= most.wrong && Date.now() - w.since < 60_000);
  };
  function wrong(from: string) {
    const w = wrongs.get(from);
    wrongs.set(from, w && Date.now() - w.since < 60_000 ? { ...w, n: w.n + 1 } : { n: 1, since: Date.now() });
  }

  function hello(d: Device, { v, code, device, role }: ToHost & { m: 'hello' }) {
    if (v !== PROTOCOL) return bye(d, 'version');
    const p = device ? people.owner(device) : null;
    if (!p && (barred(d.from) || code.toUpperCase() !== people.code)) {
      wrong(d.from);
      return bye(d, 'code');
    }
    if ([...devices].filter((o) => o.word).length >= most.devices) return bye(d, 'full');
    d.word = device && device.length >= 20 ? device : people.newDevice();
    d.role = role;
    d.seen = room?.rev ?? 0;
    if (p && role !== 'display' && room?.players.some((x) => x.id === p.id)) sits(d, p.id);
    else welcome(d);
    send(d, { m: 'packs', packs: packs.notes() });
    if (role === 'pad') send(d, { m: 'seen', rev: shownRev });
    paced();
  }

  const refuse = (d: Device, why: string) => send(d, { m: 'refused', why });

  function enter(d: Device, { name, colour, as, pin }: ToHost & { m: 'enter' }) {
    if (!room) return refuse(d, 'lan.err.noTable');
    if (d.role === 'display' || d.player) return refuse(d, 'lan.err.notNow');
    if (as) {
      const p = room.players.find((x) => x.id === as);
      if (!p) return refuse(d, 'lan.err.nobody');
      if (people.owner(d.word!)?.id === as) return sits(d, as);
      if (people.hasPin(as) && pin !== undefined) {
        if (barred(d.from)) return refuse(d, 'lan.err.wait');
        if (!people.isPin(as, pin)) {
          wrong(d.from);
          return refuse(d, 'lan.err.pin');
        }
      } else if (people.hasPin(as) || room.here.length) {
        // somebody at the table says whether it is them
        const k: Knock = { id: randomBytes(6).toString('hex'), as, device: d };
        for (const old of knocks.values()) if (old.device === d) unknock(old);
        if (!room.here.length) return refuse(d, 'lan.err.pin');
        knocks.set(k.id, k);
        asked(k);
        return send(d, { m: 'wait' });
      }
      people.give(p, d.word!, Date.now());
      return sits(d, as);
    }
    const said = (name ?? '').replace(/\s+/g, ' ').trim();
    if (!said) return refuse(d, 'lan.err.noName');
    if (room.players.length >= MOST_PLAYERS) return refuse(d, 'lan.err.full');
    if (room.players.some((p) => p.name.toLowerCase() === said.toLowerCase())) return refuse(d, 'lan.err.name');
    const free = COLOURS.filter((c) => !room!.players.some((p) => p.colour === c));
    const theirs = colour && free.includes(colour) ? colour : free[0];
    // somebody this computer knows from another table
    const old = people.owner(d.word!);
    const p = old && old.name.toLowerCase() === said.toLowerCase() ? old : people.add(said, theirs, d.word!, pin || undefined, Date.now());
    if (p === old && pin) people.setPin(p.id, pin);
    const no = tellTable({ h: 'join', player: { id: p.id, name: said, colour: theirs } });
    if (no) return refuse(d, no);
    sits(d, p.id);
  }

  /** Whoever leads just now is asked about it. */
  const asked = (k: Knock) => all({ m: 'knock', knock: k.id, as: k.as }, (o) => o.player !== null && o.player === headOf(room!));
  function unknock(k: Knock) {
    knocks.delete(k.id);
    all({ m: 'knock', knock: k.id, as: null }, (o) => Boolean(o.player));
  }

  function admit(d: Device, { knock, yes }: ToHost & { m: 'admit' }) {
    const k = knocks.get(knock);
    if (!k || !room || d.player !== headOf(room)) return refuse(d, 'lan.err.leader');
    answered(k, yes);
  }

  function answered(k: Knock, yes: boolean, no = 'lan.err.no') {
    if (!room || !knocks.has(k.id)) return;
    unknock(k);
    if (!devices.has(k.device) || k.device.player) return;
    const p = room.players.find((x) => x.id === k.as);
    if (!yes || !p) return refuse(k.device, no);
    people.give(p, k.device.word!, Date.now());
    sits(k.device, k.as);
  }

  function hear(d: Device, m: ToHost) {
    if (m.m === 'hello') return d.word ? undefined : hello(d, m);
    if (!d.word) return bye(d, 'code');
    switch (m.m) {
      case 'enter':
        return enter(d, m);
      case 'admit':
        return admit(d, m);
      case 'order':
        return order(d, m);
      case 'seen':
        d.seen = Math.max(d.seen, Math.min(m.rev, room?.rev ?? 0));
        return paced();
      case 'talk':
        if (!d.player || (!m.talk && speaker !== d)) return;
        speaker = m.talk && d;
        return all({ m: 'talk', talk: m.talk }, (o) => o.role === 'display');
      case 'ping':
        return send(d, { m: 'pong', at: m.at });
      case 'pin':
        // (hashing one takes the host a moment: not thirty times a second)
        d.left -= 15;
        if (d.player) people.setPin(d.player, m.pin || undefined);
        return;
      case 'leave': {
        const { player } = d;
        people.take(d.word);
        d.player = null;
        if (player && !isHere(player)) tellTable({ h: 'left', id: player });
        return welcome(d);
      }
    }
  }

  // -------------------------------------------------------------- the desk: what is asked on this computer only

  /** Which table is open, for the next start. */
  const last = join(data, 'open.json');
  function open(next: Room | null) {
    safely(() => writeWhole(last, JSON.stringify({ table: next?.id ?? null })));
    for (const t of leaving.values()) clearTimeout(t);
    leaving.clear();
    knocks.clear();
    leg = null;
    room = next;
    for (const d of devices) {
      d.player = null;
      d.table = null;
      d.seen = 0;
    }
    for (const d of [...devices]) {
      if (!d.word) continue;
      const p = people.owner(d.word);
      if (p && d.role !== 'display' && room?.players.some((x) => x.id === p.id)) sits(d, p.id);
      else welcome(d);
    }
    paced();
  }

  /** Each gives what to answer; a word alone is why not. */
  const DESK: Record<string, (id: string, body: string) => unknown> = {
    state: () => ({ code: people.code, addresses: houseAddresses(), port: at(), pid: process.pid, quits: Boolean(onQuit), open: room?.id ?? null, tables: shelf.list(), scenarios: packs.mine(), devices: [...devices].filter((d) => d.word).map((d) => ({ role: d.role, player: d.player })) }),
    new: (_, body) => {
      const made = shelf.create(body.trim().slice(0, 40), Date.now());
      open(made);
      return { id: made.id };
    },
    open: (id) => {
      if (room?.id === id) return { id };
      const found = shelf.load(id);
      if (!found) return 'lan.err.unread';
      open(found);
      return { id };
    },
    close: () => {
      open(null);
      return {};
    },
    quit: () => {
      if (!onQuit) return 'lan.err.notNow';
      // (once this has been answered)
      setTimeout(onQuit, 100);
      return {};
    },
    remove: (id) => {
      if (room?.id === id) open(null);
      shelf.remove(id);
      return {};
    },
    import: (_, body) => {
      const made = shelf.import('', body, Date.now());
      return typeof made === 'string' ? `lan.err.save.${made}` : { id: made.id };
    },
    scenario: (_, body) => {
      const why = packs.add(body);
      all({ m: 'packs', packs: packs.notes() });
      return why ? `lan.err.pack.${why}` : {};
    },
    unscenario: (key) => {
      packs.remove(key);
      all({ m: 'packs', packs: packs.notes() });
      return {};
    },
  };

  function desk(req: IncomingMessage, res: ServerResponse, what: string, id: string) {
    const answer = (status: number, body: unknown) => res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body));
    if (!LOCAL.has(req.socket.remoteAddress ?? '') || !DESK_HOST.test(req.headers.host ?? '')) return answer(403, { why: 'lan.err.desk' });
    if (what === 'export' && req.method === 'GET') {
      const found = room?.id === id ? room : safely(() => shelf.look(id));
      if (!found) return answer(404, { why: 'lan.err.unread' });
      return void res.writeHead(200, { 'content-type': 'application/json', 'content-disposition': `attachment; filename="ashen-vaults-${id}.json"` }).end(shelf.export(found, Date.now()));
    }
    // (a header no other page can send without being let: only the desk's own asks)
    if (!Object.hasOwn(DESK, what) || req.headers['x-desk'] !== '1' || req.method !== (what === 'state' ? 'GET' : 'POST')) return answer(404, { why: 'lan.err.notNow' });
    const parts: Buffer[] = [];
    let size = 0;
    req.on('data', (d: Buffer) => {
      size += d.length;
      if (size > most.save) req.destroy();
      else parts.push(d);
    });
    req.on('end', () => {
      const out = safely(() => DESK[what](id, Buffer.concat(parts).toString('utf8')));
      if (out === null) answer(400, { why: 'lan.err.broken' });
      else if (typeof out === 'string') answer(400, { why: out });
      else answer(200, out);
    });
  }

  function safely<T>(f: () => T): T | null {
    try {
      return f();
    } catch (e) {
      tell(e instanceof Error ? (e.stack ?? e.message) : String(e));
      return null;
    }
  }

  // -------------------------------------------------------------- the network

  const http = createServer((req, res) => {
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('referrer-policy', 'no-referrer');
    res.setHeader('content-security-policy', "frame-ancestors 'self'");
    if (!sameHouse(req)) return void res.writeHead(403).end();
    const asked = /^\/desk\/([a-z]+)(?:\/([a-z0-9]+))?$/.exec(req.url ?? '');
    if (asked) return desk(req, res, asked[1], asked[2] ?? '');
    serveFile(game, req, res);
  });
  const at = () => (http.address() as AddressInfo).port;

  const wss = new WebSocketServer({
    server: http,
    path: '/table',
    maxPayload: most.message,
    perMessageDeflate: { threshold: 1024 },
    verifyClient: ({ req }: { req: IncomingMessage }) => sameHouse(req) && [...devices].filter((d) => !d.word && d.from === (req.socket.remoteAddress ?? '')).length < most.strangers,
  });
  // (it says again what `http` says: a port that is taken is told below)
  wss.on('error', () => {});
  wss.on('connection', (ws, req) => {
    const now = Date.now();
    const d: Device = { ws, from: req.socket.remoteAddress ?? '', word: null, role: 'pad', player: null, table: null, seen: 0, since: now, heard: now, left: most.burst, filled: now };
    devices.add(d);
    ws.on('pong', () => (d.heard = Date.now()));
    ws.on('error', () => ws.terminate());
    ws.on('message', (raw, binary) => {
      const t = Date.now();
      d.heard = t;
      d.left = Math.min(most.burst, d.left + ((t - d.filled) / 1000) * most.rate) - 1;
      d.filled = t;
      if (d.left < 0) return bye(d, 'flood');
      const m = binary ? null : readMessage((raw as Buffer).toString('utf8'));
      if (!m) return refuse(d, 'lan.err.unread');
      safely(() => hear(d, m));
    });
    ws.on('close', () => {
      devices.delete(d);
      for (const k of knocks.values()) if (k.device === d) unknock(k);
      if (speaker === d) hear(d, { m: 'talk', talk: null });
      if (d.player && room) rises(d.player);
      paced();
    });
  });

  let beats = 0;
  const beat = setInterval(() => {
    const now = Date.now();
    beats++;
    for (const d of devices) {
      if (now - d.heard > most.silent || (!d.word && now - d.since > most.hello)) d.ws.terminate();
      else if (beats % 5 === 0 && d.ws.readyState === d.ws.OPEN) d.ws.ping();
    }
    if (room?.vote) safely(() => tellTable({ h: 'tick' }));
    if (leg) paced();
  }, 1000);

  if (reopen) {
    const was = readJson(last);
    if (isRaw(was) && typeof was.table === 'string') room = safely(() => shelf.load(was.table as string));
  }

  await new Promise<void>((done, fail) => {
    http.once('error', (e) => {
      clearInterval(beat);
      fail(e);
    });
    http.listen(port, () => {
      http.removeAllListeners('error').on('error', (e) => tell(String(e)));
      done();
    });
  });

  return {
    port: at(),
    code: people.code,
    addresses: houseAddresses(),
    close: async () => {
      clearInterval(beat);
      for (const t of leaving.values()) clearTimeout(t);
      room = null;
      for (const d of devices) bye(d, 'closed');
      const done = new Promise<void>((ok) => http.close(() => ok()));
      setTimeout(() => {
        for (const c of wss.clients) c.terminate();
        http.closeAllConnections();
      }, 300);
      wss.close();
      await done;
    },
  };
}
