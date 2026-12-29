// Developer-tool cheats, as pure functions over the game state and the campaign.
// Used only by the dev server's drawer (src/dev/); the production build drops them.
// Game cheats run like an action: on a working copy, pushing the same events the
// reducer would, so the 3D view, the chronicle and the end of a quest follow.

import { BOND, PAIR_IDS } from '../content/bonds';
import type { FindId } from '../content/finds/finds';
import { isRelic, RELICS } from '../content/finds/legends';
import { SETS, type SetId } from '../content/finds/sets';
import { gainFind, ownsFind } from './finds/carry';
import { leanOf } from './finds/sets';
import { EVENT_CARDS, EventCardId } from '../content/events';
import { ITEMS } from '../content/items';
import { maxMana } from './mana';
import { BEHAVIOUR, MONSTERS } from '../content/monsters';
import { PART_IDS, type TrophyId } from '../content/trophies';
import { PASTS } from '../content/world/echoes';
import { risen, type Campaign } from './campaign';
import { chaptersOf, regionIn } from '../content/world/regions';
import { settleLedger } from './ending';
import { GearSlot, unequip, wearFree } from './gear';
import { heroAt, heroById, isFree, monsterAt, onBoard, terrainOf } from './queries';
import { damageMonster, makeOffer } from './combat';
import type { Ctx } from './ctx';
import { placeLoot } from './loot';
import { pouchOf } from './orders';
import { plusParts } from './pouch';
import { passable } from './los';
import { holdingWin, startCollapse, win } from './outcome';
import { devSettleSidequest, sidequestSpot } from './sidequest';
import { withConsumable } from './party';
import { openChest } from './chests';
import { runStep } from './reducer';
import { startRound } from './rounds';
import { withWorld, worldOf } from './journey';
import { questDepth } from '../content/depth';
import { chestFind } from '../content/finds/placing';
import { fillChest } from '../content/delve/loot';
import { rng as rngOf } from '../lib/math';
import { applyElite, nearestFree, spawnNear } from './spawn';
import { gainXp } from './growth';
import { CAMPAIGN, LEVEL_BODY, MAX_LEVEL, XP_FOR_LEVEL } from '../content/growth';
import { playEvent } from './tide';
import { floodRise } from './collapse';
import { exitTile, setDreadValue, setTerrainTiles, stepsFrom, updateVision } from './world';
import { revealHidden } from './doors';
import {
  BELT_ITEMS,
  CHEST_KINDS,
  ChestKind,
  ConsumableId,
  DX,
  DY,
  ELITE_TRAITS,
  EliteTrait,
  GameState,
  HeroClass,
  HeroState,
  ItemId,
  KeyColor,
  MonsterType,
  PartyHero,
  Terrain,
  TERRAINS,
  TRINKETS,
  TrinketId,
  VALUABLES,
  ValuableId,
} from './types';

/** Runs a cheat on a copy of the state, like an action. It returns an i18n-free error string to refuse. */
export const devStep = runStep;

type Who = HeroClass | 'all';
const heroesOf = (s: GameState, who: Who): HeroState[] => (who === 'all' ? s.heroes : [heroById(s, who)]);

// ---------------------------------------------------------------- heroes

export const addGold = (who: Who, n: number) => (ctx: Ctx) => {
  for (const h of heroesOf(ctx.s, who)) h.gold = Math.max(0, h.gold + n);
};

export const setGold = (who: Who, n: number) => (ctx: Ctx) => {
  for (const h of heroesOf(ctx.s, who)) h.gold = Math.max(0, Math.floor(n));
};

/** Body to full; a fallen hero stands up again where they fell. */
export const healFull = (who: Who) => (ctx: Ctx) => {
  for (const h of heroesOf(ctx.s, who)) {
    if (h.escaped) continue;
    h.body = h.maxBody;
    h.alive = true;
    delete h.downed;
  }
};

/** Body ± n, between 1 and the maximum (use "kill" tools to fell a hero, not this). */
export const changeBody = (who: Who, n: number) => (ctx: Ctx) => {
  for (const h of heroesOf(ctx.s, who)) if (onBoard(h)) h.body = Math.min(h.maxBody, Math.max(1, h.body + n));
};

export const giveConsumable = (who: Who, item: ConsumableId, n: number) => (ctx: Ctx) => {
  ctx.s.heroes = ctx.s.heroes.map((h) => (who === 'all' || h.id === who ? withConsumable(h, item, n) : h));
};

/** Items this class may wear (the smith's rules, without the price). */
export const allowedGear = (cls: HeroClass): ItemId[] => (Object.keys(ITEMS) as ItemId[]).filter((id) => ITEMS[id].slot !== 'consumable' && !ITEMS[id].forbidden?.includes(cls));

/** Wears an item for free if the class may (a two-handed weapon drops the buckler). */
const equipFree = <T extends PartyHero>(h: T, item: ItemId): T => (allowedGear(h.cls).includes(item) ? wearFree(h, item) : h);

export const equip = (who: HeroClass, item: ItemId) => (ctx: Ctx) => {
  const i = ctx.s.heroes.findIndex((h) => h.id === who);
  ctx.s.heroes[i] = equipFree(ctx.s.heroes[i], item);
};

export const unequipSlot = (who: HeroClass, slot: GearSlot) => (ctx: Ctx) => {
  const i = ctx.s.heroes.findIndex((h) => h.id === who);
  ctx.s.heroes[i] = unequip(ctx.s.heroes[i], slot);
};

export const fillMana = (who: Who) => (ctx: Ctx) => {
  for (const h of heroesOf(ctx.s, who)) h.mana = maxMana(h);
};

// a delve hero's experience (a floor of the Deep Vaults only: nobody else has any)

/** n experience, as if earned (levels reached play their moment). */
export const giveXp = (who: Who, n: number) => (ctx: Ctx) => {
  const heroes = heroesOf(ctx.s, who).filter((h) => h.growth && h.alive);
  if (!heroes.length) return 'no hero here gains experience (Deep Vaults only)';
  for (const h of heroes) gainXp(ctx, h.id, n, 'dev');
};

/**
 * Sets the level: up, with the experience it takes (each level's Body and choice); down, to the
 * level's first point, dropping the Body and the gains chosen above it.
 */
export const setLevel = (who: Who, level: number) => (ctx: Ctx) => {
  const lv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  const heroes = heroesOf(ctx.s, who).filter((h) => h.growth && h.alive);
  if (!heroes.length) return 'no hero here gains experience (Deep Vaults only)';
  for (const h of heroes) {
    const g = h.growth!;
    if (lv > g.level) gainXp(ctx, h.id, XP_FOR_LEVEL[lv - 1] - g.xp, 'dev');
    if (lv >= g.level) continue;
    const dropped = g.picks.splice(lv - 1);
    // the Mind those picks gave goes, but a wraith's chill has taken some already: never below its floor
    h.mind = Math.max(Math.min(h.mind, BEHAVIOUR.chillFloor), h.mind - dropped.filter((p) => p === 'mind').length);
    if (dropped.includes('stoneward')) h.ward = 0;
    h.maxBody -= (g.level - lv) * LEVEL_BODY;
    h.body = Math.max(1, Math.min(h.body, h.maxBody));
    g.level = lv;
    h.mana = Math.min(h.mana, maxMana(h));
    g.xp = XP_FOR_LEVEL[lv - 1];
  }
};

/** n more squares of movement this turn (counts as having rolled). */
export const extraMove = (who: HeroClass, n: number) => (ctx: Ctx) => {
  const h = heroById(ctx.s, who);
  if (!onBoard(h)) return 'hero is not on the board';
  h.turn.rolled ??= 0;
  h.turn.moveLeft += n;
  h.turn.done = false;
};

/** The hero may act again this turn. */
export const freshAction = (who: HeroClass) => (ctx: Ctx) => {
  const h = heroById(ctx.s, who);
  if (!onBoard(h)) return 'hero is not on the board';
  h.turn.acted = false;
  h.turn.done = false;
  h.turn.cleave = 0;
};

/** Puts a hero on any free floor tile; what they now see is explored and wakes foes. */
export const teleport = (who: HeroClass, x: number, y: number) => (ctx: Ctx) => {
  const h = heroById(ctx.s, who);
  if (!onBoard(h)) return 'hero is not on the board';
  if (!isFree(ctx.s, ctx.b, x, y)) return 'tile is not free floor';
  h.x = x;
  h.y = y;
  ctx.ev.push({ t: 'step', who: { kind: 'hero', id: who }, x, y });
  updateVision(ctx);
};

/** Drops a loot pile (gold and one of each belt item, or a little gold and this trophy) on a free tile next to the hero, as a slain foe would. */
export const dropLoot = (who: HeroClass, trophy?: TrophyId) => (ctx: Ctx) => {
  const { s, b } = ctx;
  const h = heroById(s, who);
  if (!onBoard(h)) return 'the hero is not on the board';
  for (let d = 0; d < 4; d++) {
    const x = h.x + DX[d];
    const y = h.y + DY[d];
    if (!passable(b, s.doors, h.x, h.y, d) || !isFree(s, b, x, y) || s.loot.some((l) => l.x === x && l.y === y)) continue;
    // (a quest that gives no trophies starts to)
    if (trophy) s.hunt ??= { left: 0, common: 0, got: {} };
    placeLoot(ctx, y * b.w + x, trophy ? 5 : 25, trophy ? [] : BELT_ITEMS.slice(), '', [], trophy);
    return;
  }
  return 'no free tile next to the hero';
};

export const setInvulnerable = (on: boolean) => (ctx: Ctx) => {
  ctx.s.dev = { ...ctx.s.dev, invulnerable: on };
};

// ---------------------------------------------------------------- the Deep Vaults' doors

/** Gives a hero the key of `color` (once: a floor has one key of a colour). */
export const giveKey = (who: HeroClass, color: KeyColor) => (ctx: Ctx) => {
  const h = heroById(ctx.s, who);
  if (!onBoard(h)) return 'hero not on the board';
  if (h.keys?.includes(color)) return 'already carried';
  h.keys = [...(h.keys ?? []), color];
  ctx.ev.push({ t: 'key', hero: h.id, key: color, x: h.x, y: h.y });
};

/** Opens every locked, stuck and rune-sealed door (secret ones too, found or not); portcullises stay to their levers. */
export const openWorkedDoors = () => (ctx: Ctx) => {
  let n = 0;
  for (const d of ctx.s.doors) {
    if (d.open || d.portcullis || (d.lock === undefined && !d.stuck && !d.rune)) continue;
    d.open = true;
    d.found = true;
    if (d.stuck) d.broken = true;
    for (const p of ctx.s.pieces) if (p.door === d.id && (p.type === 'runestone' || p.type === 'sconce')) p.on = true;
    // a stuck door gives way (it falls flat); a locked one opens as if its key turned
    ctx.ev.push(d.rune ? { t: 'unseal', id: d.id } : d.broken ? { t: 'break', id: d.id, hero: ctx.s.active } : { t: 'door', id: d.id, hero: ctx.s.active });
    n++;
  }
  if (!n) return 'no such door';
  updateVision(ctx);
};

/** Finds every secret door, illusory wall and hidden switch on the floor, as a search would. */
export const revealSecrets = () => (ctx: Ctx) => {
  const { secrets } = revealHidden(ctx, () => true, false);
  if (!secrets) return 'nothing hidden';
  ctx.ev.push({ t: 'found', traps: 0, secrets, hero: ctx.s.active });
  updateVision(ctx);
};

// ---------------------------------------------------------------- monsters, turn, quest

/** Kills one monster the way a blow would (boss phases, slay objectives and all); a skeleton leaves no bones. */
export const killMonster = (id: string) => (ctx: Ctx) => {
  const m = ctx.s.monsters.find((mm) => mm.id === id);
  if (!m || !m.alive) return 'no such monster';
  // a boss with a second phase rises again: strike until it stays down
  for (let i = 0; i < 4 && m.alive; i++) damageMonster(ctx, m, m.body, null, undefined, true);
};

/** Kills every monster at once; on a delve floor a champion felled with the warden still counts (as in one blast). */
export const killAll = () => (ctx: Ctx) => {
  holdingWin(ctx, () => {
    for (let i = 0; i < 4; i++) for (const m of ctx.s.monsters) if (m.alive) damageMonster(ctx, m, m.body, null, undefined, true);
  });
};

/** Makes a living monster an elite with `trait` (or changes its trait). */
export const makeElite = (monsterId: string, trait: EliteTrait) => (ctx: Ctx) => {
  const m = ctx.s.monsters.find((mm) => mm.id === monsterId);
  if (!m || !m.alive) return 'no such monster';
  if (!ELITE_TRAITS.includes(trait)) return 'no such trait';
  applyElite(m, trait);
};

/** Puts a new, aware monster of any type on the free tile nearest the hero, maybe an elite. */
export const spawnFoe = (who: HeroClass, type: MonsterType, elite?: EliteTrait) => (ctx: Ctx) => {
  const h = heroById(ctx.s, who);
  if (!onBoard(h)) return 'the hero is not on the board';
  if (!MONSTERS[type]) return 'no such monster';
  const m = spawnNear(ctx, type, h.x, h.y, 'event');
  if (!m) return 'no free tile near the hero';
  if (elite) applyElite(m, elite);
};

// ---------------------------------------------------------------- finds

/** The hero gains any find. */
export const giveAnyFind = (who: HeroClass, id: FindId) => (ctx: Ctx) => gainFind(ctx, who, id) ?? undefined;

/** The hero's relic wakes, given to them first if they have it not. */
export const wakeRelic = (who: HeroClass, id: FindId) => (ctx: Ctx) => {
  if (!isRelic(id)) return 'not a relic';
  const h = heroById(ctx.s, who);
  if (!ownsFind(h, id)) gainFind(ctx, who, id);
  h.finds.deeds = { ...h.finds.deeds, [id]: RELICS[id].n };
  ctx.ev.push({ t: 'relicWake', hero: who, id });
};

/** The hero gains every piece of a set. */
export const giveSet = (who: HeroClass, set: SetId) => (ctx: Ctx) => {
  for (const id of SETS[set].pieces) gainFind(ctx, who, id);
};

// ---------------------------------------------------------------- trinkets

/** The hero wears trinket `id` (null: takes theirs off). */
export const giveTrinket = (hero: HeroClass, id: TrinketId | null) => (ctx: Ctx) => {
  if (id !== null && !TRINKETS.includes(id)) return 'no such trinket';
  const h = heroById(ctx.s, hero);
  if (id) h.trinket = id;
  else delete h.trinket;
};

/** Offers the hero a choice of trinkets now, as a reliquary would. */
export const offerTrinkets = (hero: HeroClass) => (ctx: Ctx) => {
  if (ctx.s.phase !== 'heroes') return 'not the heroes’ phase';
  makeOffer(ctx, hero, 'reliquary');
};

/** Ends every hero's turn and starts the next round without the foes acting. */
export const skipEnemyTurn = () => (ctx: Ctx) => {
  if (ctx.s.phase !== 'heroes') return 'not the heroes’ phase';
  for (const h of ctx.s.heroes) h.turn.done = true;
  startRound(ctx);
};

/** Starts the collapse of a `slayEscape` quest now, as if its target had fallen. */
export const beginCollapse = () => (ctx: Ctx) => {
  if (ctx.q.objective.kind !== 'slayEscape') return 'no collapse in this quest';
  if (ctx.s.collapse) return 'already collapsing';
  startCollapse(ctx);
};

/** The water rises now (up to `spread` tiles next to water; `chill` damage to heroes standing in it). */
export const raiseWater = (spread: number, chill = 0) => (ctx: Ctx) => {
  if (!Number.isFinite(spread) || spread < 1) return 'not a number';
  floodRise(ctx, Math.floor(spread), Math.max(0, Math.floor(chill)));
};

export const winQuest = () => (ctx: Ctx) => {
  win(ctx);
};

export const loseQuest = () => (ctx: Ctx) => {
  if (ctx.s.phase === 'won' || ctx.s.phase === 'lost') return;
  ctx.s.phase = 'lost';
  ctx.ev.push({ t: 'lost' });
};

// ---------------------------------------------------------------- the Ash Tide, events, terrain

/** Sets the Ash Tide to n (clamped to 0..max), with the usual dread events. */
export const setDread = (n: number) => (ctx: Ctx) => {
  if (!Number.isFinite(n)) return 'not a number';
  setDreadValue(ctx, n);
};

/** Plays a given dungeon event card now (any biome's; the draw pile is left alone). */
export const drawEvent = (cardId: EventCardId | string) => (ctx: Ctx) => {
  if (!EVENT_CARDS.some((c) => c.id === cardId)) return 'no such event card';
  if (ctx.s.phase !== 'heroes') return 'not the heroes’ phase';
  playEvent(ctx, cardId as EventCardId);
};

/** Changes one tile's terrain (null: plain ground). A chasm only opens under nobody. */
export const setTerrain = (x: number, y: number, terrain: Terrain | null) => (ctx: Ctx) => {
  const { s, b } = ctx;
  if (terrain !== null && !TERRAINS.includes(terrain)) return 'no such terrain';
  if (x < 0 || y < 0 || x >= b.w || y >= b.h || b.region[y * b.w + x] < 0) return 'not a floor tile';
  const i = y * b.w + x;
  if (terrain === 'chasm' && (b.solid[i] || heroAt(s, x, y) || monsterAt(s, x, y) || s.props.some((p) => p.x === x && p.y === y))) {
    return 'something stands there';
  }
  if (terrainOf(s, i) === terrain) return;
  setTerrainTiles(ctx, [i], terrain);
  updateVision(ctx);
};

// ---------------------------------------------------------------- campaign

/** The company did this in its land, and none of the other things the chapters answer to (content/world/echoes.ts). */
export function campaignPast(c: Campaign, facts: readonly string[]): Campaign {
  const w = worldOf(c);
  const felt = new Set(Object.values(PASTS).flat());
  return withWorld(c, { ...w, facts: [...w.facts.filter((f) => !felt.has(f)), ...facts] });
}

export const campaignGold = (c: Campaign, n: number): Campaign => ({
  ...c,
  party: c.party.map((p) => ({ ...p, gold: Math.max(0, p.gold + n) })),
});

/** So many more of every trophy, and of the fittings, in the pouch. */
export const campaignParts = (c: Campaign, n: number): Campaign => {
  const pouch = pouchOf(c);
  return { ...c, pouch: { ...pouch, held: plusParts(pouch.held, Object.fromEntries(PART_IDS.map((id) => [id, n]))) } };
};

/** Every pair's bond at this rank, its talks still to be had. */
export const campaignBonds = (c: Campaign, rank: number): Campaign => ({
  ...c,
  bonds: { points: Object.fromEntries(PAIR_IDS.map((p) => [p, rank ? BOND.ranks[rank - 1] : 0])), told: {} },
});

/** Sets the company's campaign level; the choices past it go, those up to it wait. (What it won gives its levels back at the next victory.) */
export const campaignLevel = (c: Campaign, level: number): Campaign => ({
  ...c,
  party: c.party.map(({ rises = [], talents = [], ...h }) => {
    const taught = CAMPAIGN.talentLevels.filter((l) => l <= level).length;
    return { ...h, level, rises: rises.slice(0, level - 1 - taught), talents: talents.slice(0, taught) };
  }),
});

/** Marks every quest but the last as won, so all of them can be started. */
export const unlockAll = (c: Campaign): Campaign => risen({
  ...c,
  completed: [...new Set([...c.completed, ...chaptersOf(c).slice(0, -1).map((q) => q.id)])],
});

/** Every chapter won and the last word said, so that the company may begin again. */
export const endStory = (c: Campaign): Campaign => settleLedger(risen({ ...c, completed: chaptersOf(c).map((q) => q.id) }), regionIn(c).ending.ways.at(-1)!.id);

export const campaignEquip = (c: Campaign, cls: HeroClass, item: ItemId): Campaign => ({
  ...c,
  party: c.party.map((p) => (p.cls === cls ? equipFree(p, item) : p)),
});

export const campaignUnequip = (c: Campaign, cls: HeroClass, slot: GearSlot): Campaign => ({
  ...c,
  party: c.party.map((p) => (p.cls === cls ? unequip(p, slot) : p)),
});

/** A campaign hero wears trinket `id` (null: none). */
export const campaignTrinket = (c: Campaign, cls: HeroClass, id: TrinketId | null): Campaign => ({
  ...c,
  party: c.party.map((p) => {
    if (p.cls !== cls) return p;
    const { trinket: _old, ...rest } = p;
    return id ? { ...rest, trinket: id } : rest;
  }),
});

export const campaignConsumable = (c: Campaign, cls: HeroClass | 'all', item: ConsumableId, n: number): Campaign => ({
  ...c,
  party: c.party.map((p) => (cls === 'all' || p.cls === cls ? withConsumable(p, item, n) : p)),
});

// ---------------------------------------------------------------- treasure

/** Puts a valuable in the hero's pack (for a trader). */
export const giveValuable = (who: HeroClass, id: ValuableId) => (ctx: Ctx) => {
  if (!VALUABLES.includes(id)) return 'no such valuable';
  const h = heroById(ctx.s, who);
  h.valuables.push(id);
};

/**
 * A chest of each kind on the free room tiles nearest the hero (within 3 steps), filled as a floor
 * of this depth would fill it. The board then treats them as
 * solid, so none goes on the stairs, a key, a dropped relic or loot, in a corridor, or where it
 * would wall the hero off from a tile they could reach (the exit among them).
 */
export const spawnChests = (who: HeroClass, kinds: readonly ChestKind[] = CHEST_KINDS, seed = 1) => (ctx: Ctx) => {
  const { s, b } = ctx;
  const h = heroById(s, who);
  if (!onBoard(h)) return 'the hero is not on the board';
  const dist = stepsFrom(ctx, [h]);
  const on = (i: number) => (o: { x: number; y: number }) => o.y * b.w + o.x === i;
  const spots: number[] = [];
  for (let i = 0; i < dist.length; i++) {
    const x = i % b.w;
    const y = (i - x) / b.w;
    if (dist[i] < 1 || dist[i] > 3 || b.region[i] <= 0 || i === exitTile(ctx) || !isFree(s, b, x, y)) continue;
    if ([s.chests, s.loot, s.keys ?? [], s.dropped].some((list) => list.some(on(i)))) continue;
    spots.push(i);
  }
  spots.sort((a, c) => dist[a] - dist[c] || a - c);
  // tried one by one, each with the chests already placed: a spot that cuts off any tile is skipped
  s.dev = { ...s.dev, chests: true };
  const reach = (from: Int16Array) => from.reduce((n, d) => n + (d >= 0 ? 1 : 0), 0);
  let reached = reach(stepsFrom(ctx, [h], true));
  const chosen: number[] = [];
  for (const i of spots) {
    if (chosen.length === kinds.length) break;
    const x = i % b.w;
    const y = (i - x) / b.w;
    s.chests.push({ id: '', x, y, gold: 0, items: [], trap: 0, opened: false });
    const now = reach(stepsFrom(ctx, [h], true));
    if (now < reached - 1) {
      s.chests.pop();
      continue;
    }
    reached = now;
    chosen.push(i);
  }
  // the stand-ins make way for the real chests
  s.chests.splice(s.chests.length - chosen.length);
  if (chosen.length < kinds.length) return 'not enough free tiles near the hero';
  const r = rngOf(seed * 7919 + s.nextId);
  const depth = questDepth(ctx.q);
  // finds have dice of their own
  const found = rngOf(seed * 6101 + s.nextId);
  const met = new Set<FindId>();
  const lean = leanOf(s.heroes);
  kinds.forEach((kind, k) => {
    const i = chosen[k];
    const def = fillChest(kind, i % b.w, Math.floor(i / b.w), depth, r);
    const find = chestFind(kind, depth, found, met, 0, lean);
    if (find) met.add(find);
    s.chests.push({
      id: `dc${s.nextId++}`,
      x: def.x,
      y: def.y,
      gold: def.gold,
      items: def.items ?? [],
      trap: def.trap ?? 0,
      opened: false,
      kind,
      ...(find ? { finds: [find] } : {}),
      ...(def.valuables ? { valuables: def.valuables } : {}),
      ...(def.locked ? { locked: true } : {}),
      ...(def.gear ? { gear: true } : {}),
      ...(def.trinket ? { trinket: true } : {}),
    });
  });
};

/**
 * The hero opens every closed chest on the board at once (locks give way), as if walking to each.
 * A trinket offer waits for its choice: the ornate chests after the first stay shut till then.
 */
export const openAllChests = (who: HeroClass) => (ctx: Ctx) => {
  const h = heroById(ctx.s, who);
  if (!onBoard(h)) return 'the hero is not on the board';
  const acted = h.turn.acted;
  for (const c of ctx.s.chests) {
    if (c.opened || (c.trinket && ctx.s.offer)) continue;
    if (c.locked) c.locked = false;
    openChest(ctx, h, c);
    if (!onBoard(h) || ctx.s.phase !== 'heroes') break;
  }
  h.turn.acted = acted;
};

// ---------------------------------------------------------------- side quests (delve floors)

/** Ends side quest `id` at once: done does what it asks (a champion is slain for good), failed loses it (the prisoner is slain). */
export const settleSidequest = (id: string, status: 'done' | 'failed') => (ctx: Ctx) => {
  const def = ctx.q.sidequests?.find((d) => d.id === id);
  const champ = def?.kind === 'champion' && status === 'done' ? ctx.s.monsters.find((m) => m.id === def.target && m.alive) : undefined;
  if (champ) {
    if (ctx.s.sidequests?.find((x) => x.id === id)?.status !== 'open') return 'no open side quest';
    damageMonster(ctx, champ, champ.body, null, undefined, true);
    return;
  }
  return devSettleSidequest(ctx, id, status) ?? undefined;
};

/** Moves a hero to the free tile nearest side quest `id` (its prisoner, relic, champion or vault). */
export const toSidequest = (who: HeroClass, id: string) => (ctx: Ctx) => {
  const { q } = ctx;
  const def = q.sidequests?.find((d) => d.id === id);
  if (!def) return 'no such side quest';
  const [sx, sy] = sidequestSpot(ctx.s, q, def);
  const at = nearestFree(ctx, sx, sy);
  return at ? teleport(who, at[0], at[1])(ctx) : 'no free tile near it';
};
