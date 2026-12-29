// What a save may hold. A save comes from localStorage or from a file the player picked: it may be
// damaged, cut short, edited by hand or older than a field. A campaign is mended (what the game does
// not know is left out, what is missing starts as it would for a new company); a game under way is
// taken whole or not at all, for its board and its figures must agree.

import { maxMana } from '../engine/mana';
import type { Signature } from '../content/bestiary/traits';
import { BLESSING_IDS } from '../content/blessings';
import { BOND, BOND_DEEDS, PAIR_IDS } from '../content/bonds';
import { BOSS, type MoveId, moveOf, MOVES } from '../content/bosses';
import { LESSONS, MAX_WOUNDS } from '../content/difficulty';
import { EVENT_CARDS } from '../content/events';
import { FINDS, type FindId } from '../content/finds/finds';
import { isRelic, RELICS } from '../content/finds/legends';
import { findsHeld } from '../content/finds/sum';
import { FIRE_IDS, FIRESIDE, type FireId } from '../content/fireside';
import { ownsFind } from '../engine/finds/carry';
import { linkSets } from '../engine/finds/sets';
import { FIND_SLOTS } from '../content/finds/powers';
import { CAMPAIGN, classTalents, MAX_LEVEL } from '../content/growth';
import { OATH_IDS } from '../content/reckoning';
import type { PastStory } from '../engine/reckoning';
import { HEROES } from '../content/heroes';
import { ITEMS } from '../content/items';
import { ORDER_IDS } from '../content/orders';
import { MONSTERS } from '../content/monsters';
import { questById } from '../content/quests';
import { ROAD_IDS } from '../content/road';
import { SCHOOLS, SPELLS } from '../content/spells';
import { CARDS } from '../content/treasure';
import { PART_IDS, TROPHY, TROPHY_IDS } from '../content/trophies';
import type { MeetingId } from '../content/world/meetings';
import type { PlaceId } from '../content/world/places';
import { REGION_IDS, type RegionDef, type RegionId } from '../content/world/region';
import { chaptersOf, regionIn, regionNaming, REGIONS } from '../content/world/regions';
import { boardFor } from '../engine/board';
import type { Bonds, QuestBonds } from '../engine/bonds';
import { echoed } from '../engine/echoes';
import { risen, type Campaign, type LogDates, type OwnChoice } from '../engine/campaign';
import type { Pouch } from '../engine/pouch';
import type { ScenarioRun } from '../scenario/run';
import { freshParty } from '../engine/state';
import {
  BELT_ITEMS, DIFFICULTIES, GROWTH_STATS, HERO_ORDER, RISE_STATS, TALENTS, TRINKETS, VALUABLES,
  type GameState, type HeroClass, type HeroGrowth, type HuntState, type MonsterState, type PartyHero, type TrinketOffer, type WeaponId,
} from '../engine/types';
import { newWorld, type World } from '../engine/vale';

type Raw = Record<string, unknown>;
export const isRaw = (v: unknown): v is Raw => v !== null && typeof v === 'object' && !Array.isArray(v);

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const oneOf = <T>(known: readonly T[], v: unknown): v is T => known.includes(v as T);
const known = <T>(all: readonly T[], v: unknown): T[] => list(v).filter((x): x is T => oneOf(all, x));
const strings = (v: unknown): string[] => list(v).filter((x) => typeof x === 'string');
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** A whole number, 0 or more. */
const count = (v: unknown, or = 0): number => (isNum(v) ? Math.max(0, Math.floor(v)) : or);
const isFind = (v: unknown): v is FindId => typeof v === 'string' && Object.hasOwn(FINDS, v);

/** `o` with a field replaced, or without it when there is no good value. */
const put = <T extends object, K extends keyof T>(o: T, key: K, v: T[K] | undefined) => {
  if (v === undefined) delete o[key];
  else o[key] = v;
};
const counts = (v: unknown, keys: readonly string[]): Record<string, number> =>
  Object.fromEntries(Object.entries(isRaw(v) ? v : {}).filter(([k, n]) => oneOf(keys, k) && isNum(n)).map(([k, n]) => [k, count(n)]));

/** A hero's goods and learning (in a camp or in a quest), in place. */
function mendHero(h: PartyHero & Raw, fresh: PartyHero) {
  for (const k of ['gold', 'draughts', 'holyWater', 'trapKits'] as const) h[k] = count(h[k]);
  h.belt = counts(h.belt, BELT_ITEMS);
  h.valuables = known(VALUABLES, h.valuables);
  const e = { ...(isRaw(h.equipment) ? h.equipment : {}) } as PartyHero['equipment'];
  if (e.weapon !== undefined && ITEMS[e.weapon as WeaponId]?.slot !== 'weapon') delete e.weapon;
  if (e.body !== undefined && !oneOf(['chain_mail', 'plate'] as const, e.body)) delete e.body;
  for (const k of Object.keys(e) as Array<keyof typeof e>) if (/Rune$|^focus/.test(k) && !isNum(e[k])) delete e[k];
  h.equipment = e;

  const f: Raw = isRaw(h.finds) ? h.finds : {};
  const fits = (slot: string, id: unknown) => {
    const r = isFind(id) ? FINDS[id] : null;
    return r !== null && (r.kind === 'worn' ? r.slot : r.kind) === slot;
  };
  h.finds = {
    ...f,
    worn: Object.fromEntries(Object.entries(isRaw(f.worn) ? f.worn : {}).filter(([slot, id]) => oneOf(FIND_SLOTS, slot) && fits(slot, id))),
    spare: list(f.spare).filter(isFind).filter((id) => FINDS[id].kind !== 'use'),
    pack: list(f.pack).filter((p): p is PartyHero['finds']['pack'][number] => isRaw(p) && isFind(p.id) && FINDS[p.id].kind === 'use' && isNum(p.left) && p.left > 0),
  };
  if (f.fresh !== undefined) put(h.finds, 'fresh', Array.isArray(f.fresh) ? f.fresh.filter(isFind).filter((id) => ownsFind(h, id)) : undefined);
  const deeds = Object.entries(isRaw(f.deeds) ? f.deeds : {}).flatMap(([id, n]) => (isRelic(id) && isNum(n) && n > 0 && findsHeld(h).includes(id) ? [[id, Math.min(Math.floor(n), RELICS[id].n)]] : []));
  if (f.deeds !== undefined) put(h.finds, 'deeds', deeds.length ? Object.fromEntries(deeds) : undefined);

  const schools = known(SCHOOLS, h.schools);
  h.schools = schools.length === HEROES[h.cls].defaultSchools.length ? schools : fresh.schools;
  if (h.spells !== undefined)
    h.spells = Object.fromEntries(Object.entries(isRaw(h.spells) ? h.spells : {}).filter(([s]) => oneOf(SCHOOLS, s)).map(([s, ids]) => [s, strings(ids).filter((id) => Object.hasOwn(SPELLS, id))]));
  if (!oneOf(TRINKETS, h.trinket)) delete h.trinket;
  // (a talent once, and only the class's own)
  if (h.talents !== undefined) h.talents = known(classTalents(h.cls), [...new Set(list(h.talents))]);
  if (h.rises !== undefined) {
    const rises = known(RISE_STATS, h.rises);
    // (each no oftener than a level may give it)
    h.rises = rises.filter((st, i) => rises.slice(0, i).filter((x) => x === st).length < CAMPAIGN.cap[st]);
  }
  if (h.level !== undefined) h.level = Math.min(CAMPAIGN.maxLevel, Math.max(1, count(h.level)));
  if (h.honed !== undefined) h.honed = counts(h.honed, Object.keys(FINDS));
  if (h.wounds !== undefined) h.wounds = Math.min(MAX_WOUNDS, count(h.wounds));
  if (h.growth !== undefined) put(h as PartyHero, 'growth', mendGrowth(h.growth));
}

function mendGrowth(g: unknown): HeroGrowth | undefined {
  if (!isRaw(g) || typeof g.run !== 'string' || !isNum(g.level) || !isNum(g.xp)) return undefined;
  return { ...g, run: g.run, xp: count(g.xp), level: Math.min(MAX_LEVEL, Math.max(1, count(g.level))), picks: known([...GROWTH_STATS, ...TALENTS], g.picks) };
}

const isOffer = (o: unknown): o is TrinketOffer => isRaw(o) && oneOf(HERO_ORDER, o.hero) && Array.isArray(o.options) && o.options.every((x) => oneOf(TRINKETS, x));

/** One road leads from the first to the second, or they are the same place. */
const nextTo = (land: RegionDef, at: string, to: unknown): boolean => at === to || land.tracks.some((t) => (t.a === at && t.b === to) || (t.b === at && t.a === to));

/** What only one land could have made true, of a place, a quest or a work: whatever else a fact says is let be. */
const OF_PLACE = /^(?:won|know|take|paid|again|built):(\w+)$/;

/** The company in its own land: no place, no meeting and no deed of another. */
function mendWorld(v: unknown, land: RegionDef): World | undefined {
  if (!isRaw(v)) return undefined;
  const w = { ...newWorld(land.id), ...v } as World & Raw;
  const places = Object.keys(land.places) as PlaceId[];
  const meetings = Object.keys(land.meetings) as MeetingId[];
  if (!oneOf(places, w.at)) return undefined;
  w.day = Math.max(1, count(w.day, 1));
  w.watch = count(w.watch) % 4;
  w.food = count(w.food);
  w.seen = known(places, w.seen);
  w.facts = strings(w.facts).filter((f) => (regionNaming(OF_PLACE.exec(f)?.[1] ?? '') ?? land) === land);
  w.deeds = counts(w.deeds, places);
  for (const k of ['back', 'worked'] as const) if (w[k] !== undefined) w[k] = counts(w[k], places);
  if (w.ambush !== undefined && !(isRaw(w.ambush) && typeof w.ambush.quest === 'string' && isQuest(w.ambush.quest) && nextTo(land, w.at, w.ambush.to))) delete w.ambush;
  if (w.met !== undefined) w.met = known(meetings, w.met);
  if (w.metOn !== undefined) w.metOn = counts(w.metOn, meetings);
  if (w.meeting !== undefined && !(isRaw(w.meeting) && oneOf(meetings, w.meeting.id) && nextTo(land, w.at, w.meeting.to))) delete w.meeting;
  if (typeof w.chapter !== 'string') delete w.chapter;
  if (!isNum(w.scouted)) delete w.scouted;
  return w;
}

function mendLog(v: unknown): LogDates | undefined {
  if (!isRaw(v)) return undefined;
  const lines = list(v.lines).flatMap((x): LogDates['lines'] => (Array.isArray(x) && typeof x[0] === 'string' ? [[x[0], count(x[1])]] : []));
  return { lines, read: Math.min(lines.length, count(v.read)) };
}

/** Which Reckoning it is, and its oaths (of a campaign or of a quest under way), in place. */
function mendAgain(o: { cycle?: number; oaths?: PastStory['oaths'] }) {
  if (o.cycle !== undefined) put(o, 'cycle', count(o.cycle) > 1 ? count(o.cycle) : undefined);
  const oaths = [...new Set(known(OATH_IDS, o.oaths))];
  if (o.oaths !== undefined) put(o, 'oaths', o.cycle && oaths.length ? oaths : undefined);
}

/** The land of a campaign or a story; Harrow Vale, or one the game does not know, is said by none. */
const mendRegion = (v: unknown): RegionId | undefined => (v !== 'vale' && oneOf(REGION_IDS, v) ? v : undefined);

function mendStory(v: unknown): PastStory | null {
  if (!isRaw(v)) return null;
  const region = mendRegion(v.region);
  const way = REGIONS[region ?? 'vale'].ending.ways.find((w) => w.id === v.way)?.id;
  if (!way) return null;
  return {
    cycle: Math.max(1, count(v.cycle, 1)),
    ...(region ? { region } : {}),
    way,
    begun: count(v.begun),
    ended: count(v.ended),
    days: Math.max(1, count(v.days, 1)),
    vale: count(v.vale),
    works: count(v.works),
    difficulty: oneOf(DIFFICULTIES, v.difficulty) ? v.difficulty : 'standard',
    oaths: known(OATH_IDS, v.oaths),
    facts: strings(v.facts),
  };
}

/** The talks that are over keep the lines they had: one that is no longer written is left out. */
function mendBonds(v: unknown): Bonds | undefined {
  if (!isRaw(v)) return undefined;
  const said = (id: FireId, lines: unknown) => {
    const { lines: first, ask, end = [] } = FIRESIDE[id];
    return known([...first, ...(ask ? [...ask.a, ...ask.b] : []), ...end].map(([, line]) => line).concat(ask ? ['a', 'b'] : []), lines);
  };
  const told = Object.fromEntries(FIRE_IDS.filter((id) => isRaw(v.told) && Array.isArray(v.told[id])).map((id) => [id, said(id, (v.told as Raw)[id])]));
  const fell = known(HERO_ORDER, v.fell);
  const points = Object.fromEntries(Object.entries(counts(v.points, PAIR_IDS)).map(([p, n]) => [p, Math.min(BOND.ranks[BOND.ranks.length - 1], n)]));
  return { points, told, ...(fell.length ? { fell } : {}) };
}

/** A quest's own record of the bonds; one that makes no sense is dropped: the quest goes on without. */
function mendQuestBonds(v: unknown): QuestBonds | undefined {
  if (!isRaw(v) || !isRaw(v.rank) || !isRaw(v.done)) return undefined;
  const done = Object.fromEntries(Object.entries(v.done).filter(([p]) => oneOf(PAIR_IDS, p)).map(([p, d]) => [p, counts(d, BOND_DEEDS)]));
  return { rank: counts(v.rank, PAIR_IDS), done, eased: known(PAIR_IDS, v.eased) };
}

/** An order that is no longer taken is forgotten; what it cost is not. */
function mendPouch(v: unknown): Pouch | undefined {
  if (!isRaw(v)) return undefined;
  const filled = [...new Set(known(ORDER_IDS, v.filled))];
  return {
    held: counts(v.held, PART_IDS),
    filled,
    ...(oneOf(ORDER_IDS, v.goal) && !filled.includes(v.goal) ? { goal: v.goal } : {}),
    ...(isRaw(v.delve) && typeof v.delve.run === 'string' ? { delve: { run: v.delve.run, n: count(v.delve.n) } } : {}),
    ...(count(v.road) ? { road: count(v.road) } : {}),
  };
}

/** A quest's own record of its trophies; one that makes no sense is dropped: its foes leave no more. */
const mendHunt = (v: unknown): HuntState | undefined =>
  isRaw(v) ? { left: Math.min(TROPHY.quest, count(v.left)), common: Math.min(TROPHY.common, count(v.common)), got: counts(v.got, TROPHY_IDS) } : undefined;

const isQuest = (id: string): boolean => {
  try {
    return Boolean(questById(id));
  } catch {
    return false;
  }
};

/** The choices heroes made alone; only told on the results, so one that makes no sense is left out. */
function mendOwnWay(v: unknown): OwnChoice[] | undefined {
  const took = list(v).filter((o): o is OwnChoice => isRaw(o) && oneOf(HERO_ORDER, o.cls) && (oneOf(RISE_STATS, o.gain) || oneOf(classTalents(o.cls), o.gain)));
  return took.length ? took : undefined;
}

/** A saved campaign the game can go on with, or null: it is not one. A sound one comes back as it was. */
export function mendCampaign(raw: unknown): Campaign | null {
  if (!isRaw(raw) || raw.v !== 2 || !Array.isArray(raw.party) || !Array.isArray(raw.completed)) return null;
  const saved = raw.party.filter((h): h is PartyHero & Raw => isRaw(h) && oneOf(HERO_ORDER, h.cls));
  if (!saved.length) return null;
  const c = { ...raw } as unknown as Campaign;
  const heroOf = (cls: HeroClass, fresh: PartyHero) => {
    const h = saved.find((x) => x.cls === cls);
    if (!h) return fresh;
    const out = structuredClone(h);
    mendHero(out, fresh);
    return out;
  };
  const order = [...new Set([...saved.map((h) => h.cls), ...HERO_ORDER])];
  const fresh = freshParty();
  c.party = order.map((cls) => heroOf(cls, fresh.find((h) => h.cls === cls)!));
  linkSets(c.party);
  if (c.region !== undefined) put(c, 'region', mendRegion(c.region));
  c.completed = [...new Set(strings(raw.completed))].filter((id) => chaptersOf(c).some((q) => q.id === id));
  c.started = isNum(raw.started) ? raw.started : 0;
  const m = isRaw(raw.market) ? raw.market : {};
  c.market = { ...m, visit: count(m.visit), sold: strings(m.sold) };
  if (!oneOf(DIFFICULTIES, c.difficulty)) delete c.difficulty;
  if (!oneOf(DIFFICULTIES, c.easiest)) delete c.easiest;
  if (!isOffer(c.pendingTrinket)) delete c.pendingTrinket;
  if (!oneOf(BLESSING_IDS, c.blessing)) delete c.blessing;
  if (!oneOf(ROAD_IDS, c.road)) delete c.road;
  if (c.roads !== undefined) c.roads = known(ROAD_IDS, c.roads);
  if (c.world !== undefined) put(c, 'world', mendWorld(c.world, regionIn(c)));
  if (c.log !== undefined) put(c, 'log', mendLog(c.log));
  if (c.bonds !== undefined) put(c, 'bonds', mendBonds(c.bonds));
  if (c.pouch !== undefined) put(c, 'pouch', mendPouch(c.pouch));
  if (c.past !== undefined) c.past = count(c.past);
  if (c.lessons !== undefined) put(c, 'lessons', Math.min(LESSONS.most, count(c.lessons)) || undefined);
  if (c.ownWay !== undefined) put(c, 'ownWay', mendOwnWay(c.ownWay));
  mendAgain(c);
  if (c.stories !== undefined) c.stories = list(c.stories).flatMap((x) => mendStory(x) ?? []);
  // (a company from before the campaign's levels: they come from what it won, and their choices wait)
  return risen(c);
}

/** How far a scenario was played, or null. Its chapters are its author's: which of them there still are is for the pack to say. */
export function mendRun(raw: unknown): ScenarioRun | null {
  if (!isRaw(raw) || raw.v !== 1 || typeof raw.pack !== 'string' || typeof raw.print !== 'string') return null;
  const campaign = mendCampaign(raw.campaign);
  if (!campaign) return null;
  campaign.completed = [...new Set(strings((raw.campaign as Raw).completed))];
  const title = isRaw(raw.title) ? raw.title : {};
  return {
    v: 1,
    pack: raw.pack,
    title: { en: String(title.en ?? raw.pack), fr: String(title.fr ?? title.en ?? raw.pack) },
    print: raw.print,
    campaign: risen(campaign),
    done: strings(raw.done),
    facts: strings(raw.facts),
    tales: list(raw.tales).filter(isRaw).map((x) => ({ quest: String(x.quest), rounds: count(x.rounds), slain: count(x.slain), fallen: count(x.fallen) })),
    ...(raw.over === true ? { over: true } : {}),
  };
}

// ---------------------------------------------------------------- a game under way

/** Every number in it is one a rule can work with (JSON knows no NaN, but writes it as null). */
const placed = (o: unknown, w: number, h: number, ...nums: string[]): o is Raw =>
  isRaw(o) && isNum(o.x) && isNum(o.y) && o.x >= 0 && o.y >= 0 && o.x < w && o.y < h && nums.every((k) => isNum(o[k]));

/** The lists a game always has. */
const LISTS = ['searchedRooms', 'deck', 'dropped', 'fired', 'loot', 'smoke', 'kindled', 'events', 'vents', 'masonry', 'entered', 'pieces', 'bones', 'cracks', 'habitats', 'traders'] as const;
/** Those only some games have. */
const SOME_LISTS = ['keys', 'sidequests', 'coals', 'mutators', 'oaths', 'facts', 'echoes'] as const;

/** Whether a saved game can be gone on with: its quest is known, its lists fit that quest's board, its figures are whole. */
export function soundGame(raw: unknown): raw is GameState {
  if (!isRaw(raw) || raw.v !== 2 || typeof raw.questId !== 'string' || !isQuest(raw.questId)) return false;
  const q = echoed(questById(raw.questId), strings(raw.echoes));
  const { w, h } = boardFor(q, strings(raw.facts));
  const s = raw as unknown as GameState;
  if (!isNum(s.round) || !isNum(s.rng) || !isNum(s.dread) || !isNum(s.nextId) || !oneOf(['heroes', 'enemies', 'won', 'lost'], s.phase)) return false;
  if (!Object.hasOwn(MONSTERS, String(s.wanderer)) || LISTS.some((k) => !Array.isArray(raw[k])) || SOME_LISTS.some((k) => raw[k] !== undefined && !Array.isArray(raw[k]))) return false;
  for (const k of ['explored', 'terrain'] as const) if (!Array.isArray(s[k]) || s[k].length !== w * h || !s[k].every(isNum)) return false;
  // (the developer tool adds chests, a room its shrine)
  for (const k of ['doors', 'traps', 'chests', 'props'] as const) if (!Array.isArray(s[k]) || s[k].length < (q[k]?.length ?? 0) || !s[k].every((o) => placed(o, w, h) && typeof o.id === 'string')) return false;
  if (!Array.isArray(s.heroes) || s.heroes.length !== HERO_ORDER.length || !HERO_ORDER.every((id) => s.heroes.some((x) => isRaw(x) && x.id === id && x.cls === id))) return false;
  if (!s.heroes.every((x) => placed(x, w, h, 'body', 'maxBody', 'mind', 'ward') && isRaw(x.turn))) return false;
  if (!oneOf(HERO_ORDER, s.active)) return false;
  if (!Array.isArray(s.monsters) || !s.monsters.every((m) => placed(m, w, h, 'body', 'maxBody', 'atk', 'def', 'mind') && typeof m.id === 'string' && Object.hasOwn(MONSTERS, String(m.type)))) return false;
  if (![...s.pieces, ...s.bones, ...s.loot, ...s.dropped, ...s.traders, ...s.smoke].every((o) => placed(o, w, h))) return false;
  if (s.sidequests && !s.sidequests.every((o) => isRaw(o) && typeof o.id === 'string')) return false;
  if (s.prize !== null && !isFind(s.prize)) return false;
  if (!s.pieces.every((p) => p.tiles === undefined || Array.isArray(p.tiles))) return false;
  if (s.companion !== null && !placed(s.companion, w, h)) return false;
  return s.offer === null || isOffer(s.offer);
}

/** The rounds from the announcement of the slowest move to its fall. */
const LONGEST_WAIT = Math.max(...Object.values<Signature>(MOVES).map((mv) => mv.wait ?? 1));

/** A boss's announced move and what it was given: left out when damaged, or not known any more, or set for a round too far off to be the game's own. */
function mendBoss(m: MonsterState, { round, terrain }: GameState): MonsterState {
  const { move, move2, omen, steady, ...rest } = m;
  const known = (id: unknown): id is MoveId => typeof id === 'string' && Object.hasOwn(MOVES, id);
  const sound = isRaw(omen) && isNum(omen.due) && omen.due - round <= LONGEST_WAIT && isNum(omen.left) && Array.isArray(omen.tiles) && omen.tiles.every((i) => Number.isInteger(i) && i >= 0 && i < terrain.length) && (omen.hero === undefined || oneOf(HERO_ORDER, omen.hero));
  const kept: MonsterState = { ...rest, ...(known(move) ? { move } : {}), ...(known(move2) ? { move2 } : {}), ...(isNum(steady) ? { steady: Math.min(steady, round + BOSS.steadyRounds) } : {}) };
  return sound && moveOf(kept)?.mark ? { ...kept, omen } : kept;
}

/** A sound game with what an older save lacks, and without cards that are no longer in the packs. */
export function mendGame(s: GameState): GameState {
  const fresh = freshParty();
  const heroes = structuredClone(s.heroes);
  for (const h of heroes) {
    mendHero(h as unknown as PartyHero & Raw, fresh.find((f) => f.cls === h.cls)!);
    // (a quest begun when each spell was cast once: the pool is full)
    const most = maxMana(h);
    h.mana = isNum(h.mana) ? Math.max(0, Math.min(most, h.mana)) : most;
    delete (h as unknown as Raw).usedSpells;
    if (h.guard && !isNum(h.guard.at)) delete h.guard;
  }
  linkSets(heroes);
  const cards = (pile: unknown[], pack: readonly unknown[]) => pile.filter((i): i is number => isNum(i) && i in pack);
  const out = { ...s, heroes, monsters: s.monsters.map((m) => mendBoss(m, s)), deck: cards(s.deck, CARDS), events: cards(s.events, EVENT_CARDS) };
  for (const k of ['facts', 'echoes'] as const) if (s[k] !== undefined) out[k] = strings(s[k]);
  if (s.hunt !== undefined) put(out, 'hunt', mendHunt(s.hunt));
  out.loot = s.loot.map((l) => (l.trophies === undefined ? l : { ...l, trophies: known(TROPHY_IDS, l.trophies) }));
  if (s.bonds !== undefined) put(out, 'bonds', mendQuestBonds(s.bonds));
  mendAgain(out);
  return out;
}
