// A device's line to the host. It comes back by itself when it is cut; an order on its way when that
// happens is sent again under the same number, which the host carries out once.

import { PROTOCOL, type Known, type Role, type Shown, type Talk, type ToDevice, type ToHost } from './protocol';
import type { News, Order, PackNote, PlayerId } from './types';

export interface LinkState {
  /** `closed`: it will not come back by itself (`why`). */
  line: 'joining' | 'open' | 'lost' | 'closed';
  why?: (ToDevice & { m: 'bye' })['why'];
  you: PlayerId | null;
  known: Known[];
  room: Shown | null;
  /** The scenarios the host has. */
  packs: PackNote[];
  /** What the shared screens have shown; null: there is none. */
  seen: number | null;
  /** On a shared screen: the talk that one of the players has open. */
  talk: Talk | null;
  /** Of the leader: who asks for a player back. */
  knocks: Array<{ knock: string; as: PlayerId }>;
  /** The leader has been asked about this device. */
  waiting: boolean;
  /** There and back, in milliseconds. */
  delay: number | null;
}

export interface LinkOptions {
  url: string;
  code: string;
  role: Role;
  /** What the host called this device before. */
  device?: string;
  /** Keeps the device's word for the next time. */
  keep(device: string): void;
  onState(s: LinkState): void;
  /** The line is open (again): the table as it is, whatever was missed. */
  onTable?(room: Shown | null): void;
  /** One thing that happened, with the table before and after it. */
  onTurn?(news: News, was: Shown, now: Shown): void;
  /** Something asked for outside an order was refused (an i18n key). */
  onRefused?(why: string): void;
}

/** In milliseconds: how often the line is tried, how long without a word before it is held for cut, how long an attempt may take, and the waits between two attempts. */
const LINE = { ping: 4_000, silent: 10_000, attempt: 4_000, waits: [150, 400, 1_000, 2_000, 3_000] };

interface Pending {
  order: Order;
  done(why: string | null): void;
}

export class Link {
  state: LinkState = { line: 'joining', you: null, known: [], room: null, packs: [], seen: null, talk: null, knocks: [], waiting: false, delay: null };
  private ws: WebSocket | null = null;
  private device: string | undefined;
  private heard = 0;
  private tries = 0;
  /** The next attempt, or the end of this one. */
  private retry: ReturnType<typeof setTimeout> | undefined;
  private pulse: ReturnType<typeof setInterval>;
  private pending = new Map<string, Pending>();
  private count = 0;
  /** The last table this device was at. */
  private table: string | null = null;
  /** (a device that starts anew does not use its old numbers again) */
  private born = Date.now().toString(36);

  constructor(private o: LinkOptions) {
    this.device = o.device;
    this.pulse = setInterval(() => this.beat(), LINE.ping);
    this.connect();
  }

  private set(change: Partial<LinkState>) {
    this.state = { ...this.state, ...change };
    this.o.onState(this.state);
  }

  private connect() {
    clearTimeout(this.retry);
    const ws = new WebSocket(this.o.url);
    this.ws = ws;
    this.heard = Date.now();
    ws.onopen = () => this.say({ m: 'hello', v: PROTOCOL, code: this.o.code, role: this.o.role, ...(this.device ? { device: this.device } : {}) });
    ws.onmessage = (e) => {
      if (this.ws === ws) this.hear(JSON.parse(String(e.data)) as ToDevice);
    };
    // (no answer at all: another network, or a computer asleep)
    this.retry = setTimeout(() => this.ws === ws && this.cut(), LINE.attempt);
    // (a refused line does not always say that it is closed)
    ws.onclose = ws.onerror = () => {
      if (this.ws === ws) this.lost();
    };
  }

  private lost() {
    this.ws = null;
    clearTimeout(this.retry);
    if (this.state.line === 'closed') return;
    if (this.state.line !== 'lost') this.set({ line: 'lost', waiting: false, knocks: [] });
    this.retry = setTimeout(() => this.connect(), LINE.waits[Math.min(this.tries++, LINE.waits.length - 1)]);
  }

  /** A line that says nothing is given up: a phone that slept may hold one that died long ago. */
  private beat() {
    if (!this.ws) return;
    if (Date.now() - this.heard > LINE.silent) return this.cut();
    if (this.state.line === 'open') this.say({ m: 'ping', at: Date.now() });
  }

  /** The device wakes up, or finds a network again: no waiting for the next attempt. */
  wake() {
    if (this.state.line === 'closed') return;
    this.tries = 0;
    if (!this.ws) return this.connect();
    if (Date.now() - this.heard > LINE.ping * 1.5) this.cut();
    else this.beat();
  }

  /** Drops the line and tries another. */
  cut() {
    const { ws } = this;
    this.ws = null;
    ws?.close();
    this.lost();
  }

  close() {
    clearInterval(this.pulse);
    clearTimeout(this.retry);
    const { ws } = this;
    this.ws = null;
    ws?.close();
    this.settleAll('lan.err.gone');
    if (this.state.line !== 'closed') this.set({ line: 'closed' });
  }

  private settleAll(why: string) {
    for (const p of this.pending.values()) p.done(why);
    this.pending.clear();
  }

  say(m: ToHost) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m));
  }

  /** Asks the table for something; gives back why not (an i18n key), or null once it is done and kept. */
  send(order: Order): Promise<string | null> {
    if (this.state.line === 'closed') return Promise.resolve('lan.err.gone');
    const id = `${this.born}.${++this.count}`;
    return new Promise((done) => {
      this.pending.set(id, { order, done });
      if (this.state.line === 'open') this.say({ m: 'order', id, order });
    });
  }

  private settle(id: string, why: string | null) {
    this.pending.get(id)?.done(why);
    this.pending.delete(id);
  }

  private hear(m: ToDevice) {
    this.heard = Date.now();
    switch (m.m) {
      case 'welcome': {
        const other = this.table !== null && m.room !== null && this.table !== m.room.id;
        if (m.room) this.table = m.room.id;
        this.tries = 0;
        clearTimeout(this.retry);
        this.device = m.device;
        this.o.keep(m.device);
        this.set({ line: 'open', you: m.you, known: m.known, room: m.room, waiting: false, talk: null, ...(other ? { knocks: [] } : {}) });
        // (what was asked of a table that is no longer there is not for this one)
        if (other || (m.room && !m.you)) this.settleAll('lan.err.gone');
        this.o.onTable?.(m.room);
        // (a host that starts again has no table open at first: what was asked waits for it)
        if (!m.room) return;
        for (const [id, { order }] of this.pending) this.say({ m: 'order', id, order });
        return;
      }
      case 'known':
        return this.set({ known: m.known });
      case 'packs':
        return this.set({ packs: m.packs });
      case 'turn': {
        const was = this.state.room;
        if (!was) return;
        // (something was missed: the whole table again)
        if (m.patch.rev !== was.rev + 1) return this.cut();
        const now = { ...was, ...m.patch };
        this.set({ room: now });
        return this.o.onTurn?.(m.news, was, now);
      }
      case 'ok':
        return this.settle(m.id, null);
      case 'refused':
        if (m.id !== undefined) return this.settle(m.id, m.why);
        this.set({ waiting: false });
        return this.o.onRefused?.(m.why);
      case 'seen':
        return this.set({ seen: m.rev });
      case 'talk':
        return this.set({ talk: m.talk });
      case 'knock': {
        const { knock, as } = m;
        const knocks = this.state.knocks.filter((k) => k.knock !== knock);
        return this.set({ knocks: as === null ? knocks : [...knocks, { knock, as }] });
      }
      case 'wait':
        return this.set({ waiting: true });
      case 'pong':
        return this.set({ delay: Date.now() - m.at });
      case 'bye':
        // (a host that stops may start again)
        if (m.why === 'closed' || m.why === 'flood') return;
        this.set({ line: 'closed', why: m.why });
        return this.settleAll('lan.err.gone');
    }
  }
}
