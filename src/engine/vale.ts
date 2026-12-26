// The company in Harrow Vale: where it stands, the hour, what it eats and what the vale remembers.
// The places, roads and numbers are content/world/places.ts; what costs the company gold, and its
// quests, engine/journey.ts.

import { parseWorldId, wildId } from '../content/world/ids';
import { PLACE_IDS, PLACES, TRACKS, VALE, type PlaceId, type Track } from '../content/world/places';
import { hash, next } from './rng';
import type { GameState } from './types';

export interface World {
  day: number;
  /** 0 morning, 1 noon, 2 dusk, 3 night. */
  watch: number;
  at: PlaceId;
  /** Places the company knows (the rest lies under cloud). */
  seen: PlaceId[];
  /** See content/world/talks.ts. */
  facts: string[];
  /** Meals carried. */
  food: number;
  /** The day each place's deed was last done. */
  deeds: Partial<Record<PlaceId, number>>;
  /** Foes bar the road to `to`: fought on this board, or fled from. */
  ambush?: { quest: string; to: PlaceId };
  /** The chapter the company set out on from its ruin (not from the camp): it comes back here. */
  chapter?: string;
}

export const isNight = (w: World) => w.watch === VALE.night;

const open = ({ needs }: { needs?: string }, facts: readonly string[]) => !needs || facts.includes(needs);

/** The roads from a place the company may take. */
const tracksFrom = (w: World, at: PlaceId = w.at): Array<{ to: PlaceId; track: Track }> =>
  TRACKS.flatMap((track) => {
    const to = track.a === at ? track.b : track.b === at ? track.a : null;
    return to && open(PLACES[to], w.facts) && open(track, w.facts) ? [{ to, track }] : [];
  });

/** What can be seen from where the company stands, and what it was told of. */
function look(w: World): World {
  const seen = PLACE_IDS.filter((p) => w.seen.includes(p) || p === w.at || PLACES[p].known || tracksFrom(w).some((x) => x.to === p) || w.facts.includes(`know:${PLACES[p].quest}`));
  return { ...w, seen: seen.filter((p) => open(PLACES[p], w.facts)) };
}

/** The vale as the company knows it with these chapters of its campaign won: each opens the next one's ruin. */
export const recall = (w: World, chapters: readonly string[]): World => look({ ...w, facts: [...new Set([...w.facts, ...chapters.map((q) => `won:${q}`)])] });

export const newWorld = (): World => look({ day: 1, watch: 0, at: VALE.start, seen: [], facts: [], food: VALE.food, deeds: {} });

/** The quickest known way to a place, as the places it goes through (none: no known road). */
export function wayTo(w: World, to: PlaceId): PlaceId[] {
  const dist = new Map<PlaceId, { n: number; way: PlaceId[] }>([[w.at, { n: 0, way: [] }]]);
  const left = new Set<PlaceId>([w.at]);
  while (left.size) {
    const at = [...left].reduce((a, b) => (dist.get(b)!.n < dist.get(a)!.n ? b : a));
    left.delete(at);
    for (const { to: p, track } of tracksFrom(w, at)) {
      if (!w.seen.includes(p)) continue;
      const n = dist.get(at)!.n + track.watches;
      if (dist.has(p) && dist.get(p)!.n <= n) continue;
      dist.set(p, { n, way: [...dist.get(at)!.way, p] });
      left.add(p);
    }
  }
  return dist.get(to)?.way ?? [];
}

const trackTo = (w: World, from: PlaceId, to: PlaceId) => tracksFrom(w, from).find((x) => x.to === to)!.track;

/** Time goes by. A new day costs a meal; `hungry` when there is none. */
export function passTime(w: World, watches: number): { world: World; hungry: boolean } {
  const total = w.watch + watches;
  const days = Math.floor(total / VALE.watches);
  const food = w.food - days;
  return { world: { ...w, day: w.day + days, watch: total % VALE.watches, food: Math.max(0, food) }, hungry: food < 0 };
}

/** The chance of an ambush on a road, setting out now. */
function ambushChance(w: World, track: Track): number {
  const base = track.risk + (isNight(w) ? VALE.nightRisk : 0);
  const facts = (w.facts.includes('stone:given') ? VALE.given : w.facts.includes('stone:sold') ? VALE.sold : 1) * (w.facts.includes('won:crown') ? VALE.beacon : 1);
  return base * facts;
}

/** What a way costs, setting out now: the watches it takes, the watch of arrival, and the chance that somebody waits along it. */
export function tripOf(w: World, way: readonly PlaceId[]): { watches: number; arrival: number; risk: number } {
  let now = w;
  let safe = 1;
  for (const p of way) {
    const track = trackTo(now, now.at, p);
    safe *= 1 - ambushChance(now, track);
    now = { ...passTime(now, track.watches).world, at: p };
  }
  const watches = way.reduce((n, p, i) => n + trackTo(w, i ? way[i - 1] : w.at, p).watches, 0);
  return { watches, arrival: now.watch, risk: 1 - safe };
}

/** One road walked: the time it takes, and whoever waits on it. `luck` is the company's own (its campaign's start). */
export function walkRoad(w: World, to: PlaceId, luck: number, level: number): { world: World; hungry: boolean } {
  const track = trackTo(w, w.at, to);
  const dice = { rng: hash(`vale:${luck}:${w.day}:${w.watch}:${w.at}:${to}`) };
  const met = next(dice) < ambushChance(w, track);
  const { world, hungry } = passTime(w, track.watches);
  if (met) return { world: { ...world, ambush: { quest: wildId(track.land, level, 1 + Math.floor(next(dice) * 99999)), to } }, hungry };
  return { world: look({ ...world, at: to }), hungry };
}

/** Whether a place's deed can be done now. */
export function deedReady(w: World, p: PlaceId = w.at): boolean {
  const deed = PLACES[p].deed;
  const last = w.deeds[p];
  return Boolean(deed) && (last === undefined || (deed!.days > 0 && w.day - last >= deed!.days));
}

/** The vale after a chapter was won: a watch later, if the company set out from its ruin. */
export const afterChapter = (w: World, questId: string): World => (w.chapter === questId ? { ...passTime(w, 1).world, chapter: undefined } : w);

/** The vale after one of its boards was played: a village talked with, a quest won, a road fought through. */
export function worldAfter(w: World, end: GameState): World {
  const id = parseWorldId(end.questId);
  if (!id || end.phase !== 'won') return w;
  if (id.wild) return w.ambush?.quest === end.questId ? look({ ...w, at: w.ambush.to, ambush: undefined }) : w;
  const name = id.base.slice('vale.'.length);
  const facts = [...new Set([...w.facts, ...(end.facts ?? [])])];
  if (PLACES[w.at].village) return look({ ...w, facts });
  return look({ ...passTime({ ...w, facts: [...new Set([...facts, `won:${name}`])] }, 1).world });
}
