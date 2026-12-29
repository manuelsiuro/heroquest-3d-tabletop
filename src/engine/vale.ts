// The company in a land: where it stands, the hour, what it eats and what the land remembers. The place
// it stands at says which land that is (content/world/regions): it never leaves it. The places, roads and
// numbers are content/world/places.ts, a land's own rules its RegionRules; what costs the company gold, and its
// quests, engine/journey.ts.

import { parseWorldId, questName, wildId } from '../content/world/ids';
import { MEET, MEETINGS, type MeetingId } from '../content/world/meetings';
import { PLACES, VALE, type PlaceId, type Track } from '../content/world/places';
import type { RegionDef, RegionId } from '../content/world/region';
import { regionOf, REGIONS } from '../content/world/regions';
import { weatherOf, weatherOn } from '../content/world/weather';
import { echoesMet } from './echoes';
import { holds } from './folk';
import { hash, int, next } from './rng';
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
  /** Somebody stands on the road to `to`, or waits at it: settled before anything else (meeting.ts). */
  meeting?: { id: MeetingId; to: PlaceId };
  /** Those met so far, and the day of the last time. */
  met?: MeetingId[];
  metOn?: Partial<Record<MeetingId, number>>;
  /** The chapter the company set out on from its ruin (not from the camp): it comes back here. */
  chapter?: string;
  /** The day each place's quest was last won: new foes come some days after. */
  back?: Partial<Record<PlaceId, number>>;
  /** The company's victories when a place's work was last paid (journey.ts `cannotDo`). */
  worked?: Partial<Record<PlaceId, number>>;
  /** Until this day the company knows who waits on the roads. */
  scouted?: number;
  /** The map was explained. */
  told?: true;
}

export const isNight = (w: World) => w.watch === VALE.night;

const landOf = (w: World): RegionDef => regionOf(w.at);
const placesOf = (land: RegionDef) => Object.keys(land.places) as PlaceId[];
const meetingsOf = (land: RegionDef) => Object.keys(land.meetings) as MeetingId[];

const open = ({ lookout }: RegionDef, { needs, secret }: { needs?: string; secret?: true }, facts: readonly string[]) =>
  !needs || facts.includes(needs) || (secret === true && lookout !== undefined && facts.includes(lookout));

/** The roads from a place the company may take. */
const tracksFrom = (w: World, at: PlaceId = w.at): Array<{ to: PlaceId; track: Track }> =>
  landOf(w).tracks.flatMap((track) => {
    const to = track.a === at ? track.b : track.b === at ? track.a : null;
    return to && open(landOf(w), PLACES[to], w.facts) && open(landOf(w), track, w.facts) ? [{ to, track }] : [];
  });

/** What can be seen from where the company stands, and what it was told of. */
function look(w: World): World {
  const land = landOf(w);
  const seen = placesOf(land).filter((p) => w.seen.includes(p) || p === w.at || PLACES[p].known || PLACES[p].secret || tracksFrom(w).some((x) => x.to === p) || w.facts.includes(`know:${PLACES[p].quest}`));
  return { ...w, seen: seen.filter((p) => open(land, PLACES[p], w.facts)) };
}

/** The land as the company knows it with these chapters of its campaign won: each opens the next one's ruin. */
export const recall = (w: World, chapters: readonly string[]): World => look({ ...w, facts: [...new Set([...w.facts, ...chapters.map((q) => `won:${q}`)])] });

/** A company's first day in a land. */
export const newWorld = (region: RegionId = 'vale'): World => look({ day: 1, watch: 0, at: REGIONS[region].start as PlaceId, seen: [], facts: [], food: VALE.food, deeds: {} });

/** The hour some watches from now. */
const later = (w: World, watches: number): World => {
  const total = w.watch + watches;
  return { ...w, day: w.day + Math.floor(total / VALE.watches), watch: total % VALE.watches };
};

/** What one road takes, setting out as soon as it can be walked. */
interface Leg {
  /** Watches until it is open, and as the company then sets out. */
  wait: number;
  off: World;
  /** Watches on it, and how many of them the weather adds. */
  walk: number;
  slowed: number;
  /** Meals besides the days': the heat of noon. */
  heat: number;
}

function legOf(w: World, track: Track): Leg {
  const { slow, noonMeals = 0 } = landOf(w).rules;
  const ahead = track.open ? [0, 1, 2, 3].find((n) => track.open!.includes((w.watch + n) % VALE.watches)) : 0;
  const wait = ahead ?? 0;
  const off = wait ? later(w, wait) : w;
  const slowed = slow && track.land === slow.land && weatherOn(off.day, track.land) === slow.weather ? slow.watches : 0;
  return { wait, off, walk: track.watches + slowed, slowed, heat: off.watch === VALE.noon ? noonMeals : 0 };
}

/** The quickest known way to a place, setting out now, as the places it goes through (none: no known road). */
export function wayTo(w: World, to: PlaceId): PlaceId[] {
  const dist = new Map<PlaceId, { n: number; way: PlaceId[] }>([[w.at, { n: 0, way: [] }]]);
  const left = new Set<PlaceId>([w.at]);
  while (left.size) {
    const at = [...left].reduce((a, b) => (dist.get(b)!.n < dist.get(a)!.n ? b : a));
    left.delete(at);
    for (const { to: p, track } of tracksFrom(w, at)) {
      if (!w.seen.includes(p)) continue;
      const gone = dist.get(at)!.n;
      const { wait, walk } = legOf(later(w, gone), track);
      const n = gone + wait + walk;
      if (dist.has(p) && dist.get(p)!.n <= n) continue;
      dist.set(p, { n, way: [...dist.get(at)!.way, p] });
      left.add(p);
    }
  }
  return dist.get(to)?.way ?? [];
}

/** Whether a road the company knows of goes straight there. */
export const nextDoor = (w: World, to: PlaceId): boolean => w.seen.includes(to) && tracksFrom(w, w.at).some((x) => x.to === to);

const trackTo = (w: World, from: PlaceId, to: PlaceId) => tracksFrom(w, from).find((x) => x.to === to)!.track;

/** Time goes by. A new day costs a meal, besides `meals` more; `hungry` when there are too few. */
export function passTime(w: World, watches: number, meals = 0): { world: World; hungry: boolean } {
  const world = later(w, watches);
  const food = w.food - (world.day - w.day) - meals;
  return { world: { ...world, food: Math.max(0, food) }, hungry: food < 0 };
}

/** Whether a place's quest or chapter is won (a place with neither has nothing to win). */
export const wonAt = (w: Pick<World, 'facts'>, p: PlaceId): boolean => w.facts.includes(`won:${PLACES[p].story ?? PLACES[p].quest}`);

/** The chance of an ambush on a road, setting out now. */
function ambushChance(w: World, { a, b, risk, land }: Track): number {
  const has = (fact: string) => w.facts.includes(fact);
  const toWin = [a, b].filter((p) => PLACES[p].story ?? PLACES[p].quest);
  const { nightRisk, risks } = landOf(w).rules;
  let chance = Math.max(0, risk + (isNight(w) ? nightRisk : 0));
  for (const r of risks) if (has(r.has) && (!r.land || r.land === land) && (!r.chapters || (PLACES[a].story && PLACES[b].story))) chance *= r.by;
  if (toWin.length && toWin.every((p) => wonAt(w, p))) chance *= VALE.quiet;
  return w.day === 1 ? chance * VALE.firstDay : chance;
}

/** The dice of a road walked now, the same however often a save is loaded. */
const roadDice = (w: World, to: PlaceId, luck: number) => ({ rng: hash(`vale:${luck}:${w.day}:${w.watch}:${w.at}:${to}`) });

export interface Trip {
  /** All it takes, the waits too. */
  watches: number;
  /** Of these, watches spent waiting for a road to open (`Track.open`), and those the weather adds (RegionRules.slow). */
  wait: number;
  slowed: number;
  /** The watch of arrival. */
  arrival: number;
  /** Meals eaten on the way, and how many of them the heat of noon costs (RegionRules.noonMeals); `hungry` when there are fewer. */
  meals: number;
  heat: number;
  hungry: boolean;
  /** Part of it is walked at night. */
  dark: boolean;
  /** The chance that somebody waits along it. */
  risk: number;
  /** The company has scouted all of it: `risk` is no guess. */
  sure: boolean;
  /** Somebody is known to wait on the road to this place. */
  waits?: PlaceId;
}

/** What a way costs, setting out now. A company that has scouted the roads knows their `luck` (see walkRoad). */
export function tripOf(w: World, way: readonly PlaceId[], luck?: number): Trip {
  const trip: Trip = { watches: 0, wait: 0, slowed: 0, arrival: w.watch, meals: 0, heat: 0, hungry: false, dark: false, risk: 0, sure: way.length > 0 };
  let now = w;
  let safe = 1;
  for (const p of way) {
    const track = trackTo(now, now.at, p);
    const { wait, off, walk, slowed, heat } = legOf(now, track);
    let chance = ambushChance(off, track);
    if (luck !== undefined && off.day < (off.scouted ?? 0)) {
      chance = next(roadDice(off, p, luck)) < chance ? 1 : 0;
      if (chance) trip.waits ??= p;
    } else trip.sure = false;
    safe *= 1 - chance;
    trip.dark ||= isNight(off);
    trip.watches += wait + walk;
    trip.wait += wait;
    trip.slowed += slowed;
    trip.heat += heat;
    now = { ...later(off, walk), at: p };
  }
  const meals = now.day - w.day + trip.heat;
  return { ...trip, arrival: now.watch, meals, hungry: meals > w.food, risk: 1 - safe };
}

/** One road walked, once it is open: the time it takes, and whoever waits on it. `luck` is the company's own (its campaign's start). */
export function walkRoad(w: World, to: PlaceId, luck: number, level: number): { world: World; hungry: boolean } {
  const track = trackTo(w, w.at, to);
  const { wait, off, walk, heat } = legOf(w, track);
  const dice = roadDice(off, to, luck);
  const met = next(dice) < ambushChance(off, track);
  const { world, hungry } = passTime(w, wait + walk, heat);
  if (met) return { world: { ...world, ambush: { quest: wildId(track.land, level, 1 + Math.floor(next(dice) * 99999)), to } }, hungry };
  const there = arrive(world, to);
  // (one meeting at a time)
  const stranger = there.meeting ? null : strangerOn(world, track, dice);
  return { world: stranger ? { ...world, meeting: { id: stranger, to } } : there, hungry };
}

/** At a place at last, and whoever waits there for a first visit. */
export function arrive(w: World, to: PlaceId): World {
  const id = meetingsOf(landOf(w)).find((m) => MEETINGS[m].at === to && !w.met?.includes(m));
  return look({ ...w, at: to, ...(id ? { meeting: { id, to } } : {}) });
}

/** Whether somebody may come now: once each, but those who come back do so in turn, after some days. */
function due(w: World, id: MeetingId): boolean {
  const series = landOf(w).series.find((s) => s.includes(id)) as readonly MeetingId[] | undefined;
  const before = series?.filter((m) => w.met?.includes(m)) ?? [];
  if (!series || !before.length) return !w.met?.includes(id) && (series?.[0] ?? id) === id;
  const day = (m: MeetingId) => w.metOn?.[m] ?? 0;
  const last = before.reduce((a, b) => (day(b) >= day(a) ? b : a));
  const next = series[series.indexOf(last) + 1] ?? series[1];
  return id === next && w.day - day(last) >= MEET.days;
}

/** Whom the company meets on a road at this hour, foes aside: those it has dealings with before others. */
function strangerOn(w: World, { land }: Track, dice: { rng: number }): MeetingId | null {
  if (next(dice) >= MEET.chance) return null;
  const about = meetingsOf(landOf(w)).filter((id) => {
    const m = MEETINGS[id];
    if (m.at || !due(w, id) || (m.land && !m.land.includes(land)) || !holds(m.when, w.facts)) return false;
    return !m.only || (m.only === 'night' ? isNight(w) : weatherOf(w.day) === 'mist');
  });
  const hat = about.flatMap((id) => Array<MeetingId>(MEETINGS[id].when?.has?.some((f) => f.startsWith('road:')) ? MEET.again : 1).fill(id));
  return hat.length ? hat[int(dice, hat.length)] : null;
}

/** Whether a place's deed is there to be done at all: where something is to be won, once it is. */
export const deedOpen = (w: World, p: PlaceId = w.at): boolean => Boolean(PLACES[p].deed) && (!(PLACES[p].story ?? PLACES[p].quest) || wonAt(w, p));

/** Whether a place's deed can be done now. */
export function deedReady(w: World, p: PlaceId = w.at): boolean {
  const last = w.deeds[p];
  if (!deedOpen(w, p) || last === undefined) return deedOpen(w, p);
  const { days } = PLACES[p].deed!;
  return days > 0 && w.day - last >= days;
}

/** Days until new foes hold a place that was won (0: they are there), or null where none come back. */
export function daysToReturn(w: World, p: PlaceId = w.at): number | null {
  const { again } = PLACES[p];
  if (!again || !wonAt(w, p)) return null;
  return Math.max(0, again.days - (w.day - (w.back?.[p] ?? -again.days)));
}

/** The land after a chapter was won: a watch later, if the company set out from its ruin (the winners eat what the losers had: nobody goes hungry of a victory). What it came upon there is remembered. */
export function afterChapter(w: World, end: GameState): World {
  const next = { ...w, facts: [...new Set([...w.facts, ...echoesMet(end)])] };
  return w.chapter === end.questId ? { ...passTime(next, 1).world, chapter: undefined } : next;
}

/** The land after one of its boards was played: a village talked with, a quest won, a road fought through. */
export function worldAfter(w: World, end: GameState): World {
  const id = parseWorldId(end.questId);
  if (!id || end.phase !== 'won') return w;
  if (id.wild) return w.ambush?.quest === end.questId ? arrive({ ...w, ambush: undefined }, w.ambush.to) : w;
  const name = questName(id.base);
  const facts = [...new Set([...w.facts, ...(end.facts ?? [])])];
  if (PLACES[w.at].village) return look({ ...w, facts });
  return look({ ...passTime({ ...w, facts: [...new Set([...facts, `won:${name}`, ...(id.again ? [`again:${name}`] : [])])], back: { ...w.back, [w.at]: w.day } }, 1).world });
}
