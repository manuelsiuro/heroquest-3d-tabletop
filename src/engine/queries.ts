// Read-only questions about a game state. The reducer validates actions with
// these, the UI enables buttons with them, and the test bot plays with them.

import type { FindId } from '../content/finds/finds';
import { activePowers, findHas } from '../content/finds/sum';
import { HEROES } from '../content/heroes';
import { DREAD, DREAD_EFFECT_LEVEL, dreadLevelOf } from '../content/dread';
import { EVENTS } from '../content/events';
import { BELT_NUMBERS, ITEMS } from '../content/items';
import { MONSTERS } from '../content/monsters';
import { TERRAIN, TERRAIN_RULES, TerrainRule } from '../content/terrain';
import { PIECE, SOLID_PIECE } from '../content/pieces';
import { TRINKET } from '../content/trinkets';
import { TALENT } from '../content/growth';
import { hasTalent, statPicks } from './growth';
import { SPELL_NUMBERS } from '../content/spells';
import { questById } from '../content/quests';
import { Board, boardFor, cheb, dirBetween, EDGE_OPEN, furnitureTiles, inside } from './board';
import { folkHere } from './folk';
import { computeVisible, lineOfSight, passable } from './los';
import { costed, stepsTo } from './path';
import {
  BeltItem,
  DoorState,
  DX,
  DY,
  FolkDef,
  GameState,
  HeroClass,
  HeroState,
  ItemId,
  MonsterState,
  PieceState,
  PieceType,
  QuestDef,
  TalentId,
  Terrain,
  TERRAINS,
  TrinketId,
} from './types';

export const questOf = (s: GameState): QuestDef => questById(s.questId);
export const boardOfState = (s: GameState): Board => boardFor(questOf(s), s.facts);
/** The people who stand on the map. */
export const folkOf = (s: GameState): FolkDef[] => folkHere(questOf(s), s.facts);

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

/**
 * The living hero nearest to (x, y) in steps (an escaped one counts from where they left), the
 * first in the party's order on a tie; undefined when none lives.
 */
export function nearestHero(s: GameState, x: number, y: number): HeroState | undefined {
  const d = (h: HeroState) => Math.abs(h.x - x) + Math.abs(h.y - y);
  let best: HeroState | undefined;
  for (const h of s.heroes) if (h.alive && (!best || d(h) < d(best))) best = h;
  return best;
}

// ---------------------------------------------------------------- hero stats

/** What the stats read: a hero in play, or a campaign hero between quests (never kindled or warded). */
type StatHero = Pick<HeroState, 'cls' | 'equipment' | 'trinket' | 'finds'> & Partial<Pick<HeroState, 'kindled' | 'ward' | 'might' | 'growth' | 'talents' | 'honed' | 'body' | 'maxBody' | 'ails'>>;

/**
 * Where a stat comes from: the class base, gear, spells, the trinket. A part with `when` counts
 * only in that case (against a foe at full Body, against ranged attacks) and is not in the sum.
 */
export type StatPart = { from: 'base' | 'bow' | 'kindled' | 'might' | 'ward' | 'floor' | 'level' | 'forge_rune' | 'ail.weak' | 'ail.sunder' | 'ail.slow' | ItemId | TrinketId | TalentId | FindId; n: number; when?: 'fullBody' | 'ranged' | 'wounded' };

/** Runes on the find worn in a slot (honed for this hero's hand: engine/gear.ts). */
const honedOn = (h: Pick<StatHero, 'finds' | 'honed'>, slot: 'weapon' | 'armour'): number => (h.finds.worn[slot] && h.honed?.[h.finds.worn[slot]]) || 0;

/**
 * Each fighting stat split into its sources: the one place the stats are worked out (heroAtk,
 * heroDef, heroSpeed and heroRanged add the parts up; the inventory panel lists them). Gear counts
 * through its ItemDef ('floor' covers the minimum movement of 1).
 */
export function heroStatParts(h: StatHero): Record<'attack' | 'defence' | 'speed' | 'ranged', StatPart[]> {
  const base = HEROES[h.cls];
  // a find worn in a slot stands in for the plain piece there
  const slots = h.finds.worn;
  const w = slots.weapon ? undefined : h.equipment.weapon;
  const body = slots.armour ? undefined : h.equipment.body;
  const finds = activePowers(h);
  const add = (to: StatPart[], key: 'atk' | 'def' | 'move' | 'aim' | 'fresh' | 'guard' | 'brace', when?: StatPart['when']) => {
    for (const f of finds) if (f.powers[key]) to.push({ from: f.id, n: f.powers[key]!, ...(when ? { when } : {}) });
  };
  const attack: StatPart[] = [{ from: 'base', n: base.atk }];
  if (w && ITEMS[w].atk) attack.push({ from: w, n: ITEMS[w].atk! });
  if (w && h.equipment.weaponRune) attack.push({ from: 'forge_rune', n: h.equipment.weaponRune });
  const edge = honedOn(h, 'weapon');
  if (edge) attack.push({ from: 'forge_rune', n: edge });
  if (h.kindled) attack.push({ from: 'kindled', n: SPELL_NUMBERS.kindleDice });
  if (h.trinket === 'hunters_fang') attack.push({ from: 'hunters_fang', n: TRINKET.fangDice, when: 'fullBody' });
  if (h.might) attack.push({ from: 'might', n: h.might });
  // a delve hero's levels (none elsewhere)
  const g = h.growth;
  const atkUp = statPicks(g, 'atk');
  if (atkUp) attack.push({ from: 'level', n: atkUp });
  add(attack, 'atk');
  add(attack, 'fresh', 'fullBody');

  // a weakened hero (a creature's doing) keeps at least one die
  ailPart(attack, h, 'weak', 1);

  // the helm and the buckler are the only items of their slots (Equipment keeps a flag for each)
  const defence: StatPart[] = [{ from: 'base', n: base.def }];
  if (h.equipment.helm) defence.push({ from: 'helm', n: ITEMS.helm.def! });
  if (h.equipment.shield && !slots.offhand) defence.push({ from: 'buckler', n: ITEMS.buckler.def! });
  if (body) defence.push({ from: body, n: ITEMS[body].def! });
  if (body && h.equipment.armorRune) defence.push({ from: 'forge_rune', n: h.equipment.armorRune });
  const plates = honedOn(h, 'armour');
  if (plates) defence.push({ from: 'forge_rune', n: plates });
  if (h.ward) defence.push({ from: 'ward', n: h.ward });
  if (h.trinket === 'iron_knot') defence.push({ from: 'iron_knot', n: TRINKET.knotDice, when: 'ranged' });
  const defUp = statPicks(g, 'def');
  if (defUp) defence.push({ from: 'level', n: defUp });
  if (hasTalent(h, 'ash_robe')) defence.push({ from: 'ash_robe', n: TALENT.robeDice });
  if (hasTalent(h, 'iron_hide')) defence.push({ from: 'iron_hide', n: TALENT.hideDice, when: 'wounded' });

  add(defence, 'def');
  add(defence, 'guard', 'ranged');
  add(defence, 'brace', 'wounded');
  ailPart(defence, h, 'sunder', 0);

  const speed: StatPart[] = [{ from: 'base', n: base.speed }];
  if (body && ITEMS[body].move) speed.push({ from: body, n: ITEMS[body].move! });
  const moveUp = statPicks(g, 'move');
  if (moveUp) speed.push({ from: 'level', n: moveUp });
  add(speed, 'move');
  ailPart(speed, h, 'slow', 1);
  const sum = speed.reduce((a, p) => a + p.n, 0);
  if (sum < 1) speed.push({ from: 'floor', n: 1 - sum });
  if (h.trinket === 'wayfarer_buckle') speed.push({ from: 'wayfarer_buckle', n: TRINKET.buckleMove });

  // the Ranger's bow or a ranged weapon, whichever is better
  const ranged: StatPart[] = [];
  const bow = base.bow ?? 0;
  const shot = w ? (ITEMS[w].ranged ?? 0) : 0;
  const found = finds.find((f) => (f.powers.shot ?? 0) > Math.max(bow, shot));
  if (bow || shot || found) {
    ranged.push(found ? { from: found.id, n: found.powers.shot! } : shot > bow ? { from: w!, n: shot } : { from: 'bow', n: bow });
    if (!found && shot > bow && h.equipment.weaponRune) ranged.push({ from: 'forge_rune', n: h.equipment.weaponRune });
    // a find's runes count for its own shots, not for another bow's
    if (edge && found && found.id === h.finds?.worn.weapon) ranged.push({ from: 'forge_rune', n: edge });
    if (h.kindled) ranged.push({ from: 'kindled', n: SPELL_NUMBERS.kindleDice });
    if (h.trinket === 'quickdraw_glove') ranged.push({ from: 'quickdraw_glove', n: TRINKET.gloveDice });
    if (h.trinket === 'hunters_fang') ranged.push({ from: 'hunters_fang', n: TRINKET.fangDice, when: 'fullBody' });
    if (h.might) ranged.push({ from: 'might', n: h.might });
    if (atkUp) ranged.push({ from: 'level', n: atkUp });
    if (hasTalent(h, 'keen_eye')) ranged.push({ from: 'keen_eye', n: TALENT.eyeDice });
    add(ranged, 'aim');
    add(ranged, 'fresh', 'fullBody');
    ailPart(ranged, h, 'weak', 1);
  }
  return { attack, defence, speed, ranged };
}

/** An ailment's share of a stat: it never takes the parts that always count below `floor`. */
function ailPart(parts: StatPart[], h: StatHero, ail: 'weak' | 'sunder' | 'slow', floor: number) {
  const a = h.ails?.[ail];
  if (!a) return;
  const sum = parts.reduce((t, p) => t + (p.when ? 0 : p.n), 0);
  const n = Math.min(a.n, sum - floor);
  if (n > 0) parts.push({ from: `ail.${ail}`, n: -n });
}

/** Adds up a stat's parts: those without `when`, and those whose case holds. */
const sumParts = (parts: StatPart[], holds: (when: NonNullable<StatPart['when']>) => boolean) =>
  parts.reduce((a, p) => a + (!p.when || holds(p.when) ? p.n : 0), 0);

/** The cases a part may count in, against `foe` (the hunter's fang: a foe still at full Body). */
const against = (foe?: MonsterState) => (when: NonNullable<StatPart['when']>) => when === 'fullBody' && foe !== undefined && foe.body >= foe.maxBody;

/** Melee attack dice; with `foe`, against that foe (the hunter's fang counts). */
export const heroAtk = (h: StatHero, foe?: MonsterState): number => sumParts(heroStatParts(h).attack, against(foe));

/** Defence dice; `ranged`: against an arrow or a bolt (the iron knot counts); a wounded delve hero's Iron Hide counts. */
export const heroDef = (h: StatHero, ranged = false): number =>
  sumParts(heroStatParts(h).defence, (when) => (ranged && when === 'ranged') || (when === 'wounded' && wounded(h)));

/** At half Body or less. */
const wounded = (h: StatHero) => h.body !== undefined && h.maxBody !== undefined && h.body * 2 <= h.maxBody;

export const heroSpeed = (h: StatHero): number => sumParts(heroStatParts(h).speed, () => false);

/** Ranged dice: the Ranger's bow or a ranged weapon, whichever is better (0 = none); with `foe`, against it. */
export const heroRanged = (h: StatHero, foe?: MonsterState): number => sumParts(heroStatParts(h).ranged, against(foe));

/** Whether a foe is up and after the company. */
export const foesAwake = (s: GameState): boolean => s.monsters.some((m) => m.alive && m.aware && !m.lurking);

/** Strikes diagonally too (a staff). */
const heroReach = (h: StatHero) => findHas(h, 'reach') || Boolean(!h.finds.worn.weapon && h.equipment.weapon && ITEMS[h.equipment.weapon].reach);

/** A foe that cannot leave its tile this round. */
export const pinned = (s: GameState, m: MonsterState): boolean => m.pinned !== undefined && m.pinned >= s.round;

export const isConstruct = (m: MonsterState) => Boolean(MONSTERS[m.type].construct);
export const isUndead = (m: MonsterState) => Boolean(MONSTERS[m.type].undead);

// ---------------------------------------------------------------- terrain

/** The terrain of tile i, or null for plain ground. */
export function terrainOf(s: GameState, i: number): Terrain | null {
  const c = s.terrain[i] ?? 0;
  return c > 0 ? TERRAINS[c - 1] : null;
}

export function terrainAt(s: GameState, x: number, y: number): Terrain | null {
  const b = boardOfState(s);
  if (x < 0 || y < 0 || x >= b.w || y >= b.h) return null;
  return terrainOf(s, y * b.w + x);
}

/** The code GameState.terrain stores for a terrain (0: plain). */
export const terrainCode = (t: Terrain | null) => (t ? TERRAINS.indexOf(t) + 1 : 0);

const PLAIN: TerrainRule = {};

/** The rule of tile i's terrain (content/terrain.ts; plain ground: none). */
export function terrainRule(s: GameState, i: number): TerrainRule {
  const t = terrainOf(s, i);
  return t ? TERRAIN_RULES[t] : PLAIN;
}

/** Movement it costs to enter tile i: 2 for water and rubble, else 1. */
export function moveCost(s: GameState, i: number): number {
  return terrainRule(s, i).cost ?? 1;
}

/** Tiles that hurt whoever enters or stays: embers, vents about to erupt, masonry about to fall. */
export function hazardous(s: GameState, i: number): boolean {
  return Boolean(terrainRule(s, i).burns) || s.vents.includes(i) || s.masonry.includes(i);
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
  if (!terrainRule(s, i).hides) return true;
  return s.heroes.some((h) => onBoard(h) && cheb(h.x, h.y, m.x, m.y) <= TERRAIN.darkSight);
}

// ---------------------------------------------------------------- the Ash Tide

/** The tide's level, 0–3 (see content/dread.ts). */
export const dreadLevel = (s: GameState) => dreadLevelOf(s.dread);

/** Extra squares every monster walks (tide level 1 and up). */
export const monsterWalkBonus = (s: GameState) => (dreadLevel(s) >= DREAD_EFFECT_LEVEL.walk ? DREAD.walkBonus : 0);

/** Extra attack dice every monster rolls: tide level 3, and a king's voice this round. */
export const monsterAttackBonus = (s: GameState) =>
  (dreadLevel(s) >= DREAD_EFFECT_LEVEL.attack ? DREAD.attackBonus : 0) + (s.empowered && s.empowered === s.round ? EVENTS.kingsVoice : 0);

/** The seal objective's progress: ward altars sealed, of how many (a prayed shrine is a prop too, and does not count). */
export function sealProgress(s: GameState): { sealed: number; total: number } {
  const altars = s.props.filter((p) => p.type === 'ward_altar');
  return { sealed: altars.filter((p) => p.sealed).length, total: altars.length };
}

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

/** A piece that fills its tile (SOLID_PIECE: barrels, levers, statues), while it stands. */
const solidPiece = (p: PieceState) => !p.gone && SOLID_PIECE[p.type];

export const pieceById = (s: GameState, id: string) => s.pieces.find((p) => p.id === id);

/** A tile any figure could stand on, ignoring figures: floor, no furniture or object, no chasm. */
export function standable(s: GameState, b: Board, i: number): boolean {
  if (b.region[i] < 0 || b.solid[i]) return false;
  if (terrainRule(s, i).pit) return false;
  // shrines appear and pieces move or blow up during play, so the board does not know them
  if (s.pieces.some((p) => solidPiece(p) && p.y * b.w + p.x === i)) return false;
  // chests the developer tool spawned during play (the board knows only the quest's own)
  if (s.dev?.chests && s.chests.some((c) => c.y * b.w + c.x === i)) return false;
  return !s.props.some((p) => p.type === 'shrine' && p.y * b.w + p.x === i);
}

export function isFree(s: GameState, b: Board, x: number, y: number): boolean {
  const i = y * b.w + x;
  return standable(s, b, i) && !heroAt(s, x, y) && !monsterAt(s, x, y) && !companionAt(s, x, y);
}

/** Whether hero h may leave by the exit now: it completes the quest (or, in a collapse, saves them). */
export function mayLeave(s: GameState, h: HeroState): boolean {
  const o = questOf(s).objective;
  switch (o.kind) {
    case 'escape':
      return true;
    case 'retrieve':
      return h.relic === o.relic;
    case 'rescue':
      return s.companion !== null && s.companion.freed && s.companion.leader === h.id;
    case 'slayEscape':
      return s.collapse !== null;
    case 'slay':
    case 'seal':
    case 'hold':
      return false;
  }
}

/** Whether tile i is hero h's way out now: a friend who stands on it is in nobody's way. */
export function wayOut(s: GameState, h: HeroState, i: number): boolean {
  const { exit } = questOf(s);
  return exit !== undefined && exit[1] * boardOfState(s).w + exit[0] === i && onBoard(h) && mayLeave(s, h);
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
    if (seenFoe.has(i) || ((heroAt(s, x, y) || companionAt(s, x, y)) && !wayOut(s, h, i))) continue;
    out.set(i, stepsTo(r, i));
  }
  return out;
}

// ---------------------------------------------------------------- targets

/** The hero may act now: a full action, or the extra melee blow a Sellsword's kill earned (`cleave` 1). */
export function canAct(s: GameState, h: HeroState): boolean {
  return s.phase === 'heroes' && onBoard(h) && !h.turn.done && (!h.turn.acted || h.turn.cleave === 1);
}

/** The hero may take a full action now (spell, search, item, interaction, a shot), not only the cleave's blow. */
export const canTakeAction = (s: GameState, h: HeroState) => canAct(s, h) && h.turn.cleave !== 1;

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

/** Foes in sight of (x, y) within r tiles. */
export function foesNear(s: GameState, x: number, y: number, r: number): MonsterState[] {
  const b = boardOfState(s);
  const vis = visibleOf(s);
  return s.monsters.filter((m) => monsterVisible(s, vis, m) && cheb(m.x, m.y, x, y) <= r && lineOfSight(b, s.doors, x, y, m.x, m.y));
}

export function rangedTargets(s: GameState, h: HeroState): MonsterState[] {
  if (!canTakeAction(s, h) || heroRanged(h) === 0) return [];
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

/** Whether a hero may use their free once-per-quest class skill right now (what it may be aimed at: skills.ts). */
export function canUseSkill(s: GameState, h: HeroState): boolean {
  return Boolean(!h.usedSkill && onBoard(h) && s.phase === 'heroes' && !h.turn.done);
}

// ---------------------------------------------------------------- doors, search, interact

export function adjacentDoors(s: GameState, h: HeroState): string[] {
  if (s.phase !== 'heroes' || !onBoard(h) || h.turn.done) return [];
  return s.doors
    .filter((d) => {
      // a portcullis only answers to its lever (a locked, stuck or sealed door: see doorBlock)
      if (d.open || d.portcullis || (d.secret && !d.found) || doorBlock(d, h)) return false;
      return atDoor(d, h);
    })
    .map((d) => d.id);
}

/** The hero stands on one of the door's two tiles. */
export const atDoor = (d: DoorState, h: { x: number; y: number }) => (d.x === h.x && d.y === h.y) || (d.x + DX[d.d] === h.x && d.y + DY[d.d] === h.y);

/**
 * Why hero `h` cannot open this closed door by hand (an i18n key), or null: it is locked and the
 * hero has not its key, sealed by runes, or stuck in its frame (the Deep Vaults' doors).
 */
export function doorBlock(d: DoorState, h: { keys?: HeroState['keys'] }): string | null {
  if (d.open) return null;
  if (d.rune) return 'err.sealed';
  if (d.stuck) return 'err.stuck';
  if (d.lock !== undefined && !h.keys?.includes(d.lock)) return 'err.locked';
  return null;
}

/**
 * Locked or stuck doors next to the hero that the hero may try to break down now: never a sealed
 * one, nor a locked one whose key the hero carries (it is simply unlocked).
 */
export function bashTargets(s: GameState, h: HeroState): string[] {
  if (!canTakeAction(s, h)) return [];
  return s.doors
    .filter((d) => !d.open && (d.stuck || (d.lock !== undefined && !h.keys?.includes(d.lock))) && !d.rune && !(d.secret && !d.found) && atDoor(d, h))
    .map((d) => d.id);
}

/** The switch (a rune stone or a sconce) that opens sealed door `doorId`, if any. */
export const switchOf = (s: GameState, doorId: string) => s.pieces.find((p) => (p.type === 'runestone' || p.type === 'sconce') && p.door === doorId);

/** Whether the party sees a foe. */
export function foesInSight(s: GameState): boolean {
  const vis = visibleOf(s);
  return s.monsters.some((m) => monsterVisible(s, vis, m));
}

export function canSearchTreasure(s: GameState, h: HeroState): string | null {
  if (!canTakeAction(s, h)) return 'err.acted';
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
  if (!canTakeAction(s, h)) return 'err.acted';
  if (foesInSight(s)) return 'err.foesInSight';
  return null;
}

export function disarmable(s: GameState, h: HeroState): string[] {
  if (!canTakeAction(s, h)) return [];
  if (!HEROES[h.cls].runecraft && h.trapKits <= 0) return [];
  const b = boardOfState(s);
  return s.traps
    .filter((t) => t.found && !t.spent && touching(s, b, h.x, h.y, t.x, t.y))
    .map((t) => t.id);
}

/** What the `interact` action does with a target: its handler in the reducer, the Use button's icon. */
export type InteractKind = 'fallen' | 'chest' | 'altar' | 'shrine' | 'brazier' | 'companion' | Exclude<PieceType, 'barrel'>;

/** Something the hero can use now: its id (the `interact` action's), what it is, and the tiles it covers. */
export interface InteractTarget {
  id: string;
  kind: InteractKind;
  tiles: number[];
}

/** Which pieces a hero uses, and from where (barrels are attacked, not used: see pieceTargets). */
const PIECE_USE: Record<PieceType, ((s: GameState, b: Board, h: HeroState, p: PieceState) => boolean) | null> = {
  barrel: null,
  lever: (s, b, h, p) => touching(s, b, h.x, h.y, p.x, p.y),
  statue: (s, b, h, p) => touching(s, b, h.x, h.y, p.x, p.y) && statueDestination(s, p, h) !== null,
  chandelier: (s, b, h, p) => chandelierInReach(s, b, h, p),
  // a bridge is offered while a hero stands on it too: cutting it then explains why not (err.onBridge)
  bridge: (s, b, h, p) => (p.tiles ?? []).some((i) => touching(s, b, h.x, h.y, i % b.w, Math.floor(i / b.w))),
  // a rune stone is touched; a sconce on the wall is reached from under it or next to it, once found
  runestone: (s, b, h, p) => !p.on && touching(s, b, h.x, h.y, p.x, p.y),
  sconce: (s, b, h, p) => !p.on && !p.hidden && ((h.x === p.x && h.y === p.y) || touching(s, b, h.x, h.y, p.x, p.y)),
};

/**
 * Downed allies (their class), chests, altars, shrines, unlit braziers (`f<index>`), the companion, and pieces (`s<n>`: a lever
 * or a statue it can push, touched; a chandelier in sight within range; a bridge it touches) the
 * hero can use right now, in this order (the test bot takes them in order).
 */
export function interactTargets(s: GameState, h: HeroState): InteractTarget[] {
  if (!canTakeAction(s, h)) return [];
  const b = boardOfState(s);
  const near = (o: { x: number; y: number }) => touching(s, b, h.x, h.y, o.x, o.y);
  const tile = (o: { x: number; y: number }) => [o.y * b.w + o.x];
  const out: InteractTarget[] = [];
  for (const o of s.heroes) if (o.downed !== undefined && (near(o) || (o.x === h.x && o.y === h.y))) out.push({ id: o.id, kind: 'fallen', tiles: tile(o) });
  for (const c of s.chests) if (!c.opened && near(c)) out.push({ id: c.id, kind: 'chest', tiles: tile(c) });
  for (const p of s.props) if (!p.sealed && near(p)) out.push({ id: p.id, kind: p.type === 'shrine' ? 'shrine' : 'altar', tiles: tile(p) });
  questOf(s).furniture.forEach((f, i) => {
    // (a village's fires burn already, and there is no tide to hold back)
    if (f.type !== 'brazier' || questOf(s).peaceful || s.kindled.includes(`f${i}`) || !near(f)) return;
    out.push({ id: `f${i}`, kind: 'brazier', tiles: furnitureTiles(f).map(([x, y]) => y * b.w + x) });
  });
  const comp = s.companion;
  if (comp && !comp.escaped && (!comp.freed || comp.leader === null) && near(comp)) out.push({ id: 'companion', kind: 'companion', tiles: tile(comp) });
  for (const p of s.pieces) {
    const usable = PIECE_USE[p.type];
    if (p.gone || !usable?.(s, b, h, p)) continue;
    out.push({ id: p.id, kind: p.type as InteractKind, tiles: p.tiles ? p.tiles.slice() : tile(p) });
  }
  return out;
}

/** The ids of interactTargets. */
export const interactables = (s: GameState, h: HeroState): string[] => interactTargets(s, h).map((t) => t.id);

// ---------------------------------------------------------------- pieces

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
  if (b.edge[(p.y * b.w + p.x) * 4 + d] !== EDGE_OPEN || x < 0 || y < 0 || x >= b.w || y >= b.h) return null;
  const i = y * b.w + x;
  for (let k = 0; k < 4; k++) if (b.edge[i * 4 + k] >= 0) return null;
  const q = questOf(s);
  if (q.exit && q.exit[0] === x && q.exit[1] === y) return null;
  const lies = (list: Array<{ x: number; y: number }>) => list.some((o) => o.x === x && o.y === y);
  if (lies(s.loot) || lies(s.dropped) || lies(s.bones) || s.traps.some((t) => !t.spent && t.x === x && t.y === y)) return null;
  if (s.pieces.some((o) => !o.gone && o !== p && (o.x === x && o.y === y || o.tiles?.includes(i)))) return null;
  if (heroAt(s, x, y) || monsterAt(s, x, y) || companionAt(s, x, y)) return null;
  if (terrainRule(s, i).pit && b.region[i] >= 0 && !b.solid[i]) return { x, y, filled: true };
  return standable(s, b, i) ? { x, y, filled: false } : null;
}

/**
 * Barrels hero `h` may attack (as the `attack` action's target): one it touches (or, with a
 * staff, diagonally next to it), or one in line of sight when the hero can shoot.
 */
export function pieceTargets(s: GameState, h: HeroState): string[] {
  if (!canTakeAction(s, h)) return [];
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
export const leverOf = (s: GameState, doorId: string) => s.pieces.find((p) => p.type === 'lever' && p.door === doorId);

export function holyWaterTargets(s: GameState, h: HeroState): string[] {
  if (!canTakeAction(s, h) || h.holyWater <= 0) return [];
  return meleeTargets(s, h)
    .filter((m) => isUndead(m))
    .map((m) => m.id);
}

export function canDrink(s: GameState, h: HeroState): boolean {
  return s.phase === 'heroes' && onBoard(h) && h.draughts > 0 && h.body < h.maxBody;
}

// ---------------------------------------------------------------- belt items

export const beltCount = (h: Pick<HeroState, 'belt'>, item: BeltItem) => h.belt[item] ?? 0;

const BELT_TARGETS: Record<BeltItem, (s: GameState, h: HeroState) => string[]> = {
  fire_flask: flaskTiles,
  smoke_bomb: (_s, h) => [h.id],
  ember_scroll: (s, h) => foesNear(s, h.x, h.y, Infinity).map((m) => m.id),
  // lantern oil only helps while the tide is up
  lantern_oil: (s, h) => (s.dread > 0 ? [h.id] : []),
  // these, each only when it would do something
  poultice: (s, h) => (poulticeAllies(s, h).some((o) => o.body < o.maxBody) ? [h.id] : []),
  glare_powder: (s, h) => (glareVictims(s, h).length ? [h.id] : []),
  warding_salt: (_s, h) => [h.id],
  cave_flare: (_s, h) => [h.id],
  snare_net: netTargets,
  bull_tonic: (_s, h) => (h.might ? [] : [h.id]),
};

/** The hero and the allies a poultice reaches (Chebyshev, in sight). */
export function poulticeAllies(s: GameState, h: HeroState, reach = BELT_NUMBERS.poulticeReach): HeroState[] {
  const b = boardOfState(s);
  return s.heroes.filter((o) => onBoard(o) && cheb(o.x, o.y, h.x, h.y) <= reach && lineOfSight(b, s.doors, h.x, h.y, o.x, o.y));
}

/** Foes a pinch of glare powder dazzles: awake or not, within reach and in sight, never a boss. */
export function glareVictims(s: GameState, h: HeroState): MonsterState[] {
  const b = boardOfState(s);
  const vis = visibleOf(s);
  return s.monsters.filter(
    (m) => monsterVisible(s, vis, m) && !m.boss && !m.frozen && cheb(m.x, m.y, h.x, h.y) <= BELT_NUMBERS.glareReach && lineOfSight(b, s.doors, h.x, h.y, m.x, m.y)
  );
}

/** Foes a snare net may be thrown at: seen, in sight, within range, not a boss, not already held. */
function netTargets(s: GameState, h: HeroState): string[] {
  const b = boardOfState(s);
  const vis = visibleOf(s);
  return s.monsters
    .filter((m) => monsterVisible(s, vis, m) && !m.boss && !m.frozen && cheb(m.x, m.y, h.x, h.y) <= BELT_NUMBERS.netRange && lineOfSight(b, s.doors, h.x, h.y, m.x, m.y))
    .map((m) => m.id);
}

/** Monster ids, the hero's own id, or tile indices a belt item may target. */
export const beltTargets = (s: GameState, h: HeroState, item: BeltItem): string[] => BELT_TARGETS[item](s, h);

/** Where a fire flask may be thrown: any explored tile in sight within throwing range. */
function flaskTiles(s: GameState, h: HeroState): string[] {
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
  if (!canTakeAction(s, h)) return 'err.acted';
  if (beltCount(h, item) <= 0) return 'err.noItem';
  if (!beltTargets(s, h, item).length) return 'err.noTarget';
  return null;
}

/** The tiles a fire flask landing on (x, y) burns: its square of `flaskRadius`, not through walls. */
export function flaskArea(s: GameState, x: number, y: number): number[] {
  const b = boardOfState(s);
  const r = BELT_NUMBERS.flaskRadius;
  const out: number[] = [];
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if (inside(b, nx, ny) && b.region[ny * b.w + nx] >= 0 && lineOfSight(b, s.doors, x, y, nx, ny)) out.push(ny * b.w + nx);
    }
  return out;
}

/** Foes a fire flask landing on (x, y) burns: the square around it, not through walls. */
export function flaskVictims(s: GameState, x: number, y: number): MonsterState[] {
  const b = boardOfState(s);
  const area = new Set(flaskArea(s, x, y));
  return s.monsters.filter((m) => m.alive && area.has(m.y * b.w + m.x));
}

/** A hero inside a smoke cloud: ranged foes cannot shoot them, and only foes already next to them hunt them. */
export function inSmoke(s: GameState, h: { x: number; y: number }): boolean {
  return s.smoke.some((c) => cheb(h.x, h.y, c.x, c.y) <= c.r);
}
