// Shared by the rules suites: set up a board, place heroes, run actions and read the events.
import { expect } from 'vitest';
import { eventCardIndex } from '../src/content/events';
import { forceSidequests } from '../src/content/delve/sidequests';
import { delveId } from '../src/content/delve/spec';
import { questById, QUESTS } from '../src/content/quests';
import { ASHGATE } from './fixtures/quests';
import * as dev from '../src/engine/devOps';
import type { Ctx } from '../src/engine/ctx';
import { boardOfState, heroById } from '../src/engine/queries';
import { step } from '../src/engine/reducer';
import { createGame, freshParty } from '../src/engine/state';
import { Action, GameEvent, GameState, HeroClass, QuestDef, SidequestKind } from '../src/engine/types';
import type { Campaign } from '../src/engine/campaign';
import { newCampaign } from '../src/engine/campaign';
import { newWorld, type World } from '../src/engine/vale';
import { en } from '../src/i18n/en';
import coast from '../src/i18n/regions/coast.en';
import deep from '../src/i18n/regions/deep.en';
import dunes from '../src/i18n/regions/dunes.en';
import rime from '../src/i18n/regions/rime.en';

export const hero = heroById;
export const W = (s: GameState) => boardOfState(s).w;
export const tile = (s: GameState, x: number, y: number) => y * W(s) + x;

/** Runs an action that must be allowed. */
export const ok = (s: GameState, a: Action) => {
  const r = step(s, a);
  expect(r.error).toBeUndefined();
  return r;
};
export const of = <T extends GameEvent['t']>(ev: GameEvent[], t: T) => ev.filter((e): e is Extract<GameEvent, { t: T }> => e.t === t);
export const kinds = (ev: GameEvent[]) => ev.map((e) => e.t);

export interface SandboxOptions {
  /** Open the portcullises too (by default they stay down). */
  openPortcullis?: boolean;
  /** Leave the dead monsters' elite trait and lurking (by default both go, for revive). */
  keepTraits?: boolean;
  /** Fill the event pile with quiet cards. */
  quietEvents?: boolean;
}

/** Everything explored, ordinary doors open, every monster gone (revive the ones a test needs). */
export function sandbox(q: QuestDef = ASHGATE, seed = 1, o: SandboxOptions = {}): GameState {
  const s = createGame(q, freshParty(), seed);
  s.explored.fill(1);
  for (const d of s.doors) if (!d.secret && (o.openPortcullis || !d.portcullis)) d.open = true;
  for (const m of s.monsters) {
    m.alive = false;
    if (o.keepTraits) continue;
    delete m.elite;
    delete m.lurking;
  }
  if (o.quietEvents) s.events = new Array(20).fill(eventCardIndex('quiet'));
  return s;
}

/** A sandbox where the event pile holds nothing. */
export const calm = (q: QuestDef = ASHGATE, seed = 1) => sandbox(q, seed, { quietEvents: true });

/** Brings a monster back, aware of the party (at x, y if given). */
export const revive = (s: GameState, id: string, x?: number, y?: number) => {
  const m = s.monsters.find((mm) => mm.id === id)!;
  m.alive = true;
  m.aware = true;
  if (x !== undefined) [m.x, m.y] = [x, y!];
  return m;
};

/** Puts a hero on (x, y) and makes them active (with `steps` left to walk if given). */
export const place = (s: GameState, id: HeroClass, x: number, y: number, steps?: number) => {
  const h = hero(s, id);
  [h.x, h.y] = [x, y];
  s.active = id;
  if (steps !== undefined) {
    h.turn.rolled = steps;
    h.turn.moveLeft = steps;
  }
  return h;
};

/** Ends every hero's turn: the foes act and the next round starts. */
export function endRound(s: GameState) {
  const ev: GameEvent[] = [];
  const round = s.round;
  while (s.round === round && s.phase === 'heroes') {
    const r = ok(s, { a: 'end' });
    s = r.state;
    ev.push(...r.events);
  }
  return { state: s, events: ev };
}

/** Runs `fn` on a working copy like an action (the developer tool's runner). */
export function run(s: GameState, fn: (ctx: Ctx) => unknown) {
  const r = dev.devStep(s, (ctx) => {
    fn(ctx);
  });
  expect(r.error).toBeUndefined();
  return r;
}

/** A context on `s` itself, for engine functions called outside an action. */
export const ctxOf = (s: GameState): Ctx => ({ s, b: boardOfState(s), q: questById(s.questId), ev: [] });

/**
 * Long delve floors made with exactly the given side quests, from `firstSeed` up: a floor is made
 * once and cached, so each test file takes seeds of its own.
 */
export function sidequestFloors(firstSeed: number) {
  let nextSeed = firstSeed;
  return function floorWith(kinds: SidequestKind[], floor = 0, floors = 3): string {
    for (let tries = 0; tries < 30; tries++) {
      const id = delveId({ size: 'long', floors, floor, seed: nextSeed++ });
      forceSidequests(id, kinds);
      const q = questById(id);
      if (kinds.every((k) => q.sidequests?.some((sq) => sq.kind === k))) return id;
    }
    throw new Error(`no floor with ${kinds.join(', ')}`);
  };
}

/** The first `n` chapters, won. */
export const won = (n: number) => QUESTS.slice(0, n).map((q) => q.id);
/** A company on the vale's map, on its tenth day, with `chapters` won and `gold` each. */
export const company = (w: Partial<World> = {}, chapters = 0, gold = 60): Campaign => {
  const c = newCampaign();
  return { ...c, started: 7, completed: won(chapters), party: c.party.map((h) => ({ ...h, gold })), world: { ...newWorld(), day: 10, food: 4, ...w } };
};
/** What the four carry between them. */
export const purse = (c: Campaign) => c.party.reduce((n, h) => n + h.gold, 0);

/**
 * Gives the tests a fresh, empty localStorage (in memory) and returns what it holds. `fits` says
 * whether the browser still takes a value; when it does not, writing throws as a full storage does.
 */
export function memoryStorage(fits: (value: string, key: string, held: Map<string, string>) => boolean = () => true): Map<string, string> {
  const mem = new Map<string, string>();
  (globalThis as unknown as { localStorage: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (!fits(v, k, mem)) throw new Error('QuotaExceededError');
      mem.set(k, v);
    },
    removeItem: (k: string) => void mem.delete(k),
    key: (i: number) => [...mem.keys()][i] ?? null,
    get length() {
      return mem.size;
    },
  };
  return mem;
}

/** The keys of the game's texts, but for those that are another land's than Harrow Vale (tests/regions.test.ts). */
export const KEYS = Object.keys(en).filter((k) => ![coast, deep, dunes, rime].some((land) => k in land));
