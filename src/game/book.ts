// The company's book: every creature met, every find, the best of each quest, the deeds and the days
// of the daily vault. One book for all the save slots; a new campaign does not empty it.

import { DEED_IDS, DEEDS, type DeedFacts, type DeedId } from '../content/deeds';
import { isWorld } from '../content/world/ids';
import { parseDelveId } from '../content/delve/spec';
import { FINDS, type FindId } from '../content/finds/finds';
import { findsHeld } from '../content/finds/sum';
import { MONSTERS } from '../content/monsters';
import { REGION_LIST } from '../content/world/regions';
import type { Campaign } from '../engine/campaign';
import { dailyScore } from '../engine/daily';
import type { Tally } from '../engine/tally';
import type { GameState, MonsterType } from '../engine/types';
import { isRaw } from './saveCheck';
import { KEYS, readJSON, writeJSON } from './storage';

export interface QuestRecord {
  wins: number;
  /** The fewest rounds, and the fewest falls, of a win. */
  rounds?: number;
  falls?: number;
}

export interface DayRecord {
  /** The best score, how many tries, and whether one was won. */
  best: number;
  tries: number;
  won: boolean;
}

export interface Book {
  /** Creatures met, and how many of each the company felled. */
  foes: Partial<Record<MonsterType, number>>;
  finds: FindId[];
  /** When each deed was earned. */
  deeds: Partial<Record<DeedId, number>>;
  quests: Record<string, QuestRecord>;
  /** Delves finished, by their number of floors. */
  delves: Record<string, number>;
  days: Record<string, DayRecord>;
  bosses: number;
  /** The last games written here (`Tally.game`), and whether each was won: one played on in two tabs ends in both, and counts once. */
  games?: Record<string, boolean>;
}

/** How many games are remembered. */
const GAMES = 30;

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isRecord = (v: unknown): v is QuestRecord => isRaw(v) && isCount(v.wins) && [v.rounds, v.falls].every((n) => n === undefined || isCount(n));
const isDay = (v: unknown): v is DayRecord => isRaw(v) && isCount(v.best) && isCount(v.tries) && typeof v.won === 'boolean';

/** A book as it was stored; what is missing, damaged or unknown to the game is left out. */
export function mendBook(raw: unknown): Book {
  const b = isRaw(raw) ? raw : {};
  const map = <T>(v: unknown, ok: (x: unknown) => x is T, key: (k: string) => boolean = () => true): Record<string, T> =>
    Object.fromEntries(Object.entries(isRaw(v) ? v : {}).filter((e): e is [string, T] => key(e[0]) && ok(e[1])));
  return {
    foes: map(b.foes, isCount, (k) => Object.hasOwn(MONSTERS, k)) as Book['foes'],
    finds: Array.isArray(b.finds) ? [...new Set(b.finds.filter((id): id is FindId => typeof id === 'string' && Object.hasOwn(FINDS, id)))] : [],
    deeds: map(b.deeds, isCount, (k) => Object.hasOwn(DEEDS, k)) as Book['deeds'],
    quests: map(b.quests, isRecord),
    delves: map(b.delves, isCount),
    days: map(b.days, isDay),
    bosses: isCount(b.bosses) ? b.bosses : 0,
    ...(isRaw(b.games) ? { games: map(b.games, (v) => typeof v === 'boolean') } : {}),
  };
}
export const EMPTY_BOOK: Book = mendBook({});
/** At a table of several, the company's book is the host's: it is read instead of this device's own. */
let lent: Book | null = null;
export const lendBook = (b: Book | null) => void (lent = b);
export const loadBook = (): Book => lent ?? mendBook(readJSON<unknown>(KEYS.book, {}));
export const saveBook = (b: Book) => writeJSON(KEYS.book, b);

/** Writes a deed earned outside a quest. */
export function earnDeed(id: DeedId, now: number) {
  if (lent) return;
  const b = loadBook();
  if (b.deeds[id] === undefined) saveBook({ ...b, deeds: { ...b.deeds, [id]: now } });
}

export const slainIn = (b: Book): number => Object.values(b.foes).reduce((n, k) => n + k, 0);
export const kindsIn = (b: Book): number => Object.values(b.foes).filter((n) => n > 0).length;

export interface Written {
  book: Book;
  /** Deeds earned just now. */
  deeds: DeedId[];
  /** Creatures and finds the book did not know. */
  newFoes: MonsterType[];
  newFinds: FindId[];
  /** Records beaten (never on a first win). */
  records: Array<'rounds' | 'falls' | 'day'>;
  score?: number;
}

/** Writes a finished quest into a copy of the book. `day`: it was that day's vault; `gold`: what the company brought back. */
export function writeQuest(book: Book, end: GameState, tl: Tally, campaign: Campaign, opts: { day?: string; gold: number; now: number }): Written {
  const b = structuredClone(book);
  const won = end.phase === 'won';
  /** How this game ended in another tab, if it did. */
  const before = tl.game === undefined ? undefined : b.games?.[tl.game];
  const again = before !== undefined;
  /** Its win is still to be counted. */
  const wins = won && !before ? 1 : 0;
  if (tl.game !== undefined) b.games = Object.fromEntries([...Object.entries(b.games ?? {}).filter(([id]) => id !== tl.game), [tl.game, won || Boolean(before)] as const].slice(-GAMES));
  const records: Written['records'] = [];
  const newFoes: MonsterType[] = [];
  for (const m of end.monsters) {
    if ((!m.aware && m.alive) || b.foes[m.type] !== undefined) continue;
    b.foes[m.type] = 0;
    newFoes.push(m.type);
  }
  if (!again) for (const [type, n] of Object.entries(tl.felled) as Array<[MonsterType, number]>) b.foes[type] = (b.foes[type] ?? 0) + n;
  // a loss brings nothing home, and today's company only borrows what it wears
  const newFinds = won && !opts.day ? [...new Set(end.heroes.flatMap(findsHeld))].filter((id) => !b.finds.includes(id)) : [];
  b.finds.push(...newFinds);
  if (!again) b.bosses += tl.bosses;

  const falls = Object.values(tl.heroes).reduce((n, h) => n + h.falls, 0);
  const delve = parseDelveId(end.questId);
  let score: number | undefined;
  if (opts.day) {
    score = dailyScore(end, Object.values(tl.felled).reduce((n, k) => n + k, 0), opts.gold, falls);
    const was = b.days[opts.day];
    if (was && score > was.best) records.push('day');
    b.days[opts.day] = { best: Math.max(score, was?.best ?? 0), tries: (was?.tries ?? 0) + (again ? 0 : 1), won: won || Boolean(was?.won) };
  } else if (won && !delve) {
    const was = b.quests[end.questId];
    if (was?.rounds !== undefined && end.round < was.rounds) records.push('rounds');
    // falls are known only for a quest counted from its start
    const fewest = tl.partial ? was?.falls : Math.min(falls, was?.falls ?? Infinity);
    if (was?.falls !== undefined && fewest! < was.falls) records.push('falls');
    b.quests[end.questId] = { wins: (was?.wins ?? 0) + wins, rounds: Math.min(end.round, was?.rounds ?? Infinity), ...(fewest === undefined ? {} : { falls: fewest }) };
  }
  const delveDone = Boolean(won && delve && !opts.day && delve.floor === delve.floors - 1);
  if (delveDone && wins) b.delves[delve!.floors] = (b.delves[delve!.floors] ?? 0) + 1;

  const facts: DeedFacts = {
    won,
    end,
    tally: tl,
    campaign,
    order: delve || isWorld(end.questId) ? null : (REGION_LIST.flatMap((r) => r.chapters).find((q) => q.id === end.questId)?.order ?? 0),
    delveDone,
    floors: delve?.floors ?? 0,
    days: Object.values(b.days).filter((d) => d.won).length,
    kinds: kindsIn(b),
    slain: slainIn(b),
    finds: b.finds.length,
    bosses: b.bosses,
    lands: REGION_LIST.filter((r) => b.quests[r.ending.chapter]).length,
  };
  const deeds = DEED_IDS.filter((id) => b.deeds[id] === undefined && DEEDS[id](facts));
  for (const id of deeds) b.deeds[id] = opts.now;
  return { book: b, deeds, newFoes, newFinds, records, ...(score === undefined ? {} : { score }) };
}
