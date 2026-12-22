// The only way a game state changes: step(state, action) → { state, events }.
// Each step works on a deep copy, so earlier states stay valid (undo, replays, tests).
// Here: the actions and the turn flow. The rules they share sit below, in combat, spawn, outcome,
// loot and world (see ctx.ts for the layers).

import { findSum } from '../content/finds/sum';
import { dawnWard, findRound, giveFind, recalls, shedFind, wearFind } from './finds/carry';
import { findDice } from './finds/blow';
import { canUseFind, findTargets, useRule } from './finds/targets';
import { useFind } from './finds/use';
import { DREAD } from '../content/dread';
import { ROOM } from '../content/events';
import { HEROES } from '../content/heroes';
import { BELT_TARGET, DRAUGHT_HEAL, HOLY_WATER_BOSS_DAMAGE } from '../content/items';
import { PIECE } from '../content/pieces';
import { SPELL_NUMBERS, SPELLS } from '../content/spells';
import { TRAPS } from '../content/traps';
import { CACHE_GOLD, CARDS, scaleTreasureGold } from '../content/treasure';
import { TRINKET, foundGold, herbHeal } from '../content/trinkets';
import { XP } from '../content/growth';
import { runEnemyPhase } from './ai';
import { cheb, inside } from './board';
import { wearFree } from './campaign';
import { cacheGear, emptyChest, openDelveChest } from './chests';
import { collapseRound, floodRise } from './collapse';
import { damageHero, damageMonster, explodeBarrel, heal, mindResist, resolveAttack, slay, strikeTiles } from './combat';
import { heroActor, monsterActor } from './ctx';
import type { Ctx } from './ctx';
import { countHits, rollRunes } from './dice';
import { stuckInWeb } from './delveFoes';
import { aim, castSpell, useBeltItem } from './effects';
import { echoes, fleetfoot, gainXp, grow, matchFoes, talentDice } from './growth';
import { ailRound } from './traits/active';
import { gatherAt } from './loot';
import { cloneState } from './clone';
import { bashDoor, pickUpKeys, revealHidden, unlockDoor, workSwitch } from './doors';
import { lineOfSight } from './los';
import { atExit, holdingWin, pickNextHero, tryEscape, win } from './outcome';
import { addConsumable } from './party';
import {
  activeHero,
  adjacentDoors,
  atDoor,
  attackTargets,
  bashTargets,
  beltTargets,
  boardOfState,
  canAct,
  canCast,
  canUse,
  canUseSkill,
  canDrink,
  chandelierTiles,
  canSearchTraps,
  canSearchTreasure,
  disarmable,
  doorBlock,
  heroAtk,
  heroById,
  heroRanged,
  heroSpeed,
  holyWaterTargets,
  interactTargets,
  InteractKind,
  isConstruct,
  meleeTargets,
  monsterAt,
  monsterById,
  moveCost,
  onBoard,
  pieceById,
  pieceTargets,
  questOf,
  rangedTargets,
  reachable,
  sealProgress,
  setWorking,
  spellTargets,
  statueDestination,
  terrainRule,
  visibleOf,
} from './queries';
import { d6 } from './rng';
import { brazierLit, prisonerAtStair } from './sidequest';
import { spawnNear } from './spawn';
import { treasureDeck } from './state';
import { enterRoom, kindleBrazier, tideRound } from './tide';
import {
  Action,
  BeltItem,
  ConsumableId,
  GameState,
  HeroState,
  SpellId,
  StepResult,
  TriggerWhen,
} from './types';
import { changeDread, setTerrainTiles, updateVision } from './world';

/** The working context's type, for the developer tool (src/dev), which imports it from here. */

export function step(state: GameState, action: Action): StepResult {
  if (state.phase === 'won' || state.phase === 'lost') return { state, events: [], error: 'err.over' };
  return runStep(state, (ctx) => dispatch(ctx, action));
}

/**
 * Runs `fn` on a copy of the state, the way an action runs (the developer tool's cheats too):
 * `fn` returns an error to refuse, and the state is left as it was; else the game settles.
 */
export function runStep(state: GameState, fn: (ctx: Ctx) => string | null | void): StepResult {
  const s = cloneState(state);
  const ctx: Ctx = { s, b: boardOfState(s), q: questOf(s), ev: [] };
  setWorking(s, true);
  const err = fn(ctx);
  if (!err) settle(ctx);
  setWorking(s, false);
  if (err) return { state, events: [], error: err };
  return { state: s, events: ctx.ev };
}

function dispatch(ctx: Ctx, act: Action): string | null {
  const { s } = ctx;
  if (s.phase !== 'heroes') return 'err.notYourTurn';
  const h = activeHero(s);

  switch (act.a) {
    case 'pick': {
      const o = s.offer;
      if (!o) return 'err.noOffer';
      if (act.trinket !== null && !o.options.includes(act.trinket)) return 'err.badTarget';
      const t = heroById(s, o.hero);
      if (act.trinket) t.trinket = act.trinket;
      s.offer = null;
      ctx.ev.push({ t: 'pick', hero: t.id, trinket: act.trinket });
      return null;
    }
    case 'wearFind':
      return wearFind(ctx, act.hero, act.find);
    case 'shedFind':
      return shedFind(ctx, act.hero, act.slot);
    case 'giveFind':
      return giveFind(ctx, act.hero, act.to, act.find);
    case 'useFind': {
      const e = canUseFind(s, h, act.find);
      if (e) return e;
      const aimed = aim(useRule(act.find)!.aim, findTargets(s, h, act.find), h, ctx.b.w, act);
      if ('err' in aimed) return aimed.err;
      holdingWin(ctx, () => useFind(ctx, h, act.find, aimed.target, act.x, act.y));
      return null;
    }
    case 'grow':
      return grow(ctx, act.hero, act.gain);
    case 'select': {
      const t = heroById(s, act.hero);
      if (!t || !onBoard(t) || t.turn.done) return 'err.cannotSelect';
      s.active = t.id;
      ctx.ev.push({ t: 'select', hero: t.id });
      return null;
    }
    case 'roll': {
      if (!onBoard(h) || h.turn.done) return 'err.cannotSelect';
      if (h.turn.rolled !== null) return 'err.rolled';
      // caught in a gloom weaver's web (the Deep Vaults): no movement this turn
      if (h.webbed === s.round) return stuckInWeb(ctx, h);
      let die = d6(s);
      // a delve ranger's Fleetfoot: the better of two
      if (fleetfoot(h)) die = Math.max(die, d6(s));
      const base = heroSpeed(h);
      // never below 1 (an undertow takes squares away)
      const total = Math.max(1, base + die + h.turn.moveBonus);
      h.turn.rolled = total;
      h.turn.moveLeft = total;
      h.turn.moveBonus = 0;
      ctx.ev.push({ t: 'roll', hero: h.id, die, base, total });
      return null;
    }
    case 'move':
      return doMove(ctx, h, act.x, act.y);
    case 'door': {
      if (s.doors.some((d) => d.id === act.id && d.portcullis)) return 'err.gate';
      // the Deep Vaults' doors: locked without its key, stuck, or sealed
      const at = s.doors.find((d) => d.id === act.id && !d.open && atDoor(d, h) && !(d.secret && !d.found));
      const blocked = at ? doorBlock(at, h) : null;
      if (blocked) return blocked;
      if (!adjacentDoors(s, h).includes(act.id)) return 'err.doorFar';
      const door = s.doors.find((d) => d.id === act.id)!;
      unlockDoor(ctx, h, door);
      door.open = true;
      ctx.ev.push({ t: 'door', hero: h.id, id: door.id });
      updateVision(ctx);
      return null;
    }
    case 'bash': {
      const door = s.doors.find((d) => d.id === act.id);
      if (!door || !bashTargets(s, h).includes(door.id)) return !canAct(s, h) ? 'err.acted' : door?.rune ? 'err.sealed' : 'err.noBash';
      bashDoor(ctx, h, door);
      return null;
    }
    case 'attack': {
      const piece = pieceById(s, act.target);
      if (piece) {
        if (!pieceTargets(s, h).includes(piece.id)) return canAct(s, h) ? 'err.badTarget' : 'err.acted';
        h.kindled = false;
        h.turn.acted = true;
        explodeBarrel(ctx, piece, h.id);
        return null;
      }
      const m = monsterById(s, act.target);
      if (!m) return 'err.noTarget';
      const melee = meleeTargets(s, h).some((t) => t.id === m.id);
      const ranged = !melee && rangedTargets(s, h).some((t) => t.id === m.id);
      if (!melee && !ranged) return attackTargets(s, h).length ? 'err.badTarget' : 'err.noTarget';
      const usingCleave = h.turn.acted && h.turn.cleave === 1;
      if (usingCleave && !melee) return 'err.badTarget';
      let dice = ranged ? heroRanged(h, m) : heroAtk(h, m);
      if (isConstruct(m)) dice += HEROES[h.cls].constructDice ?? 0;
      dice += talentDice(h, m) + findDice(s, h, m);
      // a kindled blow is fire (a skeleton it fells stays down)
      const fire = h.kindled;
      h.kindled = false;
      // a bull tonic's strength goes into this one blow
      if (h.might) delete h.might;
      h.turn.acted = true;
      if (usingCleave) h.turn.cleave = 2;
      const killed = resolveAttack(ctx, heroActor(h.id), monsterActor(m.id), dice, { ranged, fire });
      if (killed && HEROES[h.cls].cleave && h.turn.cleave === 0 && !ranged && s.phase === 'heroes') {
        h.turn.cleave = 1;
        ctx.ev.push({ t: 'cleave', hero: h.id });
        if (meleeTargets(s, h).length === 0) h.turn.cleave = 2;
      }
      return null;
    }
    case 'cast':
      return doCast(ctx, h, act.spell, act.target, act.x, act.y);
    case 'skill':
      return doSkill(ctx, h);
    case 'searchTreasure': {
      const e = canSearchTreasure(s, h);
      if (e) return e;
      doSearchTreasure(ctx, h);
      return null;
    }
    case 'searchTraps': {
      const e = canSearchTraps(s, h);
      if (e) return e;
      doSearchTraps(ctx, h);
      return null;
    }
    case 'disarm': {
      if (!disarmable(s, h).includes(act.trap)) return 'err.cannotDisarm';
      const t = s.traps.find((tt) => tt.id === act.trap)!;
      const kit = !HEROES[h.cls].runecraft;
      if (kit) h.trapKits -= 1;
      t.spent = true;
      h.turn.acted = true;
      ctx.ev.push({ t: 'disarm', hero: h.id, trap: t.id, kit });
      return null;
    }
    case 'interact': {
      const target = interactTargets(s, h).find((t) => t.id === act.id);
      if (!target) return 'err.cannotInteract';
      return INTERACT[target.kind](ctx, h, target.id);
    }
    case 'drink': {
      if (!canDrink(s, h)) return h.draughts <= 0 ? 'err.noDraught' : 'err.fullBody';
      h.draughts -= 1;
      const amount = heal(h, herbHeal(h, DRAUGHT_HEAL));
      // a draught washes poison out
      if (h.ails?.poison) delete h.ails.poison;
      ctx.ev.push({ t: 'heal', to: h.id, amount, cause: 'draught' });
      return null;
    }
    case 'holyWater': {
      if (!holyWaterTargets(s, h).includes(act.target)) return 'err.noTarget';
      const m = monsterById(s, act.target)!;
      h.holyWater -= 1;
      h.turn.acted = true;
      ctx.ev.push({ t: 'holyWater', hero: h.id, target: m.id });
      damageMonster(ctx, m, m.boss ? HOLY_WATER_BOSS_DAMAGE : m.body, 'spell', h.id, true);
      return null;
    }
    case 'use':
      return doUse(ctx, h, act.item, act.target, act.x, act.y);
    case 'end':
      endHeroTurn(ctx, h);
      return null;
  }
}

// ---------------------------------------------------------------- movement

/**
 * A walk, step by step. What a step does besides moving the hero (a relic, loot or a key picked
 * up, embers, the exit, a new room, a trap, a lurking ghoul) is listed again in delveFoes.ts
 * eventful, for a hulk's throw, which is no step: a new on-step effect goes in both.
 */
function doMove(ctx: Ctx, h: HeroState, x: number, y: number): string | null {
  const { s, b } = ctx;
  if (h.turn.rolled === null) return 'err.rollFirst';
  if (h.turn.moveLeft <= 0) return 'err.noSteps';
  const path = reachable(s, h.id).get(y * b.w + x);
  if (!path) return 'err.unreachable';
  // a tile nobody else stands on: where the hero falls back to if the walk stops on an ally or a foe
  const shared = (tx: number, ty: number) =>
    Boolean(monsterAt(s, tx, ty)) || s.heroes.some((o) => o !== h && onBoard(o) && o.x === tx && o.y === ty);
  let lastFree = { x: h.x, y: h.y };
  for (const i of path) {
    const nx = i % b.w;
    const ny = (i - nx) / b.w;
    const hidden = monsterAt(s, nx, ny);
    // a veiled hero slips past unseen foes, but cannot end the walk on one
    if (hidden && (!h.veil || i === path[path.length - 1])) {
      hidden.aware = true;
      hidden.lurking = false;
      ctx.ev.push({ t: 'ambush', hero: h.id, id: hidden.id });
      break;
    }
    const px = h.x;
    const py = h.y;
    h.x = nx;
    h.y = ny;
    h.turn.moveLeft = Math.max(0, h.turn.moveLeft - moveCost(s, i));
    ctx.ev.push({ t: 'step', who: heroActor(h.id), x: nx, y: ny });
    const comp = s.companion;
    if (comp && comp.freed && !comp.escaped && comp.leader === h.id && !(comp.x === nx && comp.y === ny)) {
      // follow into the tile just left, unless an ally or a foe stands there (it catches up later)
      if (!shared(px, py)) {
        comp.x = px;
        comp.y = py;
        ctx.ev.push({ t: 'step', who: { kind: 'companion' }, x: px, y: py });
      }
    } else if (comp && comp.leader === h.id && comp.x === nx && comp.y === ny) {
      // passing through the companion: swap places
      comp.x = px;
      comp.y = py;
      ctx.ev.push({ t: 'step', who: { kind: 'companion' }, x: px, y: py });
    }
    // a delve floor's prisoner who reached the stair is safe (engine/sidequest.ts)
    if (s.sidequests) prisonerAtStair(ctx);
    const drop = s.dropped.findIndex((d) => d.x === nx && d.y === ny);
    if (drop >= 0 && !h.relic) {
      h.relic = s.dropped[drop].relic;
      s.dropped.splice(drop, 1);
      ctx.ev.push({ t: 'pickup', hero: h.id, relic: h.relic });
    }
    gatherAt(ctx, h, nx, ny);
    if (s.keys) pickUpKeys(ctx, h, nx, ny);
    if (!shared(nx, ny)) lastFree = { x: nx, y: ny };
    // embers burn whoever walks onto them
    const burn = terrainRule(s, i).burns;
    if (burn) {
      damageHero(ctx, h, burn, 'fire');
      if (!onBoard(h)) break;
    }
    if (atExit(ctx, h) && tryEscape(ctx, h)) return null;
    // the first step into a room may meet what it holds
    const ambushed = enterRoom(ctx, h, b.region[i]);
    const trap = s.traps.find((t) => t.x === nx && t.y === ny && !t.spent);
    let stop = false;
    if (trap) {
      springTrap(ctx, h, trap.id);
      stop = true;
    }
    // the owl lens spots traps ahead (the walk stops so the hero can go round), a ghoul bursts out
    if (onBoard(h) && owlLens(ctx, h)) stop = true;
    if (onBoard(h) && burstLurkers(ctx, h)) stop = true;
    if (stop) {
      updateVision(ctx);
      break;
    }
    if (updateVision(ctx).length || ambushed) break;
  }
  // stopped early (ambush, spotted foe, trap) on a tile someone else holds: step back
  if (onBoard(h) && shared(h.x, h.y)) {
    h.x = lastFree.x;
    h.y = lastFree.y;
    ctx.ev.push({ t: 'step', who: heroActor(h.id), x: h.x, y: h.y });
  }
  return null;
}

/** Owl lens: hidden traps within reach and in sight are found. Returns true when one was. */
function owlLens(ctx: Ctx, h: HeroState): boolean {
  const { s, b } = ctx;
  const range = Math.max(h.trinket === 'owl_lens' ? TRINKET.owlRange : 0, findSum(h, 'eyes'));
  if (!range) return false;
  let traps = 0;
  for (const t of s.traps) {
    if (t.found || t.spent || cheb(t.x, t.y, h.x, h.y) > range) continue;
    if (!lineOfSight(b, s.doors, h.x, h.y, t.x, t.y)) continue;
    t.found = true;
    traps++;
  }
  if (traps) ctx.ev.push({ t: 'found', traps, secrets: 0, hero: h.id });
  return traps > 0;
}

/** Lurking ghouls next to the hero burst out and strike at once. Returns true when one did. */
function burstLurkers(ctx: Ctx, h: HeroState): boolean {
  const lurkers = ctx.s.monsters.filter((m) => m.alive && m.lurking && cheb(m.x, m.y, h.x, h.y) <= 1);
  for (const m of lurkers) {
    m.lurking = false;
    m.aware = true;
    ctx.ev.push({ t: 'lurk', id: m.id, hero: h.id });
    if (onBoard(h)) resolveAttack(ctx, monsterActor(m.id), heroActor(h.id), m.atk);
  }
  return lurkers.length > 0;
}

function springTrap(ctx: Ctx, h: HeroState, trapId: string) {
  const { s } = ctx;
  const trap = s.traps.find((t) => t.id === trapId)!;
  trap.found = true;
  trap.spent = true;
  h.turn.moveLeft = 0;
  changeDread(ctx, DREAD.trap, 'trap');
  const def = TRAPS[trap.type];
  if (def.dice) {
    const dice = rollRunes(s, def.dice);
    const dmg = countHits(dice);
    ctx.ev.push({ t: 'trap', hero: h.id, trap: trap.type, damage: dmg, dice });
    if (dmg) damageHero(ctx, h, dmg, def.cause);
    return;
  }
  const dmg = def.damage ?? 0;
  ctx.ev.push({ t: 'trap', hero: h.id, trap: trap.type, damage: dmg });
  // a splashing trap (the glyph) strikes the hero and every hero next to them (Mind save halves arcane glyph damage)
  const struck = def.splash ? s.heroes.filter((o) => onBoard(o) && cheb(o.x, o.y, h.x, h.y) <= 1) : [h];
  for (const o of struck) {
    const taken = trap.type === 'glyph' && mindResist(ctx, o, 'glyph') ? Math.floor(dmg / 2) : dmg;
    if (taken > 0) damageHero(ctx, o, taken, def.cause);
  }
}

// ---------------------------------------------------------------- belt items

function doUse(ctx: Ctx, h: HeroState, item: BeltItem, target?: string, tx?: number, ty?: number): string | null {
  const err = canUse(ctx.s, h, item);
  if (err) return err;
  const aimed = aim(BELT_TARGET[item], beltTargets(ctx.s, h, item), h, ctx.b.w, { target, x: tx, y: ty });
  if ('err' in aimed) return aimed.err;
  h.belt = { ...h.belt, [item]: (h.belt?.[item] ?? 0) - 1 };
  h.turn.acted = true;
  ctx.ev.push({ t: 'use', hero: h.id, item, target: aimed.target, x: tx, y: ty });
  holdingWin(ctx, () => useBeltItem(ctx, h, item, aimed.target, tx, ty));
  return null;
}

function doSkill(ctx: Ctx, h: HeroState): string | null {
  const skill = HEROES[h.cls].skill;
  if (!skill || !canUseSkill(ctx.s, h)) return 'err.acted';
  h.usedSkill = true;
  ctx.ev.push({ t: 'skill', hero: h.id, skill });
  if (skill === 'battle_cry') {
    h.kindled = true;
    h.ward = Math.max(h.ward, 1);
    ctx.ev.push({ t: 'buff', to: h.id, buff: 'kindle', amount: SPELL_NUMBERS.kindleDice });
    ctx.ev.push({ t: 'buff', to: h.id, buff: 'ward', amount: 1 });
  } else if (skill === 'rune_aegis') {
    for (const o of ctx.s.heroes) {
      if (!onBoard(o) || cheb(o.x, o.y, h.x, h.y) > 1) continue;
      o.ward = Math.max(o.ward, 2);
      if (o.webbed !== undefined) delete o.webbed;
      ctx.ev.push({ t: 'buff', to: o.id, buff: 'ward', amount: 2 });
    }
  }
  return null;
}

// ---------------------------------------------------------------- spells

function doCast(ctx: Ctx, h: HeroState, spellId: SpellId, target?: string, tx?: number, ty?: number): string | null {
  const err = canCast(ctx.s, h, spellId);
  if (err) return err;
  const spell = SPELLS[spellId];
  const aimed = aim(spell.target, spellTargets(ctx.s, h, spellId), h, ctx.b.w, { target, x: tx, y: ty });
  if ('err' in aimed) return aimed.err;
  // a delve arcanist's Echo keeps the first spell of the floor
  if (!echoes(h) && !recalls(h)) h.usedSpells.push(spellId);
  h.turn.acted = true;
  ctx.ev.push({ t: 'cast', hero: h.id, spell: spellId, target: aimed.target, x: tx, y: ty });
  holdingWin(ctx, () => castSpell(ctx, h, spell, aimed.target, tx, ty));
  return null;
}

// ---------------------------------------------------------------- search & interact

function doSearchTreasure(ctx: Ctx, h: HeroState) {
  const { s, b } = ctx;
  const room = b.region[h.y * b.w + h.x];
  s.searchedRooms.push(room);
  h.turn.acted = true;
  changeDread(ctx, DREAD.search, 'search');
  if (s.deck.length === 0) s.deck = treasureDeck(s);
  const card = CARDS[s.deck.shift()!];
  if (card.empty) {
    ctx.ev.push({ t: 'empty', hero: h.id });
    return;
  }
  if (card.gear) {
    const gear = cacheGear(ctx, h);
    if (gear) {
      h.equipment = wearFree(h, gear).equipment;
      ctx.ev.push({ t: 'card', hero: h.id, card: card.id, gear });
    } else {
      const gold = foundGold(h, scaleTreasureGold(CACHE_GOLD, ctx.q.order));
      h.gold += gold;
      ctx.ev.push({ t: 'card', hero: h.id, card: card.id, gold });
    }
    return;
  }
  const items: ConsumableId[] = [];
  if (card.draught) items.push('draught');
  if (card.holyWater) items.push('holy_water');
  if (card.item) items.push(card.item);
  const gold = card.gold ? foundGold(h, scaleTreasureGold(card.gold, ctx.q.order)) : card.gold;
  ctx.ev.push({ t: 'card', hero: h.id, card: card.id, gold, damage: card.damage, ...(items.length ? { items } : {}) });
  if (gold) h.gold += gold;
  for (const it of items) addConsumable(h, it);
  if (card.damage) damageHero(ctx, h, card.damage, 'card');
  if (card.wanderer) spawnNear(ctx, ctx.q.wanderer, h.x, h.y, 'card');
}

function doSearchTraps(ctx: Ctx, h: HeroState) {
  const { s, b } = ctx;
  h.turn.acted = true;
  const room = b.region[h.y * b.w + h.x];
  const vis = visibleOf(s);
  const inArea = (x: number, y: number) => {
    if (!inside(b, x, y)) return false;
    const i = y * b.w + x;
    return room > 0 ? b.region[i] === room : b.region[i] === 0 && vis[i] === 1;
  };
  const { traps, secrets } = revealHidden(ctx, inArea);
  ctx.ev.push({ t: 'found', traps, secrets, hero: h.id });
  gainXp(ctx, h.id, secrets * XP.secret, 'secret');
}


/** What using each kind of thing does (`id`: an interactTargets id the hero may use). An error refuses it. */
const INTERACT: Record<InteractKind, (ctx: Ctx, h: HeroState, id: string) => string | null> = {
  chest: (ctx, h, id) => {
    const chest = ctx.s.chests.find((c) => c.id === id)!;
    // a Deep Vaults chest has a kind: a lock, valuables, gear (engine/chests.ts)
    if (chest.kind) return openDelveChest(ctx, h, chest);
    h.turn.acted = true;
    chest.opened = true;
    emptyChest(ctx, h, chest, foundGold(h, chest.gold), chest.trap);
    return null;
  },
  altar: (ctx, h, id) => {
    const prop = ctx.s.props.find((p) => p.id === id)!;
    h.turn.acted = true;
    prop.sealed = true;
    const { sealed, total } = sealProgress(ctx.s);
    ctx.ev.push({ t: 'seal', hero: h.id, id: prop.id, sealed, total });
    changeDread(ctx, DREAD.seal, 'seal');
    fireTriggers(ctx, (w) => w.kind === 'sealed' && w.count === sealed);
    if (ctx.q.objective.kind === 'seal' && sealed === total) win(ctx);
    return null;
  },
  shrine: (ctx, h, id) => {
    // a prayed shrine is marked sealed: it heals, lowers Dread, and restores 1 spent spell or class skill
    const prop = ctx.s.props.find((p) => p.id === id)!;
    h.turn.acted = true;
    prop.sealed = true;
    let restored: SpellId | 'skill' | undefined;
    if (h.usedSpells.length > 0) restored = h.usedSpells.pop();
    else if (h.usedSkill) {
      h.usedSkill = false;
      restored = 'skill';
    }
    ctx.ev.push({ t: 'pray', hero: h.id, id: prop.id, heal: heal(h, ROOM.shrineHeal), ...(restored ? { restored } : {}) });
    changeDread(ctx, DREAD.shrine, 'shrine');
    return null;
  },
  brazier: (ctx, h, id) => {
    h.turn.acted = true;
    kindleBrazier(ctx, h, id);
    if (ctx.s.sidequests) brazierLit(ctx, h, id);
    return null;
  },
  companion: (ctx, h) => {
    const c = ctx.s.companion!;
    h.turn.acted = true;
    const wasFree = c.freed;
    c.freed = true;
    c.leader = h.id;
    ctx.ev.push(wasFree ? { t: 'lead', hero: h.id } : { t: 'free', hero: h.id });
    return null;
  },
  lever: (ctx, h, id) => {
    const { s } = ctx;
    const p = pieceById(s, id)!;
    h.turn.acted = true;
    p.on = !p.on;
    const door = s.doors.find((d) => d.id === p.door);
    ctx.ev.push({ t: 'lever', id: p.id, on: p.on });
    if (door) {
      door.open = p.on;
      ctx.ev.push({ t: 'gate', id: door.id, open: door.open });
    }
    updateVision(ctx);
    return null;
  },
  statue: (ctx, h, id) => {
    const { s, b } = ctx;
    const p = pieceById(s, id)!;
    h.turn.acted = true;
    const to = statueDestination(s, p, h)!;
    p.x = to.x;
    p.y = to.y;
    if (to.filled) {
      p.gone = true;
      ctx.ev.push({ t: 'shove', id: p.id, x: to.x, y: to.y, filled: true });
      setTerrainTiles(ctx, [to.y * b.w + to.x], 'rubble');
    } else {
      ctx.ev.push({ t: 'shove', id: p.id, x: to.x, y: to.y });
    }
    return null;
  },
  chandelier: (ctx, h, id) => {
    const { s, b } = ctx;
    const p = pieceById(s, id)!;
    h.turn.acted = true;
    p.gone = true;
    ctx.ev.push({ t: 'chandelier', id: p.id, x: p.x, y: p.y });
    strikeTiles(ctx, chandelierTiles(s, p).map(([x, y]) => y * b.w + x), PIECE.chandelierDamage, h.id);
    return null;
  },
  runestone: (ctx, h, id) => {
    workSwitch(ctx, h, pieceById(ctx.s, id)!);
    return null;
  },
  sconce: (ctx, h, id) => {
    workSwitch(ctx, h, pieceById(ctx.s, id)!);
    return null;
  },
  bridge: (ctx, h, id) => {
    const { s, b } = ctx;
    const p = pieceById(s, id)!;
    const tiles = p.tiles ?? [];
    const on = (o: { x: number; y: number }) => tiles.includes(o.y * b.w + o.x);
    const comp = s.companion;
    // never with anyone (or the dropped relic) on it: refused, so the hero may still act
    if (s.heroes.some((o) => onBoard(o) && on(o)) || (comp && !comp.escaped && on(comp)) || s.dropped.some(on)) return 'err.onBridge';
    h.turn.acted = true;
    p.gone = true;
    ctx.ev.push({ t: 'cut', id: p.id, tiles: tiles.slice() });
    setTerrainTiles(ctx, tiles, 'chasm');
    s.bones = s.bones.filter((o) => !on(o));
    holdingWin(ctx, () => {
      for (const m of s.monsters) {
        if (!m.alive || !on(m)) continue;
        ctx.ev.push({ t: 'fall', id: m.id });
        slay(ctx, m, h.id, false);
      }
    });
    s.loot = s.loot.filter((l) => !on(l));
    updateVision(ctx);
    return null;
  },
};

/** Opens chest `id` as hero `h` would (the developer tool's "open all chests"; the hero need not stand next to it). */
export const openChestAs = (ctx: Ctx, h: HeroState, id: string) => INTERACT.chest(ctx, h, id);

// ---------------------------------------------------------------- triggers
/** Whether a trigger's condition holds at the start of `round` (`every`: r ≥ from, (r - from) % n === 0). */
export function firesAtRound(w: TriggerWhen, round: number): boolean {
  if (w.kind === 'round') return w.n === round;
  if (w.kind !== 'every' || w.n < 1) return false;
  const from = w.from ?? w.n;
  return round >= from && (round - from) % w.n === 0;
}

/** Fires the quest's triggers that match: a message, rising water, then monsters. Only `every` triggers fire again. */
function fireTriggers(ctx: Ctx, match: (w: TriggerWhen) => boolean) {
  for (const tr of ctx.q.triggers ?? []) {
    const again = tr.when.kind === 'every';
    if ((!again && ctx.s.fired.includes(tr.id)) || !match(tr.when)) continue;
    if (!again) ctx.s.fired.push(tr.id);
    if (tr.message) ctx.ev.push({ t: 'message', key: tr.message });
    if (tr.flood) floodRise(ctx, tr.flood.spread, tr.flood.chill ?? 0);
    if (ctx.s.phase === 'won' || ctx.s.phase === 'lost') return;
    for (const sp of tr.spawn) spawnNear(ctx, sp.type, sp.x, sp.y, 'trigger');
  }
}

// ---------------------------------------------------------------- turn flow

function endHeroTurn(ctx: Ctx, h: HeroState) {
  const { s } = ctx;
  h.turn.done = true;
  h.turn.moveLeft = 0;
  h.veil = false;
  if (!pickNextHero(ctx)) {
    runEnemyPhase(ctx);
    if (s.phase === 'enemies') startRound(ctx);
  }
}

/**
 * After any action: if the active hero has left the board (fell or escaped) and
 * nobody else still has a turn, the foes act now instead of the game stalling.
 */
function settle(ctx: Ctx) {
  const { s } = ctx;
  if (s.phase !== 'heroes' || onBoard(activeHero(s))) return;
  if (pickNextHero(ctx)) return;
  runEnemyPhase(ctx);
  // runEnemyPhase changes the phase (TypeScript still sees the narrowed 'heroes')
  if ((s.phase as GameState['phase']) === 'enemies') startRound(ctx);
}

export function startRound(ctx: Ctx) {
  const { s } = ctx;
  s.round += 1;
  s.phase = 'heroes';
  for (const h of s.heroes) {
    h.turn = { rolled: null, moveLeft: 0, moveBonus: 0, acted: false, done: false, cleave: 0, kills: 0 };
    h.ward = dawnWard(h);
    h.veil = false;
  }
  ctx.ev.push({ t: 'phase', phase: 'heroes', round: s.round });
  for (const c of s.smoke.filter((cl) => cl.until < s.round)) ctx.ev.push({ t: 'smokeFade', x: c.x, y: c.y });
  s.smoke = s.smoke.filter((cl) => cl.until >= s.round);
  // what the Deep Vaults' creatures left on the heroes
  ailRound(ctx);
  findRound(ctx);
  if (s.phase !== 'heroes') return;
  // the collapse goes first: the marked ground falls, the next band cracks
  collapseRound(ctx);
  if (s.phase !== 'heroes') return;
  fireTriggers(ctx, (w) => firesAtRound(w, s.round));
  if (s.phase !== 'heroes') return;
  tideRound(ctx);
  updateVision(ctx);
  // the Deep Vaults: foes not met yet grow with the company's levels (engine/growth.ts)
  matchFoes(ctx);
  const first = s.heroes.find(onBoard);
  if (first) {
    s.active = first.id;
    ctx.ev.push({ t: 'select', hero: first.id });
  }
}

