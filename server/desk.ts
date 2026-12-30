// The desk: what is asked of the host on its own computer only, by its own page (src/ui/lan/Desk.tsx).
// Its tables, its scenarios, saves in and out, and its end.

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { DeskState } from '../src/table/desk';
import type { Room } from '../src/table/types';
import type { Packs } from './packs';
import type { Shelf } from './shelf';

const LOCAL = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
/** The desk's page is only ever opened by these names: any other that leads here was made to. */
const DESK_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

/** What the desk needs of the host. */
export interface Counter {
  shelf: Shelf;
  packs: Packs;
  /** The largest file it takes. */
  most: number;
  state(): DeskState;
  /** The table that is open. */
  room(): Room | null;
  open(next: Room | null): void;
  /** The scenarios are not what they were. */
  packsChanged(): void;
  onQuit?(): void;
  /** What a flaw broke is told, and gives null. */
  safely<T>(f: () => T): T | null;
}

/** Answers `/desk/<what>/<id>`. */
export function deskOf({ shelf, packs, most, state, room, open, packsChanged, onQuit, safely }: Counter) {
  /** Each gives what to answer; a word alone is why not. */
  const DESK: Record<string, (id: string, body: string) => unknown> = {
    state,
    new: (_, body) => {
      const made = shelf.create(body.trim().slice(0, 40), Date.now());
      open(made);
      return { id: made.id };
    },
    open: (id) => {
      if (room()?.id === id) return { id };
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
      if (room()?.id === id) open(null);
      shelf.remove(id);
      return {};
    },
    import: (_, body) => {
      const made = shelf.import(body, Date.now());
      return typeof made === 'string' ? `lan.err.save.${made}` : { id: made.id };
    },
    scenario: (_, body) => {
      const why = packs.add(body);
      packsChanged();
      return why ? `lan.err.pack.${why}` : {};
    },
    unscenario: (key) => {
      packs.remove(key);
      packsChanged();
      return {};
    },
  };

  return (req: IncomingMessage, res: ServerResponse, what: string, id: string): void => {
    const answer = (status: number, body: unknown) => void res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body));
    if (!LOCAL.has(req.socket.remoteAddress ?? '') || !DESK_HOST.test(req.headers.host ?? '')) return answer(403, { why: 'lan.err.desk' });
    if (what === 'export' && req.method === 'GET') {
      const now = room();
      const found = now?.id === id ? now : safely(() => shelf.look(id));
      if (!found) return answer(404, { why: 'lan.err.unread' });
      return void res.writeHead(200, { 'content-type': 'application/json', 'content-disposition': `attachment; filename="ashen-vaults-${id}.json"` }).end(shelf.export(found, Date.now()));
    }
    // (a header no other page can send without being let: only the desk's own asks)
    if (!Object.hasOwn(DESK, what) || req.headers['x-desk'] !== '1' || req.method !== (what === 'state' ? 'GET' : 'POST')) return answer(404, { why: 'lan.err.notNow' });
    const parts: Buffer[] = [];
    let size = 0;
    req.on('data', (d: Buffer) => {
      size += d.length;
      if (size > most) req.destroy();
      else parts.push(d);
    });
    req.on('end', () => {
      const out = safely(() => DESK[what](id, Buffer.concat(parts).toString('utf8')));
      if (out === null) answer(400, { why: 'lan.err.broken' });
      else if (typeof out === 'string') answer(400, { why: out });
      else answer(200, out);
    });
  };
}
