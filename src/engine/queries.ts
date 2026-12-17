// Read-only questions about a game state. The reducer validates actions with
// these, the UI enables buttons with them, and the test bot plays with them.

import { HEROES } from '../content/heroes';
import { DREAD, DREAD_EFFECT_LEVEL, dreadLevelOf } from '../content/dread';
import { BELT_NUMBERS, ITEMS } from '../content/items';
import { MONSTERS } from '../content/monsters';
import { TERRAIN } from '../content/terrain';
import { PIECE } from '../content/pieces';
import { TRINKET } from '../content/trinkets';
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
  PieceState,
  QuestDef,
  SpellDef,
  SpellId,
  Terrain,
  TERRAINS,
  TrinketId,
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

/** The hunter's fang's die against a foe still at full Body. */
const fang = (h: HeroState, foe?: MonsterState) =>
  h.trinket === 'hunters_fang' && foe && foe.body >= foe.maxBody ? TRINKET.fangDice : 0;

/** Melee attack dice; with `foe`, against that foe (the hunter's fang counts). */
export function heroAtk(h: HeroState, foe?: MonsterState): number {
  const w = h.equipment.weapon ? ITEMS[h.equipment.weapon] : undefined;
  return HEROES[h.cls].atk + (w?.atk ?? 0) + (h.kindled ? 2 : 0) + fang(h, foe);
}

/** Defence dice; `ranged`: against an arrow or a bolt (the iron knot counts). */
export function heroDef(h: HeroState, ranged = false): number {
  let d = HEROES[h.cls].def + h.ward;
  if (h.equipment.helm) d += ITEMS.helm.def!;
  if (h.equipment.shield) d += ITEMS.buckler.def!;
  if (h.equipment.body) d += ITEMS[h.equipment.body].def!;
  if (ranged && h.trinket === 'iron_knot') d += TRINKET.knotDice;
  return d;
}

export function heroSpeed(h: HeroState | { cls: HeroClass; equipment: HeroState['equipment']; trinket?: TrinketId }): number {
  const plate = h.equipment.body === 'plate' ? ITEMS.plate.move! : 0;
  const buckle = h.trinket === 'wayfarer_buckle' ? TRINKET.buckleMove : 0;
  return Math.max(1, HEROES[h.cls].speed + plate) + buckle;
}

/** Ranged dice: the Ranger's bow or a crossbow, whichever is better (0 = none); with `foe`, against it. */
export function heroRanged(h: HeroState, foe?: MonsterState): number {
  const bow = HEROES[h.cls].bow ?? 0;
  const xbow = h.equipment.weapon === 'crossbow' ? ITEMS.crossbow.ranged! : 0;
  const best = Math.max(bow, xbow);
  if (best <= 0) return 0;
  return best + (h.kindled ? 2 : 0) + (h.trinket === 'quickdraw_glove' ? TRINKET.gloveDice : 0) + fang(h, foe);
}

export const heroReach = (h: HeroState) => h.equipment.weapon === 'staff';

/**
 * Where a stat comes from: the class base, gear, spells, the trinket. A part with `when` counts
 * only in that case (against a foe at full Body, against ranged attacks) and is not in the sum.
 */
export type StatPart = { from: 'base' | 'bow' | 'kindled' | 'ward' | 'floor' | ItemId | TrinketId; n: number; when?: 'fullBody' | 'ranged' };

/**
 * Each fighting stat split into its sources, for the inventory panel. The parts of each stat
 * without `when` add up to heroAtk / heroDef / heroSpeed / heroRanged ('floor' covers the
 * minimum movement of 1).
 */
export function heroStatParts(h: HeroState): Record<'attack' | 'defence' | 'speed' | 'ranged', StatPart[]> {
  const base = HEROES[h.cls];
  const w = h.equipment.weapon;
  const attack: StatPart[] = [{ from: 'base', n: base.atk }];
  if (w && ITEMS[w].atk) attack.push({ from: w, n: ITEMS[w].atk! });
  if (h.kindled) attack.push({ from: 'kindled', n: 2 });
  if (h.trinket === 'hunters_fang') attack.push({ from: 'hunters_fang', n: TRINKET.fangDice, when: 'fullBody' });

  const defence: StatPart[] = [{ from: 'base', n: base.def }];
  if (h.equipment.helm) defence.push({ from: 'helm', n: ITEMS.helm.def! });
  if (h.equipment.shield) defence.push({ from: 'buckler', n: ITEMS.buckler.def! });
  if (h.equipment.body) defence.push({ from: h.equipment.body, n: ITEMS[h.equipment.body].def! });
  if (h.ward) defence.push({ from: 'ward', n: h.ward });
  if (h.trinket === 'iron_knot') defence.push({ from: 'iron_knot', n: TRINKET.knotDice, when: 'ranged' });

  const speed: StatPart[] = [{ from: 'base', n: base.speed }];
  if (h.equipment.body === 'plate') speed.push({ from: 'plate', n: ITEMS.plate.move! });
  const sum = speed.reduce((a, p) => a + p.n, 0);
  if (sum < 1) speed.push({ from: 'floor', n: 1 - sum });
  if (h.trinket === 'wayfarer_buckle') speed.push({ from: 'wayfarer_buckle', n: TRINKET.buckleMove });

  const ranged: StatPart[] = [];
  const bow = base.bow ?? 0;
  const xbow = w === 'crossbow' ? ITEMS.crossbow.ranged! : 0;
  if (bow || xbow) {
    ranged.push(xbow > bow ? { from: 'crossbow', n: xbow } : { from: 'bow', n: bow });
    if (h.kindled) ranged.push({ from: 'kindled', n: 2 });
    if (h.trinket === 'quickdraw_glove') ranged.push({ from: 'quickdraw_glove', n: TRINKET.gloveDice });
    if (h.trinket === 'hunters_fang') ranged.push({ from: 'hunters_fang', n: TRINKET.fangDice, when: 'fullBody' });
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

/** Tiles that hurt whoever enters or stays: embers, vents about to erupt, masonry about to fall. */
export function hazardous(s: GameState, i: number): boolean {
  return terrainOf(s, i) === 'embers' || Boolean(s.vents?.includes(i)) || Boolean(s.masonry?.includes(i));
}

/**
 * Whether the party sees monster m (`vis`: visibleOf). A monster on a dark tile is seen only by
 * a hero next to it (Chebyshev distance 1).
 */
export function monsterVisible(s: GameState, vis: Uint8Array, m: MonsterState): boolean {
  if (!m.alive || m.lurking) return false;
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

/** Barrels, levers and statues fill their tile (chandeliers hang overhead, bridges are ground). */
export const solidPiece = (p: PieceState) => !p.gone && (p.type === 'barrel' || p.type === 'lever' || p.type === 'statue');

/** The piece (still there) on tile (x, y) that fills it, if any. */
export function solidPieceAt(s: GameState, x: number, y: number): PieceState | undefined {
  return s.pieces?.find((p) => solidPiece(p) && p.x === x && p.y === y);
}

export const pieceById = (s: GameState, id: string) => s.pieces?.find((p) => p.id === id);

/** A tile any figure could stand on, ignoring figures: floor, no furniture or object, no chasm. */
export function standable(s: GameState, b: Board, i: number): boolean {
  if (b.region[i] < 0 || b.solid[i]) return false;
  if (terrainOf(s, i) === 'chasm') return false;
  // shrines appear and pieces move or blow up during play, so the board does not know them
  if (s.pieces?.some((p) => solidPiece(p) && p.y * b.w + p.x === i)) return false;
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
  // tile: any visible tile in sight that has at least one foe (or, for fire, a barrel) within the radius
  const out: string[] = [];
  const foes: Array<{ x: number; y: number }> = s.monsters.filter((m) => monsterVisible(s, vis, m));
  if (def.school === 'ember') foes.push(...s.pieces.filter((p) => p.type === 'barrel' && !p.gone && vis[p.y * b.w + p.x]));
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
      // a portcullis only answers to its lever
      if (d.open || d.portcullis || (d.secret && !d.found)) return false;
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

/**
 * Chests, altars, shrines, unlit braziers (`f<index>`), the companion, and pieces (`s<n>`: a lever
 * or a statue it can push, touched; a chandelier in sight within range; a bridge it touches) the
 * hero can use right now. Barrels are attacked, not used (see pieceTargets).
 */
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
  for (const p of s.pieces) {
    if (p.gone) continue;
    if (p.type === 'lever' && touching(s, b, h.x, h.y, p.x, p.y)) out.push(p.id);
    else if (p.type === 'statue' && touching(s, b, h.x, h.y, p.x, p.y) && statueDestination(s, p, h)) out.push(p.id);
    else if (p.type === 'chandelier' && chandelierInReach(s, b, h, p)) out.push(p.id);
    // a bridge is offered while a hero stands on it too: cutting it then explains why not (err.onBridge)
    else if (p.type === 'bridge' && (p.tiles ?? []).some((i) => touching(s, b, h.x, h.y, i % b.w, Math.floor(i / b.w)))) out.push(p.id);
  }
  return out;
}

// ---------------------------------------------------------------- pieces

const cheb = (ax: number, ay: number, bx: number, by: number) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

function chandelierInReach(s: GameState, b: Board, h: HeroState, p: PieceState): boolean {
  return cheb(h.x, h.y, p.x, p.y) <= PIECE.chandelierRange && lineOfSight(b, s.doors, h.x, h.y, p.x, p.y);
}

/**
 * Where a statue goes when hero `h` pushes it: one tile straight on, within its room (no wall
 * or door between), onto free floor with nothing lying there, never a doorway; or into a chasm
 * (`filled`). Null when it cannot move.
 */
export function statueDestination(s: GameState, p: PieceState, h: { x: number; y: number }): { x: number; y: number; filled: boolean } | null {
  const b = boardOfState(s);
  const d = dirBetween(h.x, h.y, p.x, p.y);
  if (d < 0) return null;
  const x = p.x + DX[d];
  const y = p.y + DY[d];
  if (b.edge[(p.y * b.w + p.x) * 4 + d] !== -2 || x < 0 || y < 0 || x >= b.w || y >= b.h) return null;
  const i = y * b.w + x;
  for (let k = 0; k < 4; k++) if (b.edge[i * 4 + k] >= 0) return null;
  const q = questOf(s);
  if (q.exit && q.exit[0] === x && q.exit[1] === y) return null;
  const lies = (list: Array<{ x: number; y: number }>) => list.some((o) => o.x === x && o.y === y);
  if (lies(s.loot) || lies(s.dropped) || lies(s.bones) || s.traps.some((t) => !t.spent && t.x === x && t.y === y)) return null;
  if (s.pieces.some((o) => !o.gone && o !== p && (o.x === x && o.y === y || o.tiles?.includes(i)))) return null;
  if (heroAt(s, x, y) || monsterAt(s, x, y) || companionAt(s, x, y)) return null;
  if (terrainOf(s, i) === 'chasm' && b.region[i] >= 0 && !b.solid[i]) return { x, y, filled: true };
  return standable(s, b, i) ? { x, y, filled: false } : null;
}

/**
 * Barrels hero `h` may attack (as the `attack` action's target): one it touches (or, with a
 * staff, diagonally next to it), or one in line of sight when the hero can shoot.
 */
export function pieceTargets(s: GameState, h: HeroState): string[] {
  if (!canAct(s, h) || h.turn.cleave === 1) return [];
  const b = boardOfState(s);
  const vis = visibleOf(s);
  return s.pieces
    .filter((p) => {
      if (p.type !== 'barrel' || p.gone || !vis[p.y * b.w + p.x]) return false;
      if (touching(s, b, h.x, h.y, p.x, p.y)) return true;
      const diag = Math.abs(p.x - h.x) === 1 && Math.abs(p.y - h.y) === 1;
      if (diag && heroReach(h)) return lineOfSight(b, s.doors, h.x, h.y, p.x, p.y);
      return heroRanged(h) > 0 && Math.abs(p.x - h.x) + Math.abs(p.y - h.y) > 1 && lineOfSight(b, s.doors, h.x, h.y, p.x, p.y);
    })
    .map((p) => p.id);
}

/** Who a barrel's blast reaches (other barrels it sets off included): barrel ids in order, tiles, monsters, heroes. */
export function barrelBlast(s: GameState, id: string): { barrels: string[]; monsters: MonsterState[]; heroes: HeroState[] } {
  const b = boardOfState(s);
  const first = pieceById(s, id);
  const out = { barrels: [] as string[], monsters: [] as MonsterState[], heroes: [] as HeroState[] };
  if (!first || first.type !== 'barrel' || first.gone) return out;
  const r = PIECE.barrelRadius;
  const queue = [first];
  const seen = new Set([first.id]);
  for (let qi = 0; qi < queue.length; qi++) {
    const p = queue[qi];
    out.barrels.push(p.id);
    const near = (o: { x: number; y: number }) => cheb(o.x, o.y, p.x, p.y) <= r && lineOfSight(b, s.doors, p.x, p.y, o.x, o.y);
    for (const m of s.monsters) if (m.alive && near(m) && !out.monsters.includes(m)) out.monsters.push(m);
    for (const h of s.heroes) if (onBoard(h) && near(h) && !out.heroes.includes(h)) out.heroes.push(h);
    for (const o of s.pieces) {
      if (o.type !== 'barrel' || o.gone || seen.has(o.id) || !near(o)) continue;
      seen.add(o.id);
      queue.push(o);
    }
  }
  return out;
}

/** The tiles a chandelier falls on: its own and the four next to it (not through walls). */
export function chandelierTiles(s: GameState, p: PieceState): Array<[number, number]> {
  const b = boardOfState(s);
  const out: Array<[number, number]> = [[p.x, p.y]];
  for (let d = 0; d < 4; d++) if (passable(b, s.doors, p.x, p.y, d)) out.push([p.x + DX[d], p.y + DY[d]]);
  return out;
}

/** Monsters and heroes a chandelier would crush. */
export function chandelierVictims(s: GameState, id: string): { monsters: MonsterState[]; heroes: HeroState[] } {
  const p = pieceById(s, id);
  if (!p || p.type !== 'chandelier' || p.gone) return { monsters: [], heroes: [] };
  const tiles = chandelierTiles(s, p);
  const on = (o: { x: number; y: number }) => tiles.some(([x, y]) => o.x === x && o.y === y);
  return { monsters: s.monsters.filter((m) => m.alive && on(m)), heroes: s.heroes.filter((h) => onBoard(h) && on(h)) };
}

/** The lever that works portcullis door `doorId`, if any. */
export const leverOf = (s: GameState, doorId: string) => s.pieces?.find((p) => p.type === 'lever' && p.door === doorId);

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
