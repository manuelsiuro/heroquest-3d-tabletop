// The only way a game state changes: step(state, action) → { state, events }.
// Each step works on a deep copy, so earlier states stay valid (undo, replays, tests).

import { DREAD } from '../content/dread';
import { ELITE } from '../content/elites';
import { ROOM } from '../content/events';
import { HEROES } from '../content/heroes';
import { BELT_NUMBERS, DRAUGHT_HEAL, ITEMS } from '../content/items';
import { CRIT_BONUS, DROP_CHANCE, DROP_ITEMS, LOOT } from '../content/loot';
import { MONSTERS } from '../content/monsters';
import { PIECE } from '../content/pieces';
import { SPELLS, SPELL_NUMBERS } from '../content/spells';
import { TERRAIN } from '../content/terrain';
import { CACHE_GOLD, CACHE_POOL, CARDS } from '../content/treasure';
import { TRINKET, foundGold } from '../content/trinkets';
import { Board, inside } from './board';
import { buy, canBuy } from './campaign';
import { countBlocks, countHits, rollRunes } from './dice';
import { lineOfSight, passable } from './los';
import { runEnemyPhase } from './ai';
import {
  activeHero,
  adjacentDoors,
  attackTargets,
  beltTargets,
  boardOfState,
  canAct,
  canCast,
  canUse,
  canDrink,
  chandelierTiles,
  canSearchTraps,
  canSearchTreasure,
  disarmable,
  flaskVictims,
  heroAtk,
  heroById,
  heroDef,
  heroRanged,
  heroSpeed,
  holyWaterTargets,
  interactables,
  isConstruct,
  isFree,
  isUndead,
  meleeTargets,
  monsterAt,
  monsterById,
  monsterVisible,
  moveCost,
  onBoard,
  pieceById,
  pieceTargets,
  questOf,
  rangedTargets,
  reachable,
  setWorking,
  spellTargets,
  statueDestination,
  terrainOf,
  visibleOf,
} from './queries';
import { changeDread, enterRoom, kindleBrazier, setTerrainTiles, tideRound } from './tide';
import { collapseRound, floodRise, startCollapse } from './collapse';
import { computeVisible } from './los';
import { d6, int, next, shuffle } from './rng';
import {
  Action,
  Actor,
  BeltItem,
  ConsumableId,
  DX,
  DY,
  EliteTrait,
  GameEvent,
  GameState,
  HeroClass,
  HeroDamageCause,
  HeroState,
  ItemId,
  MonsterDamageCause,
  MonsterState,
  MonsterType,
  PartyHero,
  PieceState,
  QuestDef,
  SpawnCause,
  SpellId,
  StepResult,
  TRINKETS,
  TriggerWhen,
} from './types';

export interface Ctx {
  s: GameState;
  b: Board;
  q: QuestDef;
  ev: GameEvent[];
}

const heroActor = (id: HeroClass): Actor => ({ kind: 'hero', id });
const monsterActor = (id: string): Actor => ({ kind: 'monster', id });

export function step(state: GameState, action: Action): StepResult {
  if (state.phase === 'won' || state.phase === 'lost') return { state, events: [], error: 'err.over' };
  const s = structuredClone(state);
  const ctx: Ctx = { s, b: boardOfState(s), q: questOf(s), ev: [] };
  setWorking(s, true);
  const err = dispatch(ctx, action);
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
      const die = d6(s);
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
      if (!adjacentDoors(s, h).includes(act.id)) return 'err.doorFar';
      const door = s.doors.find((d) => d.id === act.id)!;
      door.open = true;
      ctx.ev.push({ t: 'door', hero: h.id, id: door.id });
      updateVision(ctx);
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
      if (HEROES[h.cls].runecraft && isConstruct(m)) dice += 1;
      // a kindled blow is fire (a skeleton it fells stays down)
      const fire = h.kindled;
      h.kindled = false;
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
    case 'interact':
      if (!interactables(s, h).includes(act.id)) return 'err.cannotInteract';
      return doInteract(ctx, h, act.id);
    case 'drink': {
      if (!canDrink(s, h)) return h.draughts <= 0 ? 'err.noDraught' : 'err.fullBody';
      h.draughts -= 1;
      const amount = heal(h, DRAUGHT_HEAL);
      ctx.ev.push({ t: 'heal', to: h.id, amount, cause: 'draught' });
      return null;
    }
    case 'holyWater': {
      if (!holyWaterTargets(s, h).includes(act.target)) return 'err.noTarget';
      const m = monsterById(s, act.target)!;
      h.holyWater -= 1;
      h.turn.acted = true;
      ctx.ev.push({ t: 'holyWater', hero: h.id, target: m.id });
      damageMonster(ctx, m, m.boss ? 3 : m.body, 'spell', h.id, true);
      return null;
    }
    case 'use':
      return doUse(ctx, h, act.item, act.target, act.x, act.y);
    case 'end':
      endHeroTurn(ctx, h);
      return null;
  }
}

// ---------------------------------------------------------------- vision

/** Marks what the party sees as explored and wakes monsters that come into view. */
export function updateVision(ctx: Ctx): string[] {
  const { s, b } = ctx;
  const vis = computeVisible(b, s);
  for (let i = 0; i < vis.length; i++) if (vis[i]) s.explored[i] = 1;
  const spotted: string[] = [];
  for (const m of s.monsters) {
    if (!m.aware && monsterVisible(s, vis, m)) {
      m.aware = true;
      spotted.push(m.id);
    }
  }
  if (spotted.length) ctx.ev.push({ t: 'spotted', ids: spotted });
  return spotted;
}

// ---------------------------------------------------------------- movement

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
    const drop = s.dropped.findIndex((d) => d.x === nx && d.y === ny);
    if (drop >= 0 && !h.relic) {
      h.relic = s.dropped[drop].relic;
      s.dropped.splice(drop, 1);
      ctx.ev.push({ t: 'pickup', hero: h.id, relic: h.relic });
    }
    gatherAt(ctx, h, nx, ny);
    if (!shared(nx, ny)) lastFree = { x: nx, y: ny };
    // embers burn whoever walks onto them
    if (terrainOf(s, i) === 'embers') {
      damageHero(ctx, h, TERRAIN.embersDamage, 'fire');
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
  if (h.trinket !== 'owl_lens') return false;
  let traps = 0;
  for (const t of s.traps) {
    if (t.found || t.spent || Math.max(Math.abs(t.x - h.x), Math.abs(t.y - h.y)) > TRINKET.owlRange) continue;
    if (!lineOfSight(b, s.doors, h.x, h.y, t.x, t.y)) continue;
    t.found = true;
    traps++;
  }
  if (traps) ctx.ev.push({ t: 'found', traps, secrets: 0, hero: h.id });
  return traps > 0;
}

/** Lurking ghouls next to the hero burst out and strike at once. Returns true when one did. */
function burstLurkers(ctx: Ctx, h: HeroState): boolean {
  const lurkers = ctx.s.monsters.filter((m) => m.alive && m.lurking && Math.max(Math.abs(m.x - h.x), Math.abs(m.y - h.y)) <= 1);
  for (const m of lurkers) {
    m.lurking = false;
    m.aware = true;
    ctx.ev.push({ t: 'lurk', id: m.id, hero: h.id });
    if (onBoard(h)) resolveAttack(ctx, monsterActor(m.id), heroActor(h.id), m.atk);
  }
  return lurkers.length > 0;
}

function atExit(ctx: Ctx, h: HeroState): boolean {
  const ex = ctx.q.exit;
  return Boolean(ex && ex[0] === h.x && ex[1] === h.y);
}

/** A hero on the exit leaves if that completes the quest (or, in a collapse, to save themselves). */
function tryEscape(ctx: Ctx, h: HeroState): boolean {
  const { s, q } = ctx;
  const o = q.objective;
  const comp = s.companion;
  const ok =
    o.kind === 'escape' ||
    (o.kind === 'retrieve' && h.relic === o.relic) ||
    (o.kind === 'rescue' && comp !== null && comp.freed && comp.leader === h.id) ||
    (o.kind === 'slayEscape' && s.collapse !== null);
  if (!ok) return false;
  h.escaped = true;
  ctx.ev.push({ t: 'escape', who: heroActor(h.id) });
  // fleeing the collapse: won once nobody is left on the board
  if (o.kind === 'slayEscape') {
    if (!s.heroes.some(onBoard)) win(ctx);
    return true;
  }
  if (o.kind === 'rescue' && comp) {
    comp.escaped = true;
    ctx.ev.push({ t: 'escape', who: { kind: 'companion' } });
  }
  win(ctx);
  return true;
}

function springTrap(ctx: Ctx, h: HeroState, trapId: string) {
  const { s } = ctx;
  const trap = s.traps.find((t) => t.id === trapId)!;
  trap.found = true;
  trap.spent = true;
  h.turn.moveLeft = 0;
  changeDread(ctx, DREAD.trap, 'trap');
  if (trap.type === 'pit') {
    ctx.ev.push({ t: 'trap', hero: h.id, trap: 'pit', damage: 1 });
    damageHero(ctx, h, 1, 'trap');
  } else if (trap.type === 'spear') {
    const dice = rollRunes(s, 2);
    const dmg = countHits(dice);
    ctx.ev.push({ t: 'trap', hero: h.id, trap: 'spear', damage: dmg, dice });
    if (dmg) damageHero(ctx, h, dmg, 'trap');
  } else {
    ctx.ev.push({ t: 'trap', hero: h.id, trap: 'glyph', damage: 1 });
    // the glyph burns the hero and every hero next to them
    const near = s.heroes.filter(
      (o) => onBoard(o) && Math.abs(o.x - h.x) <= 1 && Math.abs(o.y - h.y) <= 1
    );
    for (const o of near) damageHero(ctx, o, 1, 'fire');
  }
}

// ---------------------------------------------------------------- combat

interface AttackOpts {
  ranged?: boolean;
  spell?: SpellId;
  /** Ignore this many of the defender's blocks. */
  pierce?: number;
  /** A fiery blow (a kindled hero's): a skeleton it fells does not rise. */
  fire?: boolean;
}

/** Spells (and the ember scroll's bolt) that burn: a skeleton they fell does not rise. */
const FIRE_SPELLS: SpellId[] = ['cinder_bolt', 'ember_burst'];

/** Rolls an attack and applies damage. Returns true when the target died. */
export function resolveAttack(ctx: Ctx, from: Actor, to: Actor, dice: number, opts: AttackOpts = {}): boolean {
  const { s } = ctx;
  const atk = rollRunes(s, dice);
  const hits = countHits(atk);
  let def: ReturnType<typeof rollRunes>;
  let blocks: number;
  if (to.kind === 'hero') {
    const h = heroById(s, to.id);
    def = rollRunes(s, heroDef(h, Boolean(opts.ranged)));
    blocks = countBlocks(def, 'hero');
  } else if (to.kind === 'monster') {
    const m = monsterById(s, to.id)!;
    def = rollRunes(s, m.def);
    blocks = countBlocks(def, 'foe');
  } else {
    return false;
  }
  const attacker = from.kind === 'hero' ? heroById(s, from.id) : undefined;
  const beast = from.kind === 'monster' ? monsterById(s, from.id) : undefined;
  // the cinder ring bites through the guard of the dead
  const ring = attacker?.trinket === 'cinder_ring' && to.kind === 'monster' && isUndead(monsterById(s, to.id)!) ? TRINKET.ringPierce : 0;
  const effective = Math.max(0, blocks - (opts.pierce ?? 0) - ring);
  // a hero's critical: two dice or more, every one a hit — the blow lands whatever the blocks, and harder
  const crit = from.kind === 'hero' && to.kind === 'monster' && dice >= 2 && hits === atk.length;
  let damage = crit ? Math.max(1, hits - effective) + CRIT_BONUS : Math.max(0, hits - effective);
  if (damage > 0 && beast?.elite === 'burning') damage += ELITE.burningDamage;
  // the developer tool's invulnerable heroes take no damage (the dice still roll, so the game plays on the same)
  if (to.kind === 'hero' && s.dev?.invulnerable) damage = 0;
  ctx.ev.push({
    t: 'attack',
    from,
    to,
    ranged: Boolean(opts.ranged),
    spell: opts.spell,
    atk,
    def,
    hits,
    blocks,
    damage,
    ...(crit ? { crit: true } : {}),
  });
  if (to.kind === 'hero') {
    const h = heroById(s, to.id);
    if (damage > 0) damageHero(ctx, h, damage, null);
    // a vampiric elite drinks from the wound
    if (damage > 0 && beast?.elite === 'vampiric' && beast.alive) {
      const amount = Math.min(ELITE.vampiricHeal, beast.maxBody - beast.body);
      if (amount > 0) {
        beast.body += amount;
        ctx.ev.push({ t: 'drain', id: beast.id, amount });
      }
    }
    return !h.alive;
  }
  const m = monsterById(s, to.id)!;
  const fire = Boolean(opts.fire) || (opts.spell !== undefined && FIRE_SPELLS.includes(opts.spell));
  if (damage > 0) damageMonster(ctx, m, damage, null, from.kind === 'hero' ? from.id : undefined, fire);
  return !m.alive;
}

export function damageHero(ctx: Ctx, h: HeroState, amount: number, cause: HeroDamageCause | null) {
  if (!onBoard(h) || amount <= 0 || ctx.s.dev?.invulnerable) return;
  h.body = Math.max(0, h.body - amount);
  if (cause) ctx.ev.push({ t: 'damage', to: heroActor(h.id), amount, cause });
  if (h.body > 0) return;
  // the ward sigil turns the killing blow, once per quest
  if (h.trinket === 'ward_sigil' && !h.sigilUsed) {
    h.sigilUsed = true;
    h.body = TRINKET.sigilBody;
    ctx.ev.push({ t: 'sigil', hero: h.id });
    return;
  }
  h.alive = false;
  ctx.ev.push({ t: 'death', who: heroActor(h.id) });
  if (h.relic) {
    ctx.s.dropped.push({ x: h.x, y: h.y, relic: h.relic });
    ctx.ev.push({ t: 'drop', hero: h.id, relic: h.relic });
    h.relic = undefined;
  }
  const comp = ctx.s.companion;
  if (comp && comp.leader === h.id) comp.leader = null;
  checkLoss(ctx);
  if (ctx.s.phase === 'heroes' && ctx.s.active === h.id) pickNextHero(ctx);
}

/**
 * Damages a monster; `by` is the hero whose blow, spell or item it was (for kill streaks).
 * `final`: a death from it is for good (holy water; fire always is): a skeleton leaves no bones.
 */
export function damageMonster(
  ctx: Ctx,
  m: MonsterState,
  amount: number,
  cause: MonsterDamageCause | null,
  by?: HeroClass,
  final = false
) {
  if (!m.alive || amount <= 0) return;
  m.aware = true;
  m.lurking = false;
  m.body = Math.max(0, m.body - amount);
  if (cause) ctx.ev.push({ t: 'damage', to: monsterActor(m.id), amount, cause });
  if (m.body <= 0) {
    slay(ctx, m, by, true, final || cause === 'fire');
    return;
  }
  // any wound breaks a ritual
  if (m.ritual !== undefined) {
    m.ritual = undefined;
    ctx.ev.push({ t: 'ritual', id: m.id, stage: 'broken' });
  }
  if (m.boss && m.phase === 1 && m.phase2At !== undefined && m.body <= m.phase2At) {
    m.phase = 2;
    m.atk += 1;
    ctx.ev.push({ t: 'bossPhase', id: m.id });
    for (const type of m.phase2Summon ?? []) spawnNear(ctx, type, m.x, m.y, 'boss');
  }
}

/**
 * A monster dies: the death event (with the killer's streak), the killer's trinket, its drop, a
 * boss's trinket offer, a slay objective. A skeleton that has not risen yet, felled by anything
 * but fire or holy water (`final`), leaves its bones instead: it rises next enemy phase.
 */
export function slay(ctx: Ctx, m: MonsterState, by: HeroClass | undefined, drop: boolean, final = true) {
  const { s } = ctx;
  m.alive = false;
  m.ritual = undefined;
  m.frozen = false;
  const killer = by ? heroById(s, by) : undefined;
  if (killer) {
    killer.turn.kills = (killer.turn.kills ?? 0) + 1;
    const streak = killer.turn.kills;
    ctx.ev.push({ t: 'death', who: monsterActor(m.id), by: killer.id, ...(streak >= 2 ? { streak } : {}) });
    if (killer.trinket === 'bloodstone' && onBoard(killer)) {
      const amount = heal(killer, TRINKET.bloodstoneHeal);
      if (amount > 0) ctx.ev.push({ t: 'heal', to: killer.id, amount, cause: 'trinket' });
    }
    if (killer.trinket === 'lantern_shard') changeDread(ctx, TRINKET.shardTide, 'kill');
  } else {
    ctx.ev.push({ t: 'death', who: monsterActor(m.id) });
  }
  if (!final && m.type === 'skeleton' && !m.risen && !m.boss) {
    s.bones.push({ id: m.id, x: m.x, y: m.y });
    ctx.ev.push({ t: 'bones', id: m.id, x: m.x, y: m.y });
    return;
  }
  finalDeath(ctx, m, drop);
  if (m.boss) {
    const living = s.heroes.filter((h) => h.alive);
    const d = (h: HeroState) => Math.abs(h.x - m.x) + Math.abs(h.y - m.y);
    const to = killer?.alive ? killer : living.length ? living.reduce((a, c) => (d(c) < d(a) ? c : a)) : undefined;
    if (to) makeOffer(ctx, to.id, 'boss');
  }
  const o = ctx.q.objective;
  if (o.kind === 'slay' && o.target === m.id) win(ctx);
  if (o.kind === 'slayEscape' && o.target === m.id) startCollapse(ctx);
}

/** What a monster leaves when it is gone for good: an elite lowers the tide; its loot. */
export function finalDeath(ctx: Ctx, m: MonsterState, drop: boolean) {
  if (m.elite) changeDread(ctx, ELITE.tide, 'kill');
  if (drop) rollDrop(ctx, m);
}

/** Offers hero `id` a choice of trinkets they do not wear (replacing an offer still pending). */
export function makeOffer(ctx: Ctx, id: HeroClass, source: 'boss' | 'reliquary') {
  const { s } = ctx;
  const h = heroById(s, id);
  const options = shuffle(s, TRINKETS.filter((t) => t !== h.trinket)).slice(0, TRINKET.offer);
  s.offer = { hero: id, options, source };
  ctx.ev.push({ t: 'offer', hero: id, options: options.slice(), source });
}

export function heal(h: HeroState, amount: number): number {
  const before = h.body;
  h.body = Math.min(h.maxBody, h.body + amount);
  return h.body - before;
}

// ---------------------------------------------------------------- loot

/** Puts a consumable in the hero's pack. */
export function addConsumable(h: PartyHero, item: ConsumableId, n = 1) {
  if (item === 'draught') h.draughts += n;
  else if (item === 'holy_water') h.holyWater += n;
  else if (item === 'trap_kit') h.trapKits += n;
  else h.belt = { ...h.belt, [item]: (h.belt?.[item] ?? 0) + n };
}

/** A slain monster may leave gold and a consumable on its tile (see content/loot.ts). A boss or an elite always does. */
export function rollDrop(ctx: Ctx, m: MonsterState) {
  const { s } = ctx;
  const sure = m.boss || Boolean(m.elite);
  const drops = sure || s.dry >= LOOT.pity || next(s) < DROP_CHANCE[m.type];
  if (!drops) {
    s.dry += 1;
    return;
  }
  s.dry = 0;
  const gold = LOOT.goldPerBody * (m.maxBody + 1) + LOOT.goldStep * int(s, LOOT.goldSteps + 1) + (m.boss ? LOOT.bossGold : 0);
  const items: ConsumableId[] = [];
  if (sure || next(s) < LOOT.itemChance) {
    const total = DROP_ITEMS.reduce((t, [, w]) => t + w, 0);
    let roll = int(s, total);
    for (const [item, w] of DROP_ITEMS) {
      if (roll < w) {
        items.push(item);
        break;
      }
      roll -= w;
    }
  }
  let pile = s.loot.find((l) => l.x === m.x && l.y === m.y);
  if (pile) {
    pile.gold += gold;
    pile.items.push(...items);
  } else {
    pile = { id: `l${s.nextId++}`, x: m.x, y: m.y, gold, items };
    s.loot.push(pile);
  }
  ctx.ev.push({ t: 'loot', id: pile.id, x: pile.x, y: pile.y, gold: pile.gold, items: pile.items.slice(), from: m.id });
  // a blow after the quest was already won (a blast hitting several foes): nothing is left behind
  if (s.phase === 'won') gatherAll(ctx);
}

function takeLoot(ctx: Ctx, h: HeroState, index: number, end: boolean) {
  const pile = ctx.s.loot[index];
  ctx.s.loot.splice(index, 1);
  const gold = foundGold(h, pile.gold);
  h.gold += gold;
  for (const it of pile.items) addConsumable(h, it);
  ctx.ev.push({ t: 'gather', hero: h.id, id: pile.id, gold, items: pile.items, ...(end ? { end: true } : {}) });
}

/** A hero stepping on a loot pile gathers it. */
export function gatherAt(ctx: Ctx, h: HeroState, x: number, y: number) {
  const i = ctx.s.loot.findIndex((l) => l.x === x && l.y === y);
  if (i >= 0) takeLoot(ctx, h, i, false);
}

/** At victory every pile goes to the nearest living hero (an escaped hero counts from where they left). */
function gatherAll(ctx: Ctx) {
  const { s } = ctx;
  const living = s.heroes.filter((h) => h.alive);
  if (!living.length) return;
  while (s.loot.length) {
    const pile = s.loot[0];
    const d = (h: HeroState) => Math.abs(h.x - pile.x) + Math.abs(h.y - pile.y);
    const h = living.reduce((best, o) => (d(o) < d(best) ? o : best));
    takeLoot(ctx, h, 0, true);
  }
}

// ---------------------------------------------------------------- belt items

function doUse(ctx: Ctx, h: HeroState, item: BeltItem, target?: string, tx?: number, ty?: number): string | null {
  const { s, b } = ctx;
  const err = canUse(s, h, item);
  if (err) return err;
  const targets = beltTargets(s, h, item);
  if (item === 'fire_flask') {
    if (tx === undefined || ty === undefined) return 'err.noTarget';
    if (!targets.includes(String(ty * b.w + tx))) return 'err.badTarget';
  } else if (item === 'smoke_bomb' || item === 'lantern_oil') {
    if (!targets.includes(h.id)) return 'err.noTarget';
    target = h.id;
  } else if (!target || !targets.includes(target)) {
    return 'err.badTarget';
  }

  h.belt = { ...h.belt, [item]: (h.belt?.[item] ?? 0) - 1 };
  h.turn.acted = true;
  ctx.ev.push({ t: 'use', hero: h.id, item, target, x: tx, y: ty });

  if (item === 'fire_flask') {
    for (const m of flaskVictims(s, tx!, ty!)) damageMonster(ctx, m, BELT_NUMBERS.flaskDamage, 'fire', h.id);
    igniteBarrels(ctx, tx!, ty!, BELT_NUMBERS.flaskRadius, h.id);
  } else if (item === 'smoke_bomb') {
    const r = BELT_NUMBERS.smokeRadius;
    s.smoke.push({ x: h.x, y: h.y, r, until: s.round });
    ctx.ev.push({ t: 'smoke', x: h.x, y: h.y, r });
  } else if (item === 'lantern_oil') {
    changeDread(ctx, DREAD.oil, 'oil');
  } else {
    resolveAttack(ctx, heroActor(h.id), monsterActor(target!), BELT_NUMBERS.scrollDice, { spell: 'cinder_bolt' });
  }
  return null;
}

// ---------------------------------------------------------------- spells

function doCast(
  ctx: Ctx,
  h: HeroState,
  spellId: SpellId,
  target?: string,
  tx?: number,
  ty?: number
): string | null {
  const { s, b } = ctx;
  const err = canCast(s, h, spellId);
  if (err) return err;
  const spell = SPELLS[spellId];
  const targets = spellTargets(s, h, spellId);
  let tileKey: string | undefined;
  if (spell.target === 'tile') {
    if (tx === undefined || ty === undefined) return 'err.noTarget';
    tileKey = String(ty * b.w + tx);
    if (!targets.includes(tileKey)) return 'err.badTarget';
  } else if (spell.target === 'self') {
    target = h.id;
  } else if (!target || !targets.includes(target)) {
    return 'err.badTarget';
  }

  h.usedSpells.push(spellId);
  h.turn.acted = true;
  ctx.ev.push({ t: 'cast', hero: h.id, spell: spellId, target, x: tx, y: ty });
  const caster = heroActor(h.id);

  switch (spellId) {
    case 'cinder_bolt':
      resolveAttack(ctx, caster, monsterActor(target!), spell.dice!, { spell: spellId });
      break;
    case 'rime_lance':
      resolveAttack(ctx, caster, monsterActor(target!), spell.dice!, { spell: spellId, pierce: 1 });
      break;
    case 'ember_burst': {
      const r = spell.radius ?? 1;
      const vis = visibleOf(s);
      const hit = s.monsters.filter(
        (m) =>
          monsterVisible(s, vis, m) &&
          Math.abs(m.x - tx!) <= r &&
          Math.abs(m.y - ty!) <= r &&
          lineOfSight(b, s.doors, tx!, ty!, m.x, m.y)
      );
      for (const m of hit) resolveAttack(ctx, caster, monsterActor(m.id), spell.dice!, { spell: spellId });
      igniteBarrels(ctx, tx!, ty!, r, h.id);
      break;
    }
    case 'chain_lightning': {
      const first = monsterById(s, target!)!;
      const fx = first.x;
      const fy = first.y;
      resolveAttack(ctx, caster, monsterActor(first.id), spell.dice!, { spell: spellId });
      if (s.phase !== 'heroes') break;
      const vis = visibleOf(s);
      const jump = s.monsters
        .filter(
          (m) =>
            m.id !== first.id &&
            monsterVisible(s, vis, m) &&
            Math.max(Math.abs(m.x - fx), Math.abs(m.y - fy)) <= SPELL_NUMBERS.chainJump &&
            lineOfSight(b, s.doors, fx, fy, m.x, m.y)
        )
        .sort((a, c) => dist(a, fx, fy) - dist(c, fx, fy) || a.id.localeCompare(c.id))[0];
      if (jump) resolveAttack(ctx, caster, monsterActor(jump.id), spell.dice!, { spell: spellId });
      break;
    }
    case 'frostbind':
    case 'gale': {
      const m = monsterById(s, target!)!;
      const save = rollRunes(s, m.mind);
      if (countBlocks(save, 'foe') > 0) {
        ctx.ev.push({ t: 'resist', id: m.id, spell: spellId, dice: save });
        break;
      }
      if (spellId === 'gale') push(ctx, m, h, SPELL_NUMBERS.galePush);
      if (!m.alive) break;
      m.frozen = true;
      ctx.ev.push({ t: 'frozen', id: m.id });
      break;
    }
    case 'kindle': {
      const a = heroById(s, target as HeroClass);
      a.kindled = true;
      ctx.ev.push({ t: 'buff', to: a.id, buff: 'kindle', amount: SPELL_NUMBERS.kindleDice });
      break;
    }
    case 'glacial_ward': {
      const a = heroById(s, target as HeroClass);
      a.ward = Math.max(a.ward, SPELL_NUMBERS.wardDice);
      ctx.ev.push({ t: 'buff', to: a.id, buff: 'ward', amount: SPELL_NUMBERS.wardDice });
      break;
    }
    case 'tailwind': {
      const a = heroById(s, target as HeroClass);
      if (a.turn.rolled === null && !a.turn.done) a.turn.moveBonus += SPELL_NUMBERS.tailwindSteps;
      else a.turn.moveLeft += SPELL_NUMBERS.tailwindSteps;
      ctx.ev.push({ t: 'buff', to: a.id, buff: 'haste', amount: SPELL_NUMBERS.tailwindSteps });
      break;
    }
    case 'mending_bloom': {
      const a = heroById(s, target as HeroClass);
      ctx.ev.push({ t: 'heal', to: a.id, amount: heal(a, spell.heal!), cause: 'spell' });
      break;
    }
    case 'verdant_veil':
      h.veil = true;
      h.ward = Math.max(h.ward, 1);
      ctx.ev.push({ t: 'buff', to: h.id, buff: 'veil' });
      break;
    case 'renewal':
      for (const a of s.heroes) {
        if (!onBoard(a) || !lineOfSight(b, s.doors, h.x, h.y, a.x, a.y)) continue;
        ctx.ev.push({ t: 'heal', to: a.id, amount: heal(a, spell.heal!), cause: 'spell' });
      }
      break;
  }
  return null;
}

const dist = (m: MonsterState, x: number, y: number) => Math.abs(m.x - x) + Math.abs(m.y - y);

/**
 * Push a monster up to n tiles straight away from the hero along the main axis. Pushed into a
 * chasm it falls to its death (the hero's kill); over embers it burns.
 */
function push(ctx: Ctx, m: MonsterState, by: HeroState, n: number) {
  const { s, b } = ctx;
  const dx = m.x - by.x;
  const dy = m.y - by.y;
  const d = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 1 : 3) : dy >= 0 ? 2 : 0;
  let moved = false;
  let falls = false;
  let burns = 0;
  for (let i = 0; i < n; i++) {
    const nx = m.x + DX[d];
    const ny = m.y + DY[d];
    if (!passable(b, s.doors, m.x, m.y, d)) break;
    const into = ny * b.w + nx;
    const chasm = terrainOf(s, into) === 'chasm' && b.region[into] >= 0 && !b.solid[into];
    if (!chasm && !isFree(s, b, nx, ny)) break;
    m.x = nx;
    m.y = ny;
    moved = true;
    if (chasm) {
      falls = true;
      break;
    }
    if (terrainOf(s, into) === 'embers') burns++;
  }
  if (moved) ctx.ev.push({ t: 'pushed', id: m.id, x: m.x, y: m.y });
  if (falls) {
    ctx.ev.push({ t: 'fall', id: m.id });
    slay(ctx, m, by.id, false);
    return;
  }
  if (burns) damageMonster(ctx, m, burns * TERRAIN.embersDamage, 'fire', by.id);
}

// ---------------------------------------------------------------- search & interact

function doSearchTreasure(ctx: Ctx, h: HeroState) {
  const { s, b } = ctx;
  const room = b.region[h.y * b.w + h.x];
  s.searchedRooms.push(room);
  h.turn.acted = true;
  changeDread(ctx, DREAD.search, 'search');
  if (s.deck.length === 0) s.deck = shuffle(s, CARDS.map((_, i) => i));
  const card = CARDS[s.deck.shift()!];
  if (card.empty) {
    ctx.ev.push({ t: 'empty', hero: h.id });
    return;
  }
  if (card.gear) {
    const gear = cacheGear(ctx, h);
    if (gear) {
      equipFound(h, gear);
      ctx.ev.push({ t: 'card', hero: h.id, card: card.id, gear });
    } else {
      const gold = foundGold(h, CACHE_GOLD);
      h.gold += gold;
      ctx.ev.push({ t: 'card', hero: h.id, card: card.id, gold });
    }
    return;
  }
  const items: ConsumableId[] = [];
  if (card.draught) items.push('draught');
  if (card.holyWater) items.push('holy_water');
  if (card.item) items.push(card.item);
  const gold = card.gold ? foundGold(h, card.gold) : card.gold;
  ctx.ev.push({ t: 'card', hero: h.id, card: card.id, gold, damage: card.damage, ...(items.length ? { items } : {}) });
  if (gold) h.gold += gold;
  for (const it of items) addConsumable(h, it);
  if (card.damage) damageHero(ctx, h, card.damage, 'card');
  if (card.wanderer) spawnNear(ctx, ctx.q.wanderer, h.x, h.y, 'card');
}

/** A cache's gear: an item the hero may wear that improves an empty slot or a cheaper weapon, or null. */
function cacheGear(ctx: Ctx, h: HeroState): ItemId | null {
  const e = h.equipment;
  const fits = CACHE_POOL.filter((item) => {
    const def = ITEMS[item];
    if (canBuy({ ...h, gold: 1e9 }, item)) return false;
    // a better blade, or a crossbow only for empty hands (it would take a melee weapon's dice away)
    if (def.slot === 'weapon') return !e.weapon || (!def.ranged && !ITEMS[e.weapon].ranged && ITEMS[e.weapon].price < def.price);
    if (def.slot === 'body') return !e.body;
    if (def.slot === 'helm') return !e.helm;
    if (def.slot === 'shield') return !e.shield;
    return false;
  });
  return fits.length ? fits[int(ctx.s, fits.length)] : null;
}

/** Wears found gear for free, with the Armory's rules. */
function equipFound(h: HeroState, item: ItemId) {
  h.equipment = buy({ ...h, gold: ITEMS[item].price }, item).equipment;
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
  let traps = 0;
  for (const t of s.traps) {
    if (!t.found && !t.spent && inArea(t.x, t.y)) {
      t.found = true;
      traps++;
    }
  }
  let secrets = 0;
  for (const d of s.doors) {
    if (!d.secret || d.found) continue;
    if (inArea(d.x, d.y) || inArea(d.x + DX[d.d], d.y + DY[d.d])) {
      d.found = true;
      secrets++;
    }
  }
  ctx.ev.push({ t: 'found', traps, secrets, hero: h.id });
}

function doInteract(ctx: Ctx, h: HeroState, id: string): string | null {
  const { s } = ctx;
  const piece = pieceById(s, id);
  if (piece) return usePiece(ctx, h, piece);
  h.turn.acted = true;
  if (id === 'companion') {
    const c = s.companion!;
    const wasFree = c.freed;
    c.freed = true;
    c.leader = h.id;
    ctx.ev.push(wasFree ? { t: 'lead', hero: h.id } : { t: 'free', hero: h.id });
    return null;
  }
  const chest = s.chests.find((c) => c.id === id);
  if (chest) {
    chest.opened = true;
    const gold = foundGold(h, chest.gold);
    h.gold += gold;
    for (const it of chest.items) addConsumable(h, it);
    if (chest.relic) h.relic = chest.relic;
    ctx.ev.push({
      t: 'chest',
      hero: h.id,
      id: chest.id,
      gold,
      items: chest.items,
      relic: chest.relic,
      trap: chest.trap,
    });
    if (chest.trap) damageHero(ctx, h, chest.trap, 'chest');
    return null;
  }
  const prop = s.props.find((p) => p.id === id);
  if (prop && prop.type === 'shrine') {
    prop.sealed = true;
    ctx.ev.push({ t: 'pray', hero: h.id, id: prop.id, heal: heal(h, ROOM.shrineHeal) });
    changeDread(ctx, DREAD.shrine, 'shrine');
    return null;
  }
  if (prop) {
    prop.sealed = true;
    // only ward altars count towards the seal objective (shrines are props too)
    const altars = s.props.filter((p) => p.type === 'ward_altar');
    const sealed = altars.filter((p) => p.sealed).length;
    ctx.ev.push({ t: 'seal', hero: h.id, id: prop.id, sealed, total: altars.length });
    changeDread(ctx, DREAD.seal, 'seal');
    fireTriggers(ctx, (w) => w.kind === 'sealed' && w.count === sealed);
    if (ctx.q.objective.kind === 'seal' && sealed === altars.length) win(ctx);
    return null;
  }
  if (/^f\d+$/.test(id)) kindleBrazier(ctx, h, id);
  return null;
}

// ---------------------------------------------------------------- pieces

/** A hero works a lever, a statue, a chandelier or a bridge (their action). */
function usePiece(ctx: Ctx, h: HeroState, p: PieceState): string | null {
  const { s, b } = ctx;
  if (p.type === 'bridge') {
    const tiles = p.tiles ?? [];
    const on = (o: { x: number; y: number }) => tiles.includes(o.y * b.w + o.x);
    const comp = s.companion;
    if (s.heroes.some((o) => onBoard(o) && on(o)) || (comp && !comp.escaped && on(comp)) || s.dropped.some(on)) return 'err.onBridge';
    h.turn.acted = true;
    p.gone = true;
    ctx.ev.push({ t: 'cut', id: p.id, tiles: tiles.slice() });
    setTerrainTiles(ctx, tiles, 'chasm');
    s.bones = s.bones.filter((o) => !on(o));
    for (const m of s.monsters) {
      if (!m.alive || !on(m)) continue;
      ctx.ev.push({ t: 'fall', id: m.id });
      slay(ctx, m, h.id, false);
    }
    s.loot = s.loot.filter((l) => !on(l));
    updateVision(ctx);
    return null;
  }
  h.turn.acted = true;
  if (p.type === 'lever') {
    p.on = !p.on;
    const door = s.doors.find((d) => d.id === p.door);
    ctx.ev.push({ t: 'lever', id: p.id, on: p.on });
    if (door) {
      door.open = p.on;
      ctx.ev.push({ t: 'gate', id: door.id, open: door.open });
    }
    updateVision(ctx);
  } else if (p.type === 'statue') {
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
  } else if (p.type === 'chandelier') {
    p.gone = true;
    ctx.ev.push({ t: 'chandelier', id: p.id, x: p.x, y: p.y });
    for (const [x, y] of chandelierTiles(s, p)) {
      const o = s.heroes.find((hh) => onBoard(hh) && hh.x === x && hh.y === y);
      if (o) damageHero(ctx, o, PIECE.chandelierDamage, 'hazard');
      const m = monsterAt(s, x, y);
      if (m) damageMonster(ctx, m, PIECE.chandelierDamage, 'hazard', h.id);
    }
  }
  return null;
}

/**
 * A barrel blows up: every figure within the blast (not through walls) takes the barrel damage
 * (fire), and other barrels it reaches blow up in turn. `by`: the hero who set it off.
 */
export function explodeBarrel(ctx: Ctx, first: PieceState, by?: HeroClass) {
  const { s, b } = ctx;
  if (first.type !== 'barrel' || first.gone) return;
  const r = PIECE.barrelRadius;
  first.gone = true;
  const queue = [first];
  for (let qi = 0; qi < queue.length; qi++) {
    const p = queue[qi];
    ctx.ev.push({ t: 'explode', id: p.id, x: p.x, y: p.y });
    const near = (o: { x: number; y: number }) =>
      Math.max(Math.abs(o.x - p.x), Math.abs(o.y - p.y)) <= r && lineOfSight(b, s.doors, p.x, p.y, o.x, o.y);
    for (const h of s.heroes.filter((o) => onBoard(o) && near(o))) damageHero(ctx, h, PIECE.barrelDamage, 'fire');
    for (const m of s.monsters.filter((o) => o.alive && near(o))) damageMonster(ctx, m, PIECE.barrelDamage, 'fire', by);
    for (const o of s.pieces) {
      if (o.type !== 'barrel' || o.gone || !near(o)) continue;
      o.gone = true;
      queue.push(o);
    }
  }
}

/** Fire landing on (x, y) sets off every barrel within `r` (not through walls). */
function igniteBarrels(ctx: Ctx, x: number, y: number, r: number, by: HeroClass) {
  const { s, b } = ctx;
  for (const p of s.pieces) {
    if (p.type !== 'barrel' || p.gone) continue;
    if (Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) > r || !lineOfSight(b, s.doors, x, y, p.x, p.y)) continue;
    explodeBarrel(ctx, p, by);
  }
}

// ---------------------------------------------------------------- spawning & triggers

/** Makes a monster an elite: one more Body, and its trait. */
export function applyElite(m: MonsterState, trait: EliteTrait) {
  if (!m.elite) {
    m.body += ELITE.body;
    m.maxBody += ELITE.body;
  } else if (m.elite === 'armoured') {
    m.def -= ELITE.armouredDef;
  }
  m.elite = trait;
  if (trait === 'armoured') m.def += ELITE.armouredDef;
}

/** Puts a new, aware monster on (x, y) (the caller checks the tile is free). */
export function addMonster(ctx: Ctx, type: MonsterType, x: number, y: number, cause: SpawnCause, elite?: EliteTrait): MonsterState {
  const { s } = ctx;
  const def = MONSTERS[type];
  const m: MonsterState = {
    id: `w${s.nextId++}`,
    type,
    x,
    y,
    body: def.body,
    maxBody: def.body,
    atk: def.atk,
    def: def.def,
    mind: def.mind,
    aware: true,
    frozen: false,
    alive: true,
    boss: false,
    phase: 1,
  };
  if (elite) applyElite(m, elite);
  s.monsters.push(m);
  ctx.ev.push({ t: 'spawn', id: m.id, type, cause, ...(elite ? { elite } : {}) });
  return m;
}

/** Places a new, aware monster on the free tile nearest to (x, y). */
export function spawnNear(ctx: Ctx, type: MonsterType, x: number, y: number, cause: SpawnCause): MonsterState | null {
  const { s, b } = ctx;
  const seen = new Set<number>([y * b.w + x]);
  const queue: Array<[number, number]> = [[x, y]];
  for (let qi = 0; qi < queue.length; qi++) {
    const [cx, cy] = queue[qi];
    if (!(cx === x && cy === y && cause !== 'trigger') && isFree(s, b, cx, cy) && terrainOf(s, cy * b.w + cx) !== 'embers') {
      return addMonster(ctx, type, cx, cy, cause);
    }
    for (let d = 0; d < 4; d++) {
      if (!passable(b, s.doors, cx, cy, d)) continue;
      const nx = cx + DX[d];
      const ny = cy + DY[d];
      const k = ny * b.w + nx;
      if (seen.has(k)) continue;
      seen.add(k);
      queue.push([nx, ny]);
    }
  }
  return null;
}

/** Whether a trigger's condition holds at the start of `round` (`every`: r ≥ from, (r - from) % n === 0). */
export function firesAtRound(w: TriggerWhen, round: number): boolean {
  if (w.kind === 'round') return w.n === round;
  if (w.kind !== 'every' || w.n < 1) return false;
  const from = w.from ?? w.n;
  return round >= from && (round - from) % w.n === 0;
}

/** Fires the quest's triggers that match: a message, rising water, then monsters. Only `every` triggers fire again. */
export function fireTriggers(ctx: Ctx, match: (w: TriggerWhen) => boolean) {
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
export function settle(ctx: Ctx) {
  const { s } = ctx;
  if (s.phase !== 'heroes' || onBoard(activeHero(s))) return;
  if (pickNextHero(ctx)) return;
  runEnemyPhase(ctx);
  // runEnemyPhase changes the phase (TypeScript still sees the narrowed 'heroes')
  if ((s.phase as GameState['phase']) === 'enemies') startRound(ctx);
}

/** Selects the next hero who still has a turn. Returns false when none is left. */
function pickNextHero(ctx: Ctx): boolean {
  const { s } = ctx;
  const next = s.heroes.find((o) => onBoard(o) && !o.turn.done);
  if (!next) return false;
  if (next.id !== s.active) {
    s.active = next.id;
    ctx.ev.push({ t: 'select', hero: next.id });
  }
  return true;
}

export function startRound(ctx: Ctx) {
  const { s } = ctx;
  s.round += 1;
  s.phase = 'heroes';
  for (const h of s.heroes) {
    h.turn = { rolled: null, moveLeft: 0, moveBonus: 0, acted: false, done: false, cleave: 0, kills: 0 };
    h.ward = 0;
    h.veil = false;
  }
  ctx.ev.push({ t: 'phase', phase: 'heroes', round: s.round });
  for (const c of s.smoke.filter((cl) => cl.until < s.round)) ctx.ev.push({ t: 'smokeFade', x: c.x, y: c.y });
  s.smoke = s.smoke.filter((cl) => cl.until >= s.round);
  // the collapse goes first: the marked ground falls, the next band cracks
  collapseRound(ctx);
  if (s.phase !== 'heroes') return;
  fireTriggers(ctx, (w) => firesAtRound(w, s.round));
  if (s.phase !== 'heroes') return;
  tideRound(ctx);
  updateVision(ctx);
  const first = s.heroes.find(onBoard);
  if (first) {
    s.active = first.id;
    ctx.ev.push({ t: 'select', hero: first.id });
  }
}

export function win(ctx: Ctx) {
  if (ctx.s.phase === 'won' || ctx.s.phase === 'lost') return;
  ctx.s.phase = 'won';
  gatherAll(ctx);
  ctx.ev.push({ t: 'won' });
}

export function checkLoss(ctx: Ctx) {
  const { s } = ctx;
  if (s.phase === 'won' || s.phase === 'lost') return;
  if (!s.heroes.some(onBoard)) {
    // the last hero on the board fell in the collapse, but others got out: the quest is won
    if (s.collapse && s.heroes.some((h) => h.alive && h.escaped)) {
      win(ctx);
      return;
    }
    s.phase = 'lost';
    ctx.ev.push({ t: 'lost' });
  }
}

