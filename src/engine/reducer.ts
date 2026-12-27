// The only way a game state changes: step(state, action) → { state, events }.
// Each step works on a deep copy, so earlier states stay valid (undo, replays, tests).
// Here: the actions. What the things of a room do is in interact.ts, the turn flow in rounds.ts; the rules
// they share sit below, in combat, spawn, outcome, loot and world (see ctx.ts for the layers).

import { giveFind, shedFind, wearFind } from './finds/carry';
import { countDeeds } from './finds/deeds';
import { blowDice } from './finds/blow';
import { canUseFind, findTargets, useRule } from './finds/targets';
import { useFind } from './finds/use';
import { DREAD } from '../content/dread';
import { HEROES } from '../content/heroes';
import { BELT_TARGET, FREE_BELT, DRAUGHT_HEAL, HOLY_WATER_BOSS_DAMAGE } from '../content/items';
import { SKILL, SKILLS } from '../content/skills';
import { SPELL_NUMBERS, SPELLS } from '../content/spells';
import { CACHE_GOLD, CARDS, scaleTreasureGold } from '../content/treasure';
import { foundGold, herbHeal } from '../content/trinkets';
import { TALENT, XP } from '../content/growth';
import { cheb, inside } from './board';
import { countBonds } from './bonds';
import { takeCache } from './chests';
import { damageHero, damageMonster, explodeBarrel, heal, resolveAttack } from './combat';
import { heroActor, monsterActor, type Ctx } from './ctx';
import { stuckInWeb } from './foeWays';
import { aim, castSpell, useBeltItem } from './effects';
import { fleetfoot, gainXp, grow, hasTalent, needsKit } from './growth';
import { cloneState } from './clone';
import { meetSeen } from './echoes';
import { bashDoor, revealHidden, unlockDoor } from './doors';
import { leap } from './leap';
import { payMana } from './mana';
import { holdingWin, win } from './outcome';
import { skillTargets } from './skills';
import { travelLeg } from './travel';
import { walk } from './walk';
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
  canUse,
  canUseSkill,
  canDrink,
  canSearchTraps,
  canSearchTreasure,
  disarmable,
  doorBlock,
  heroById,
  holyWaterTargets,
  interactTargets,
  meleeTargets,
  monsterById,
  onBoard,
  pieceById,
  pieceTargets,
  questOf,
  rangedTargets,
  reachable,
  setWorking,
  visibleOf,
} from './queries';
import { heroSpeed } from './stats';
import { canCast, spellTargets } from './spells';
import { d6 } from './rng';
import { spawnNear } from './spawn';
import { treasureDeck } from './state';
import { buyFrom, sellTo } from './trade';
import { talkTo } from './talk';
import { Action, BeltItem, ConsumableId, GameState, HeroClass, HeroSkillId, HeroState, SpellId, StepResult, TrinketId } from './types';
import { changeDread, updateVision } from './world';
import { endHeroTurn, endRound, settle } from './rounds';
import { INTERACT } from './interact';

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
  if (!err) {
    settle(ctx);
    countDeeds(ctx);
    if (s.echoes) meetSeen(ctx);
    countBonds(ctx);
  }
  setWorking(s, false);
  if (err) return { state, events: [], error: err };
  return { state: s, events: ctx.ev };
}

function dispatch(ctx: Ctx, act: Action): string | null {
  const { s } = ctx;
  if (s.phase !== 'heroes') return 'err.notYourTurn';
  const h = activeHero(s);

  switch (act.a) {
    case 'pick':
      return doPick(ctx, act.trinket);
    case 'wearFind':
      return wearFind(ctx, act.hero, act.find);
    case 'shedFind':
      return shedFind(ctx, act.hero, act.slot);
    case 'giveFind':
      return giveFind(ctx, act.hero, act.to, act.find);
    case 'buy':
      return buyFrom(ctx, act.hero, act.trader, act.offer);
    case 'sell':
      return sellTo(ctx, act.hero, act.trader, act.goods);
    case 'talk':
      return talkTo(ctx, act.hero, act.folk, act.node, act.reply);
    case 'depart':
      if (!ctx.q.peaceful) return 'err.notYourTurn';
      win(ctx);
      return null;
    case 'useFind':
      return doUseFind(ctx, h, act);
    case 'grow':
      return grow(ctx, act.hero, act.gain);
    case 'select': {
      const t = heroById(s, act.hero);
      if (!t || !onBoard(t) || t.turn.done) return 'err.cannotSelect';
      s.active = t.id;
      ctx.ev.push({ t: 'select', hero: t.id });
      return null;
    }
    case 'roll':
      return doRoll(ctx, h);
    case 'move':
      return doMove(ctx, h, act.x, act.y);
    case 'travel':
      return doTravel(ctx, act.hero, act.x, act.y);
    case 'door':
      return doDoor(ctx, h, act.id);
    case 'bash': {
      const door = s.doors.find((d) => d.id === act.id);
      if (!door || !bashTargets(s, h).includes(door.id)) return !canAct(s, h) ? 'err.acted' : door?.rune ? 'err.sealed' : 'err.noBash';
      bashDoor(ctx, h, door);
      return null;
    }
    case 'attack':
      return doAttack(ctx, h, act.target);
    case 'cast':
      return doCast(ctx, h, act.spell, act.target, act.x, act.y);
    case 'skill':
      return doSkill(ctx, h, act.target, act.x, act.y);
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
    case 'disarm':
      return doDisarm(ctx, h, act.trap);
    case 'interact': {
      const target = interactTargets(s, h).find((t) => t.id === act.id);
      if (!target) return 'err.cannotInteract';
      return INTERACT[target.kind](ctx, h, target.id);
    }
    case 'drink':
      return doDrink(ctx, h);
    case 'holyWater':
      return doHolyWater(ctx, h, act.target);
    case 'use':
      return doUse(ctx, h, act.item, act.target, act.x, act.y);
    case 'end':
      endHeroTurn(ctx, h);
      return null;
  }
}

// ---------------------------------------------------------------- movement and doors

function doRoll(ctx: Ctx, h: HeroState): string | null {
  const { s } = ctx;
  if (!onBoard(h) || h.turn.done) return 'err.cannotSelect';
  if (h.turn.rolled !== null) return 'err.rolled';
  // caught in a gloom weaver's web: no movement this turn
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

function doMove(ctx: Ctx, h: HeroState, x: number, y: number): string | null {
  if (h.turn.rolled === null) return 'err.rollFirst';
  if (h.turn.moveLeft <= 0) return 'err.noSteps';
  const path = reachable(ctx.s, h.id).get(y * ctx.b.w + x);
  if (!path) return 'err.unreachable';
  walk(ctx, h, path);
  return null;
}

function doDoor(ctx: Ctx, h: HeroState, id: string): string | null {
  const { s } = ctx;
  if (s.doors.some((d) => d.id === id && d.portcullis)) return 'err.gate';
  // the Deep Vaults' doors: locked without its key, stuck, or sealed
  const at = s.doors.find((d) => d.id === id && !d.open && atDoor(d, h) && !(d.secret && !d.found));
  const blocked = at ? doorBlock(at, h) : null;
  if (blocked) return blocked;
  if (!adjacentDoors(s, h).includes(id)) return 'err.doorFar';
  const door = s.doors.find((d) => d.id === id)!;
  unlockDoor(ctx, h, door);
  door.open = true;
  ctx.ev.push({ t: 'door', hero: h.id, id: door.id });
  updateVision(ctx);
  return null;
}

/** One leg of the company's journey behind hero `who` (engine/travel.ts); a leg that falls short is a whole round. */
function doTravel(ctx: Ctx, who: HeroClass, x: number, y: number): string | null {
  const { s } = ctx;
  const leg = travelLeg(ctx, who, y * ctx.b.w + x);
  if (typeof leg === 'object') return leg.err;
  if (leg !== 'onward') return null;
  for (const h of s.heroes) {
    h.turn.done = true;
    h.turn.moveLeft = 0;
  }
  endRound(ctx);
  // the same hero goes on in front
  if (s.phase === 'heroes' && s.active !== who && onBoard(heroById(s, who))) {
    s.active = who;
    ctx.ev.push({ t: 'select', hero: who });
  }
  return null;
}

// ---------------------------------------------------------------- blows

function doAttack(ctx: Ctx, h: HeroState, target: string): string | null {
  const { s } = ctx;
  const piece = pieceById(s, target);
  if (piece) {
    if (!pieceTargets(s, h).includes(piece.id)) return canAct(s, h) ? 'err.badTarget' : 'err.acted';
    h.kindled = false;
    h.turn.acted = true;
    explodeBarrel(ctx, piece, h.id);
    return null;
  }
  const m = monsterById(s, target);
  if (!m) return 'err.noTarget';
  const melee = meleeTargets(s, h).some((t) => t.id === m.id);
  const ranged = !melee && rangedTargets(s, h).some((t) => t.id === m.id);
  if (!melee && !ranged) return attackTargets(s, h).length ? 'err.badTarget' : 'err.noTarget';
  const usingCleave = h.turn.acted && h.turn.cleave === 1;
  const dice = blowDice(s, h, m, ranged);
  // a kindled blow is fire (a skeleton it fells stays down)
  const fire = h.kindled;
  h.kindled = false;
  // a bull tonic's strength goes into this one blow
  if (h.might) delete h.might;
  h.turn.acted = true;
  if (usingCleave) h.turn.cleave = 2;
  const killed = resolveAttack(ctx, heroActor(h.id), monsterActor(m.id), dice, { ranged, fire });
  // once a turn; a Reaping sellsword's never stop
  const again = ranged ? hasTalent(h, 'second_arrow') : HEROES[h.cls].cleave;
  if (killed && again && (h.turn.cleave === 0 || (!ranged && hasTalent(h, 'reaping'))) && s.phase === 'heroes') {
    h.turn.cleave = 1;
    ctx.ev.push({ t: 'cleave', hero: h.id });
    if (attackTargets(s, h).length === 0) h.turn.cleave = 2;
  }
  return null;
}

// ---------------------------------------------------------------- what a hero carries

/** Takes one of the trinkets offered, or none. */
function doPick(ctx: Ctx, trinket: TrinketId | null): string | null {
  const { s } = ctx;
  const o = s.offer;
  if (!o) return 'err.noOffer';
  if (trinket !== null && !o.options.includes(trinket)) return 'err.badTarget';
  const t = heroById(s, o.hero);
  if (trinket) t.trinket = trinket;
  s.offer = null;
  ctx.ev.push({ t: 'pick', hero: t.id, trinket });
  return null;
}

function doHolyWater(ctx: Ctx, h: HeroState, target: string): string | null {
  const { s } = ctx;
  if (!holyWaterTargets(s, h).includes(target)) return 'err.noTarget';
  const m = monsterById(s, target)!;
  h.holyWater -= 1;
  h.turn.acted = true;
  ctx.ev.push({ t: 'holyWater', hero: h.id, target: m.id });
  damageMonster(ctx, m, m.boss ? HOLY_WATER_BOSS_DAMAGE : m.body, 'spell', h.id, true);
  return null;
}

function doDrink(ctx: Ctx, h: HeroState): string | null {
  const { s } = ctx;
  if (!canDrink(s, h)) return h.draughts <= 0 ? 'err.noDraught' : 'err.fullBody';
  h.draughts -= 1;
  const amount = heal(h, herbHeal(h, DRAUGHT_HEAL));
  // a draught washes poison out
  if (h.ails?.poison) delete h.ails.poison;
  ctx.ev.push({ t: 'heal', to: h.id, amount, cause: 'draught' });
  return null;
}

function doUseFind(ctx: Ctx, h: HeroState, act: Extract<Action, { a: 'useFind' }>): string | null {
  const { s } = ctx;
  const e = canUseFind(s, h, act.find);
  if (e) return e;
  const aimed = aim(useRule(act.find)!.aim, findTargets(s, h, act.find), h, ctx.b.w, act);
  if ('err' in aimed) return aimed.err;
  holdingWin(ctx, () => useFind(ctx, h, act.find, aimed.target, act.x, act.y));
  return null;
}

function doUse(ctx: Ctx, h: HeroState, item: BeltItem, target?: string, tx?: number, ty?: number): string | null {
  const err = canUse(ctx.s, h, item);
  if (err) return err;
  const aimed = aim(BELT_TARGET[item], beltTargets(ctx.s, h, item), h, ctx.b.w, { target, x: tx, y: ty });
  if ('err' in aimed) return aimed.err;
  h.belt = { ...h.belt, [item]: (h.belt[item] ?? 0) - 1 };
  if (!FREE_BELT.has(item)) h.turn.acted = true;
  ctx.ev.push({ t: 'use', hero: h.id, item, target: aimed.target, x: tx, y: ty });
  holdingWin(ctx, () => useBeltItem(ctx, h, item, aimed.target, tx, ty));
  return null;
}

// ---------------------------------------------------------------- class skills

function doSkill(ctx: Ctx, h: HeroState, target?: string, x?: number, y?: number): string | null {
  const { s } = ctx;
  const skill = HEROES[h.cls].skill;
  if (!canUseSkill(s, h)) return 'err.acted';
  const aimed = aim(SKILLS[skill].target, skillTargets(s, h), h, ctx.b.w, { target, x, y });
  if ('err' in aimed) return aimed.err;
  h.usedSkill = true;
  if (hasTalent(h, 'ash_walker')) h.skillBack = s.round + TALENT.walkRounds;
  ctx.ev.push({ t: 'skill', hero: h.id, skill, ...(SKILLS[skill].target === 'foe' ? { target: aimed.target } : {}) });
  holdingWin(ctx, () => SKILL_DOES[skill](ctx, h, aimed.target, x!, y!));
  return null;
}

const warded = (ctx: Ctx, o: HeroState, n: number) => {
  o.ward = Math.max(o.ward, n);
  ctx.ev.push({ t: 'buff', to: o.id, buff: 'ward', amount: n });
};

const SKILL_DOES: Record<HeroSkillId, (ctx: Ctx, h: HeroState, target: string | undefined, x: number, y: number) => void> = {
  battle_cry: (ctx, h) => {
    h.kindled = true;
    ctx.ev.push({ t: 'buff', to: h.id, buff: 'kindle', amount: SPELL_NUMBERS.kindleDice });
    warded(ctx, h, SKILL.cryWard);
    if (!hasTalent(h, 'vanguard')) return;
    for (const o of ctx.s.heroes) {
      if (o === h || !onBoard(o) || cheb(o.x, o.y, h.x, h.y) > 1) continue;
      o.kindled = true;
      ctx.ev.push({ t: 'buff', to: o.id, buff: 'kindle', amount: SPELL_NUMBERS.kindleDice });
      warded(ctx, o, TALENT.vanguardWard);
    }
  },
  rune_aegis: (ctx, h) => {
    const reach = hasTalent(h, 'wide_aegis') ? TALENT.aegisReach : 1;
    for (const o of ctx.s.heroes) {
      if (!onBoard(o) || cheb(o.x, o.y, h.x, h.y) > reach) continue;
      if (o.webbed !== undefined) delete o.webbed;
      warded(ctx, o, SKILL.aegisWard);
    }
  },
  pinning_shot: (ctx, h, target) => {
    const m = monsterById(ctx.s, target!)!;
    m.pinned = ctx.s.round + SKILL.pinRounds - 1;
    ctx.ev.push({ t: 'pinned', id: m.id });
    damageMonster(ctx, m, SKILL.pinDamage + (hasTalent(h, 'barbed_shot') ? TALENT.barbDamage : 0), 'hazard', h.id);
  },
  ash_step: (ctx, h, _target, x, y) => {
    const left = hasTalent(h, 'cinder_step') ? ctx.s.monsters.filter((m) => m.alive && !m.lurking && cheb(m.x, m.y, h.x, h.y) <= 1) : [];
    leap(ctx, h, x, y);
    warded(ctx, h, SKILL.stepWard);
    for (const m of left) damageMonster(ctx, m, TALENT.cinderDamage, 'fire', h.id);
  },
};

// ---------------------------------------------------------------- spells

function doCast(ctx: Ctx, h: HeroState, spellId: SpellId, target?: string, tx?: number, ty?: number): string | null {
  const err = canCast(ctx.s, h, spellId);
  if (err) return err;
  const spell = SPELLS[spellId];
  const aimed = aim(spell.target, spellTargets(ctx.s, h, spellId), h, ctx.b.w, { target, x: tx, y: ty });
  if ('err' in aimed) return aimed.err;
  payMana(h, spellId);
  h.turn.acted = true;
  ctx.ev.push({ t: 'cast', hero: h.id, spell: spellId, target: aimed.target, x: tx, y: ty });
  holdingWin(ctx, () => castSpell(ctx, h, spell, aimed.target, tx, ty));
  return null;
}

// ---------------------------------------------------------------- searches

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
    const cache = takeCache(ctx, h);
    if (cache) {
      h.gold += cache.gold;
      ctx.ev.push({ t: 'card', hero: h.id, card: card.id, gear: cache.gear, ...(cache.gold ? { gold: cache.gold } : {}) });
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
  if (card.wanderer) spawnNear(ctx, ctx.s.wanderer, h.x, h.y, 'card');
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

function doDisarm(ctx: Ctx, h: HeroState, trap: string): string | null {
  const { s } = ctx;
  if (!disarmable(s, h).includes(trap)) return 'err.cannotDisarm';
  const t = s.traps.find((tt) => tt.id === trap)!;
  const kit = needsKit(h);
  if (kit) h.trapKits -= 1;
  t.spent = true;
  h.turn.acted = true;
  ctx.ev.push({ t: 'disarm', hero: h.id, trap: t.id, kit });
  return null;
}
