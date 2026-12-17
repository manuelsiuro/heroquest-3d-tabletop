// Read-only questions about a game state. The reducer validates actions with
// these, the UI enables buttons with them, and the test bot plays with them.

import { HEROES } from '../content/heroes';
import { DREAD, DREAD_EFFECT_LEVEL, dreadLevelOf } from '../content/dread';
import { BELT_NUMBERS, ITEMS } from '../content/items';
import { MONSTERS } from '../content/monsters';
import { TERRAIN } from '../content/terrain';
import { SPELLS, spellsOfSchool } from '../content/spells';
import { questById } from '../content/quests';
import { Board, boardOf, dirBetween } from './board';
import { computeVisible, lineOfSight, passable } from './los';
import { costed } from './path';
import {
  BeltItem,
  DX,
  DY,
  GameState,
  HeroClass,
  HeroState,
  ItemId,
  MonsterState,
  QuestDef,
  SpellDef,
  SpellId,
  Terrain,
  TERRAINS,
} from './types';

export const questOf = (s: GameState): QuestDef => questById(s.questId);
export const boardOfState = (s: GameState): Board => boardOf(questOf(s));

const visCache = new WeakMap<GameState, Uint8Array>();
const working = new WeakSet<GameState>();
/** The reducer's working copy changes during a step: never cache its visibility. */
export function setWorking(s: GameState, on: boolean) {
  if (on) working.add(s);
  else working.delete(s);
}
/** Tiles the party sees now (cached per finished state object). */
export function visibleOf(s: GameState): Uint8Array {
  if (working.has(s)) return computeVisible(boardOfState(s), s);
  let v = visCache.get(s);
  if (!v) {
    v = computeVisible(boardOfState(s), s);
    visCache.set(s, v);
  }
  return v;
}

export const heroById = (s: GameState, id: HeroClass) => s.heroes.find((h) => h.id === id)!;
export const monsterById = (s: GameState, id: string) => s.monsters.find((m) => m.id === id);
export const activeHero = (s: GameState) => heroById(s, s.active);
export const onBoard = (h: HeroState) => h.alive && !h.escaped;

// ---------------------------------------------------------------- hero stats

export function heroAtk(h: HeroState): number {
  const w = h.equipment.weapon ? ITEMS[h.equipment.weapon] : undefined;
  return HEROES[h.cls].atk + (w?.atk ?? 0) + (h.kindled ? 2 : 0);
}

export function heroDef(h: HeroState): number {
  let d = HEROES[h.cls].def + h.ward;
  if (h.equipment.helm) d += ITEMS.helm.def!;
  if (h.equipment.shield) d += ITEMS.buckler.def!;
  if (h.equipment.body) d += ITEMS[h.equipment.body].def!;
  return d;
}

export function heroSpeed(h: HeroState | { cls: HeroClass; equipment: HeroState['equipment'] }): number {
  const plate = h.equipment.body === 'plate' ? ITEMS.plate.move! : 0;
  return Math.max(1, HEROES[h.cls].speed + plate);
}

/** Ranged dice: the Ranger's bow or a crossbow, whichever is better (0 = none). */
export function heroRanged(h: HeroState): number {
  const bow = HEROES[h.cls].bow ?? 0;
  const xbow = h.equipment.weapon === 'crossbow' ? ITEMS.crossbow.ranged! : 0;
  const best = Math.max(bow, xbow);
  return best > 0 ? best + (h.kindled ? 2 : 0) : 0;
}

export const heroReach = (h: HeroState) => h.equipment.weapon === 'staff';

/** Where a stat comes from: the class base, gear, spells. Sums to the stat (see heroStatParts). */
export type StatPart = { from: 'base' | 'bow' | 'kindled' | 'ward' | 'floor' | ItemId; n: number };

/**
 * Each fighting stat split into its sources, for the inventory panel. The parts of each stat add
 * up to heroAtk / heroDef / heroSpeed / heroRanged ('floor' covers the minimum movement of 1).
 */
export function heroStatParts(h: HeroState): Record<'attack' | 'defence' | 'speed' | 'ranged', StatPart[]> {
  const base = HEROES[h.cls];
  const w = h.equipment.weapon;
  const attack: StatPart[] = [{ from: 'base', n: base.atk }];
  if (w && ITEMS[w].atk) attack.push({ from: w, n: ITEMS[w].atk! });
  if (h.kindled) attack.push({ from: 'kindled', n: 2 });

  const defence: StatPart[] = [{ from: 'base', n: base.def }];
  if (h.equipment.helm) defence.push({ from: 'helm', n: ITEMS.helm.def! });
  if (h.equipment.shield) defence.push({ from: 'buckler', n: ITEMS.buckler.def! });
  if (h.equipment.body) defence.push({ from: h.equipment.body, n: ITEMS[h.equipment.body].def! });
  if (h.ward) defence.push({ from: 'ward', n: h.ward });

  const speed: StatPart[] = [{ from: 'base', n: base.speed }];
  if (h.equipment.body === 'plate') speed.push({ from: 'plate', n: ITEMS.plate.move! });
  const sum = speed.reduce((a, p) => a + p.n, 0);
  if (sum < heroSpeed(h)) speed.push({ from: 'floor', n: heroSpeed(h) - sum });

  const ranged: StatPart[] = [];
  const bow = base.bow ?? 0;
  const xbow = w === 'crossbow' ? ITEMS.crossbow.ranged! : 0;
  if (bow || xbow) {
    ranged.push(xbow > bow ? { from: 'crossbow', n: xbow } : { from: 'bow', n: bow });
    if (h.kindled) ranged.push({ from: 'kindled', n: 2 });
  }
  return { attack, defence, speed, ranged };
}

export function heroSpells(h: HeroState): SpellDef[] {
  return h.schools.flatMap((sc) => spellsOfSchool(sc));
}

export const isConstruct = (m: MonsterState) => Boolean(MONSTERS[m.type].construct);
export const isUndead = (m: MonsterState) => Boolean(MONSTERS[m.type].undead);

// ---------------------------------------------------------------- terrain

/** The terrain of tile i, or null for plain ground. */
export function terrainOf(s: GameState, i: number): Terrain | null {
  const c = s.terrain?.[i] ?? 0;
  return c > 0 ? TERRAINS[c - 1] : null;
}

export function terrainAt(s: GameState, x: number, y: number): Terrain | null {
  const b = boardOfState(s);
  if (x < 0 || y < 0 || x >= b.w || y >= b.h) return null;
  return terrainOf(s, y * b.w + x);
}

/** The code GameState.terrain stores for a terrain (0: plain). */
export const terrainCode = (t: Terrain | null) => (t ? TERRAINS.indexOf(t) + 1 : 0);

/** Movement it costs to enter tile i: 2 for water and rubble, else 1. */
export function moveCost(s: GameState, i: number): number {
  const t = terrainOf(s, i);
  return t === 'water' || t === 'rubble' ? TERRAIN.roughCost : 1;
}

/** Tiles that hurt whoever enters: embers, and vents about to erupt. */
export function hazardous(s: GameState, i: number): boolean {
  return terrainOf(s, i) === 'embers' || s.vents?.includes(i);
}

/**
 * Whether the party sees monster m (`vis`: visibleOf). A monster on a dark tile is seen only by
 * a hero next to it (Chebyshev distance 1).
 */
export function monsterVisible(s: GameState, vis: Uint8Array, m: MonsterState): boolean {
  if (!m.alive) return false;
  const b = boardOfState(s);
  const i = m.y * b.w + m.x;
  if (!vis[i]) return false;
  if (terrainOf(s, i) !== 'dark') return true;
  return s.heroes.some((h) => onBoard(h) && Math.max(Math.abs(h.x - m.x), Math.abs(h.y - m.y)) <= TERRAIN.darkSight);
}

/** Living monsters the party sees now. */
export const seenMonsters = (s: GameState): MonsterState[] => {
  const vis = visibleOf(s);
  return s.monsters.filter((m) => monsterVisible(s, vis, m));
};

// ---------------------------------------------------------------- the Ash Tide

/** The tide's level, 0–3 (see content/dread.ts). */
export const dreadLevel = (s: GameState) => dreadLevelOf(s.dread ?? 0);

/** Extra squares every monster walks (tide level 1 and up). */
export const monsterWalkBonus = (s: GameState) => (dreadLevel(s) >= DREAD_EFFECT_LEVEL.walk ? DREAD.walkBonus : 0);

/** Extra attack dice every monster rolls: tide level 3, and a king's voice this round. */
export const monsterAttackBonus = (s: GameState) =>
  (dreadLevel(s) >= DREAD_EFFECT_LEVEL.attack ? DREAD.attackBonus : 0) + (s.empowered && s.empowered === s.round ? 1 : 0);

/** Furniture index of a brazier id (`f<index>`), or -1. */
export function brazierIndex(s: GameState, id: string): number {
  if (!/^f\d+$/.test(id)) return -1;
  const i = Number(id.slice(1));
  return questOf(s).furniture[i]?.type === 'brazier' ? i : -1;
}

// ---------------------------------------------------------------- occupancy

export function heroAt(s: GameState, x: number, y: number) {
  return s.heroes.find((h) => onBoard(h) && h.x === x && h.y === y);
}
export function monsterAt(s: GameState, x: number, y: number) {
  return s.monsters.find((m) => m.alive && m.x === x && m.y === y);
}
export function companionAt(s: GameState, x: number, y: number) {
  const c = s.companion;
  return Boolean(c && !c.escaped && c.x === x && c.y === y);
}

/** A tile any figure could stand on, ignoring figures: floor, no furniture or object, no chasm. */
export function standable(s: GameState, b: Board, i: number): boolean {
  if (b.region[i] < 0 || b.solid[i]) return false;
  if (terrainOf(s, i) === 'chasm') return false;
  // shrines appear during play, so the board does not know them
  return !s.props.some((p) => p.type === 'shrine' && p.y * b.w + p.x === i);
}

export function isFree(s: GameState, b: Board, x: number, y: number): boolean {
  const i = y * b.w + x;
  return standable(s, b, i) && !heroAt(s, x, y) && !monsterAt(s, x, y) && !companionAt(s, x, y);
}

/** Orthogonally adjacent with no wall or closed door between. */
export function touching(s: GameState, b: Board, ax: number, ay: number, bx: number, by: number) {
  const d = dirBetween(ax, ay, bx, by);
  return d >= 0 && passable(b, s.doors, ax, ay, d);
}

// ---------------------------------------------------------------- movement

/**
 * Where the hero can walk with the steps left: a map from tile index to the
 * path (tile indices). Heroes pass through allies, never through foes they
 * can see (unless veiled), never into the unexplored. A found trap can be stepped
 * on on purpose (it springs and ends the move) but not crossed. Water and rubble
 * cost 2 steps to enter; of two paths that cost the same, the one over fewer
 * embers and vents is taken.
 */
export function reachable(s: GameState, id: HeroClass): Map<number, number[]> {
  const out = new Map<number, number[]>();
  const h = heroById(s, id);
  if (s.phase !== 'heroes' || !onBoard(h) || h.turn.done || h.turn.moveLeft <= 0) return out;
  const b = boardOfState(s);
  const vis = visibleOf(s);
  const foundTrap = new Set(s.traps.filter((t) => t.found && !t.spent).map((t) => t.y * b.w + t.x));
  const seenFoe = new Set(
    s.monsters.filter((m) => monsterVisible(s, vis, m)).map((m) => m.y * b.w + m.x)
  );
  const enter = (i: number) =>
    standable(s, b, i) && s.explored[i] === 1 && (h.veil || !seenFoe.has(i));
  const r = costed(
    b,
    s.doors,
    h.x,
    h.y,
    enter,
    (i) => moveCost(s, i),
    h.turn.moveLeft,
    (i) => foundTrap.has(i),
    (i) => (hazardous(s, i) ? 1 : 0)
  );
  for (let i = 0; i < r.dist.length; i++) {
    if (r.dist[i] <= 0) continue;
    const x = i % b.w;
    const y = (i - x) / b.w;
    if (heroAt(s, x, y) || companionAt(s, x, y) || seenFoe.has(i)) continue;
    const path: number[] = [];
    let cur = i;
    while (r.prev[cur] !== -1) {
      path.push(cur);
      cur = r.prev[cur];
    }
    out.set(i, path.reverse());
  }
  return out;
}

// ---------------------------------------------------------------- targets

export function canAct(s: GameState, h: HeroState): boolean {
  return s.phase === 'heroes' && onBoard(h) && !h.turn.done && (!h.turn.acted || h.turn.cleave === 1);
}

export function meleeTargets(s: GameState, h: HeroState): MonsterState[] {
  if (!canAct(s, h)) return [];
  const b = boardOfState(s);
  const vis = visibleOf(s);
  return s.monsters.filter((m) => {
    if (!monsterVisible(s, vis, m)) return false;
    if (touching(s, b, h.x, h.y, m.x, m.y)) return true;
    if (heroReach(h) && Math.abs(m.x - h.x) === 1 && Math.abs(m.y - h.y) === 1) {
      return lineOfSight(b, s.doors, h.x, h.y, m.x, m.y);
    }
    return false;
  });
}

export function rangedTargets(s: GameState, h: HeroState): MonsterState[] {
  if (!canAct(s, h) || heroRanged(h) === 0 || h.turn.cleave === 1) return [];
  const b = boardOfState(s);
  const vis = visibleOf(s);
  return s.monsters.filter(
    (m) =>
      monsterVisible(s, vis, m) &&
      Math.abs(m.x - h.x) + Math.abs(m.y - h.y) > 1 &&
      lineOfSight(b, s.doors, h.x, h.y, m.x, m.y)
  );
}

export function attackTargets(s: GameState, h: HeroState): MonsterState[] {
  return [...meleeTargets(s, h), ...rangedTargets(s, h)];
}

export function canCast(s: GameState, h: HeroState, spell: SpellId): string | null {
  if (!canAct(s, h) || h.turn.cleave === 1) return 'err.acted';
  if (!heroSpells(h).some((sp) => sp.id === spell)) return 'err.unknownSpell';
  if (h.usedSpells.includes(spell)) return 'err.spellUsed';
  return null;
}

/** Monster ids, hero ids, or tile indices a spell may target. */
export function spellTargets(s: GameState, h: HeroState, spell: SpellId): string[] {
  const def = SPELLS[spell];
  const b = boardOfState(s);
  const vis = visibleOf(s);
  if (def.target === 'self') return [h.id];
  if (def.target === 'foe') {
    return s.monsters
      .filter((m) => monsterVisible(s, vis, m) && lineOfSight(b, s.doors, h.x, h.y, m.x, m.y))
      .map((m) => m.id);
  }
  if (def.target === 'ally') {
    // haste only helps a hero who still has a turn to move in
    return s.heroes
      .filter((o) => onBoard(o) && lineOfSight(b, s.doors, h.x, h.y, o.x, o.y) && (def.id !== 'tailwind' || !o.turn.done))
      .map((o) => o.id);
  }
  // tile: any visible tile in sight that has at least one foe within the radius
  const out: string[] = [];
  const foes = s.monsters.filter((m) => monsterVisible(s, vis, m));
  for (let i = 0; i < vis.length; i++) {
    if (!vis[i]) continue;
    const x = i % b.w;
    const y = (i - x) / b.w;
    if (!lineOfSight(b, s.doors, h.x, h.y, x, y)) continue;
    const r = def.radius ?? 0;
    // the blast does not go through walls
    if (foes.some((m) => Math.abs(m.x - x) <= r && Math.abs(m.y - y) <= r && lineOfSight(b, s.doors, x, y, m.x, m.y)))
      out.push(String(i));
  }
  return out;
}

// ---------------------------------------------------------------- doors, search, interact

export function adjacentDoors(s: GameState, h: HeroState): string[] {
  if (s.phase !== 'heroes' || !onBoard(h) || h.turn.done) return [];
  return s.doors
    .filter((d) => {
      if (d.open || (d.secret && !d.found)) return false;
      const ox = d.x + DX[d.d];
      const oy = d.y + DY[d.d];
      return (d.x === h.x && d.y === h.y) || (ox === h.x && oy === h.y);
    })
    .map((d) => d.id);
}

export function foesInSight(s: GameState): boolean {
  const vis = visibleOf(s);
  return s.monsters.some((m) => monsterVisible(s, vis, m));
}

export function canSearchTreasure(s: GameState, h: HeroState): string | null {
  if (!canAct(s, h) || h.turn.cleave === 1) return 'err.acted';
  const b = boardOfState(s);
  const room = b.region[h.y * b.w + h.x];
  if (room <= 0) return 'err.notInRoom';
  const vis = visibleOf(s);
  if (s.monsters.some((m) => monsterVisible(s, vis, m) && b.region[m.y * b.w + m.x] === room)) {
    return 'err.foesInRoom';
  }
  if (s.searchedRooms.includes(room)) return 'err.searched';
  return null;
}

export function canSearchTraps(s: GameState, h: HeroState): string | null {
  if (!canAct(s, h) || h.turn.cleave === 1) return 'err.acted';
  if (foesInSight(s)) return 'err.foesInSight';
  return null;
}

export function disarmable(s: GameState, h: HeroState): string[] {
  if (!canAct(s, h) || h.turn.cleave === 1) return [];
  if (!HEROES[h.cls].runecraft && h.trapKits <= 0) return [];
  const b = boardOfState(s);
  return s.traps
    .filter((t) => t.found && !t.spent && touching(s, b, h.x, h.y, t.x, t.y))
    .map((t) => t.id);
}

/** Chests, altars, shrines, unlit braziers (`f<index>`) and the companion the hero can use right now. */
export function interactables(s: GameState, h: HeroState): string[] {
  if (!canAct(s, h) || h.turn.cleave === 1) return [];
  const b = boardOfState(s);
  const out: string[] = [];
  for (const c of s.chests) if (!c.opened && touching(s, b, h.x, h.y, c.x, c.y)) out.push(c.id);
  for (const p of s.props) if (!p.sealed && touching(s, b, h.x, h.y, p.x, p.y)) out.push(p.id);
  questOf(s).furniture.forEach((f, i) => {
    if (f.type !== 'brazier' || s.kindled?.includes(`f${i}`)) return;
    if (touching(s, b, h.x, h.y, f.x, f.y)) out.push(`f${i}`);
  });
  const comp = s.companion;
  if (comp && !comp.escaped && (!comp.freed || comp.leader === null) && touching(s, b, h.x, h.y, comp.x, comp.y)) {
    out.push('companion');
  }
  return out;
}

export function holyWaterTargets(s: GameState, h: HeroState): string[] {
  if (!canAct(s, h) || h.turn.cleave === 1 || h.holyWater <= 0) return [];
  return meleeTargets(s, h)
    .filter((m) => isUndead(m))
    .map((m) => m.id);
}

export function canDrink(s: GameState, h: HeroState): boolean {
  return s.phase === 'heroes' && onBoard(h) && h.draughts > 0 && h.body < h.maxBody;
}

// ---------------------------------------------------------------- belt items

export const beltCount = (h: { belt?: Partial<Record<BeltItem, number>> }, item: BeltItem) => h.belt?.[item] ?? 0;

/** Monster ids, the hero's own id, or tile indices a belt item may target. */
export function beltTargets(s: GameState, h: HeroState, item: BeltItem): string[] {
  if (item === 'smoke_bomb') return [h.id];
  // lantern oil only helps while the tide is up
  if (item === 'lantern_oil') return (s.dread ?? 0) > 0 ? [h.id] : [];
  if (item === 'ember_scroll') return spellTargets(s, h, 'cinder_bolt');
  // fire flask: any explored tile in sight within throwing range
  const b = boardOfState(s);
  const vis = visibleOf(s);
  const r = BELT_NUMBERS.flaskRange;
  const out: string[] = [];
  for (let y = Math.max(0, h.y - r); y <= Math.min(b.h - 1, h.y + r); y++) {
    for (let x = Math.max(0, h.x - r); x <= Math.min(b.w - 1, h.x + r); x++) {
      const i = y * b.w + x;
      if (vis[i] && s.explored[i] === 1 && lineOfSight(b, s.doors, h.x, h.y, x, y)) out.push(String(i));
    }
  }
  return out;
}

/** Why the hero cannot use a belt item now (an i18n key), or null. */
export function canUse(s: GameState, h: HeroState, item: BeltItem): string | null {
  if (!canAct(s, h) || h.turn.cleave === 1) return 'err.acted';
  if (beltCount(h, item) <= 0) return 'err.noItem';
  if (!beltTargets(s, h, item).length) return 'err.noTarget';
  return null;
}

/** Foes a fire flask landing on (x, y) burns: the square around it, not through walls. */
export function flaskVictims(s: GameState, x: number, y: number): MonsterState[] {
  const b = boardOfState(s);
  const r = BELT_NUMBERS.flaskRadius;
  return s.monsters.filter(
    (m) => m.alive && Math.abs(m.x - x) <= r && Math.abs(m.y - y) <= r && lineOfSight(b, s.doors, x, y, m.x, m.y)
  );
}

/** A hero inside a smoke cloud: ranged foes cannot shoot them, and only foes already next to them hunt them. */
export function inSmoke(s: GameState, h: { x: number; y: number }): boolean {
  return s.smoke.some((c) => Math.max(Math.abs(h.x - c.x), Math.abs(h.y - c.y)) <= c.r);
}
