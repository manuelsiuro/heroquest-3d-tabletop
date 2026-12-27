// What a spell or a belt item does once cast or used (the reducer has checked it may be, and on
// what). One handler per id: a new spell or belt item does not compile until it has one.

import { DREAD } from '../content/dread';
import { XP } from '../content/growth';
import { BELT_NUMBERS } from '../content/items';
import { herbHeal } from '../content/trinkets';
import { SPELL_NUMBERS } from '../content/spells';
import { TERRAIN } from '../content/terrain';
import { cheb, inside } from './board';
import { revealHidden } from './doors';
import { damageMonster, heal, igniteBarrels, resolveAttack, slay } from './combat';
import { gainXp, spellDice, wordsMind } from './growth';
import { heroActor, monsterActor } from './ctx';
import type { Ctx } from './ctx';
import { countBlocks, rollRunes } from './dice';
import { eventful } from './foeWays';
import { leap } from './leap';
import { lineOfSight, passable } from './los';
import { flaskVictims, foesNear, glareVictims, hazardous, heroById, isFree, monsterById, monsterVisible, onBoard, poulticeAllies, terrainOf, terrainRule, visibleOf } from './queries';
import { coalTiles } from './spells';
import { giveMana } from './mana';
import { soak } from './traits/passive';
import { BeltItem, DX, DY, HeroClass, HeroState, MonsterState, SpellDef, SpellId, SpellTarget } from './types';
import { changeDread, setTerrainTiles } from './world';

/** Where a spell or a belt item lands: a foe's or a hero's id, or the tile (x, y). */
interface Aim {
  target?: string;
  x?: number;
  y?: number;
}

/**
 * Checks what a spell or a belt item of target kind `kind` is aimed at against what it may
 * target now (`targets`: ids, or tile indices for a tile). A self one aims at the hero.
 * Returns the target id (undefined for a tile) or an error.
 */
export function aim(kind: SpellTarget, targets: string[], h: HeroState, w: number, a: Aim): { target?: string } | { err: string } {
  if (kind === 'tile') {
    if (a.x === undefined || a.y === undefined) return { err: 'err.noTarget' };
    return targets.includes(String(a.y * w + a.x)) ? { target: a.target } : { err: 'err.badTarget' };
  }
  if (kind === 'self') return { target: h.id };
  return a.target && targets.includes(a.target) ? { target: a.target } : { err: 'err.badTarget' };
}

// ---------------------------------------------------------------- spells

type SpellEffect = (ctx: Ctx, h: HeroState, spell: SpellDef, target: string | undefined, x: number, y: number) => void;

/** A bolt at a foe (its dice; a piercing one ignores some blocks). */
const bolt: SpellEffect = (ctx, h, spell, target) => {
  resolveAttack(ctx, heroActor(h.id), monsterActor(target!), spellDice(h, spell), { spell: spell.id, pierce: spell.pierce });
};

/** The foe is frozen: it skips its next turn. */
export const freeze = (ctx: Ctx, m: MonsterState) => {
  m.frozen = true;
  ctx.ev.push({ t: 'frozen', id: m.id });
};

/** Foe m loses attack or defence dice for good (never its last attack die). */
export const weaken = (ctx: Ctx, m: MonsterState, stat: 'atk' | 'def', n: number) => {
  const down = Math.min(n, m[stat] - (stat === 'atk' ? 1 : 0));
  if (!m.alive || down <= 0) return;
  m[stat] -= down;
  ctx.ev.push({ t: 'findFoe', id: m.id, stat, n: down });
};

/** Drags foe m to a free tile beside hero h. */
export function haul(ctx: Ctx, h: HeroState, m: MonsterState) {
  const { s, b } = ctx;
  const gap = (x: number, y: number) => Math.abs(x - m.x) + Math.abs(y - m.y);
  if (Math.abs(h.x - m.x) + Math.abs(h.y - m.y) <= 1) return;
  const at = [0, 1, 2, 3]
    .filter((d) => passable(b, s.doors, h.x, h.y, d))
    .map((d) => [h.x + DX[d], h.y + DY[d]] as const)
    .filter(([x, y]) => isFree(s, b, x, y) && !hazardous(s, y * b.w + x) && !eventful(ctx, x, y))
    .sort((p, q) => gap(...p) - gap(...q))[0];
  if (!at) return;
  [m.x, m.y] = at;
  ctx.ev.push({ t: 'pushed', id: m.id, x: m.x, y: m.y });
}

/** Whether foe m shakes the spell off: any block on its Mind dice. */
function resists(ctx: Ctx, h: HeroState, m: MonsterState, spell: SpellDef): boolean {
  const dice = rollRunes(ctx.s, wordsMind(h, m));
  if (countBlocks(dice, 'foe') === 0) return false;
  ctx.ev.push({ t: 'resist', id: m.id, spell: spell.id, dice });
  return true;
}

const cure = (ctx: Ctx, a: HeroState, amount: number) => ctx.ev.push({ t: 'heal', to: a.id, amount: heal(a, amount), cause: 'spell' });

/** Heroes on the board whom h sees (h too). */
const inSight = (ctx: Ctx, h: HeroState) => ctx.s.heroes.filter((a) => onBoard(a) && lineOfSight(ctx.b, ctx.s.doors, h.x, h.y, a.x, a.y));

const SPELL_EFFECTS: Record<SpellId, SpellEffect> = {
  cinder_bolt: bolt,
  rime_lance: bolt,
  ember_burst: (ctx, h, spell, _target, tx, ty) => {
    const { s, b } = ctx;
    const r = spell.radius ?? 1;
    const vis = visibleOf(s);
    const hit = s.monsters.filter(
      (m) => monsterVisible(s, vis, m) && Math.abs(m.x - tx) <= r && Math.abs(m.y - ty) <= r && lineOfSight(b, s.doors, tx, ty, m.x, m.y)
    );
    for (const m of hit) resolveAttack(ctx, heroActor(h.id), monsterActor(m.id), spellDice(h, spell), { spell: spell.id });
    igniteBarrels(ctx, tx, ty, r, h.id);
  },
  chain_lightning: (ctx, h, spell, target) => {
    const { s, b } = ctx;
    const first = monsterById(s, target!)!;
    const fx = first.x;
    const fy = first.y;
    resolveAttack(ctx, heroActor(h.id), monsterActor(first.id), spellDice(h, spell), { spell: spell.id });
    if (s.phase !== 'heroes') return;
    const vis = visibleOf(s);
    const jump = s.monsters
      .filter(
        (m) =>
          m.id !== first.id &&
          monsterVisible(s, vis, m) &&
          cheb(m.x, m.y, fx, fy) <= SPELL_NUMBERS.chainJump &&
          lineOfSight(b, s.doors, fx, fy, m.x, m.y)
      )
      .sort((a, c) => dist(a, fx, fy) - dist(c, fx, fy) || a.id.localeCompare(c.id))[0];
    if (jump) resolveAttack(ctx, heroActor(h.id), monsterActor(jump.id), spellDice(h, spell), { spell: spell.id });
  },
  frostbind: (ctx, _h, _spell, target) => freeze(ctx, monsterById(ctx.s, target!)!),
  gale: (ctx, h, _spell, target) => {
    const m = monsterById(ctx.s, target!)!;
    push(ctx, m, h, SPELL_NUMBERS.galePush);
    if (m.alive) freeze(ctx, m);
  },
  kindle: (ctx, _h, _spell, target) => {
    const a = heroById(ctx.s, target as HeroClass);
    a.kindled = true;
    ctx.ev.push({ t: 'buff', to: a.id, buff: 'kindle', amount: SPELL_NUMBERS.kindleDice });
  },
  glacial_ward: (ctx, _h, _spell, target) => {
    const a = heroById(ctx.s, target as HeroClass);
    a.ward = Math.max(a.ward, SPELL_NUMBERS.wardDice);
    ctx.ev.push({ t: 'buff', to: a.id, buff: 'ward', amount: SPELL_NUMBERS.wardDice });
  },
  tailwind: (ctx, _h, _spell, target) => {
    const a = heroById(ctx.s, target as HeroClass);
    if (a.turn.rolled === null && !a.turn.done) a.turn.moveBonus += SPELL_NUMBERS.tailwindSteps;
    else a.turn.moveLeft += SPELL_NUMBERS.tailwindSteps;
    ctx.ev.push({ t: 'buff', to: a.id, buff: 'haste', amount: SPELL_NUMBERS.tailwindSteps });
  },
  mending_bloom: (ctx, _h, spell, target) => cure(ctx, heroById(ctx.s, target as HeroClass), spell.heal!),
  verdant_veil: (ctx, h) => {
    h.veil = true;
    h.ward = Math.max(h.ward, SPELL_NUMBERS.veilWard);
    ctx.ev.push({ t: 'buff', to: h.id, buff: 'veil' });
  },
  renewal: (ctx, h, spell) => {
    for (const a of inSight(ctx, h)) cure(ctx, a, spell.heal!);
  },
  coalfield: (ctx, h, spell, _target, tx, ty) => {
    const { s, b } = ctx;
    const tiles = coalTiles(s, tx, ty, spell.radius!);
    setTerrainTiles(ctx, tiles, 'embers');
    (s.coals ??= []).push({ tiles, until: s.round + SPELL_NUMBERS.coalRounds });
    for (const m of s.monsters.filter((o) => o.alive && tiles.includes(o.y * b.w + o.x))) damageMonster(ctx, m, TERRAIN.embersDamage, 'fire', h.id);
    igniteBarrels(ctx, tx, ty, spell.radius!, h.id);
  },
  rallying_blaze: (ctx, h) => {
    for (const a of inSight(ctx, h)) {
      a.might = Math.max(a.might ?? 0, SPELL_NUMBERS.rallyDice);
      ctx.ev.push({ t: 'buff', to: a.id, buff: 'might', amount: SPELL_NUMBERS.rallyDice });
    }
  },
  frost_wave: (ctx, h, spell) => {
    for (const m of foesNear(ctx.s, h.x, h.y, spell.radius!)) if (!resists(ctx, h, m, spell)) freeze(ctx, m);
  },
  brittle: (ctx, _h, spell, target) => weaken(ctx, monsterById(ctx.s, target!)!, 'def', spell.rend!),
  tempest: (ctx, h, spell) => {
    for (const m of foesNear(ctx.s, h.x, h.y, spell.radius!)) damageMonster(ctx, m, soak(m, spell.hurt!, spell.school, false), 'hazard', h.id);
  },
  stormstep: (ctx, h, _spell, _target, tx, ty) => leap(ctx, h, tx, ty),
  bramble_lash: (ctx, h, spell, target) => {
    haul(ctx, h, monsterById(ctx.s, target!)!);
    bolt(ctx, h, spell, target, 0, 0);
  },
  purify: (ctx, _h, spell, target) => {
    const a = heroById(ctx.s, target as HeroClass);
    delete a.ails;
    delete a.webbed;
    cure(ctx, a, spell.heal!);
  },
};

/** The coals of spells burnt out go cold (at the start of a round). */
export function coolCoals(ctx: Ctx) {
  const { s } = ctx;
  if (!s.coals) return;
  const lit = s.coals.filter((c) => c.until >= s.round);
  const kept = new Set(lit.flatMap((c) => c.tiles));
  const cold = s.coals.flatMap((c) => c.tiles).filter((i) => !kept.has(i) && terrainOf(s, i) === 'embers');
  setTerrainTiles(ctx, cold, null);
  if (lit.length) s.coals = lit;
  else delete s.coals;
}

/** The spell takes effect. A foe may first resist one with a Mind save (any block on its Mind dice). */
export function castSpell(ctx: Ctx, h: HeroState, spell: SpellDef, target: string | undefined, x?: number, y?: number) {
  if (spell.mindSave && spell.target === 'foe' && resists(ctx, h, monsterById(ctx.s, target!)!, spell)) return;
  SPELL_EFFECTS[spell.id](ctx, h, spell, target, x!, y!);
}

const dist = (m: MonsterState, x: number, y: number) => Math.abs(m.x - x) + Math.abs(m.y - y);

/**
 * Push a monster up to n tiles straight away from the hero along the main axis. Pushed into a
 * chasm it falls to its death (the hero's kill); over embers it burns.
 */
export function push(ctx: Ctx, m: MonsterState, by: HeroState, n: number) {
  const { s, b } = ctx;
  const dx = m.x - by.x;
  const dy = m.y - by.y;
  const d = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 1 : 3) : dy >= 0 ? 2 : 0;
  let moved = false;
  let falls = false;
  let burn = 0;
  for (let i = 0; i < n; i++) {
    const nx = m.x + DX[d];
    const ny = m.y + DY[d];
    if (!passable(b, s.doors, m.x, m.y, d)) break;
    const into = ny * b.w + nx;
    const chasm = Boolean(terrainRule(s, into).pit) && b.region[into] >= 0 && !b.solid[into];
    if (!chasm && !isFree(s, b, nx, ny)) break;
    m.x = nx;
    m.y = ny;
    moved = true;
    if (chasm) {
      falls = true;
      break;
    }
    burn += terrainRule(s, into).burns ?? 0;
  }
  if (moved) ctx.ev.push({ t: 'pushed', id: m.id, x: m.x, y: m.y });
  if (falls) {
    ctx.ev.push({ t: 'fall', id: m.id });
    slay(ctx, m, by.id, false);
    return;
  }
  if (burn) damageMonster(ctx, m, burn, 'fire', by.id);
}

// ---------------------------------------------------------------- belt items

type BeltEffect = (ctx: Ctx, h: HeroState, target: string | undefined, x: number, y: number) => void;

const BELT_EFFECTS: Record<BeltItem, BeltEffect> = {
  fire_flask: (ctx, h, _target, x, y) => {
    for (const m of flaskVictims(ctx.s, x, y)) damageMonster(ctx, m, BELT_NUMBERS.flaskDamage, 'fire', h.id);
    igniteBarrels(ctx, x, y, BELT_NUMBERS.flaskRadius, h.id);
  },
  smoke_bomb: (ctx, h) => {
    const r = BELT_NUMBERS.smokeRadius;
    ctx.s.smoke.push({ x: h.x, y: h.y, r, until: ctx.s.round });
    ctx.ev.push({ t: 'smoke', x: h.x, y: h.y, r });
  },
  lantern_oil: (ctx) => changeDread(ctx, DREAD.oil, 'oil'),
  // the scroll's bolt is a cinder bolt (fire) with its own dice
  ember_scroll: (ctx, h, target) => {
    resolveAttack(ctx, heroActor(h.id), monsterActor(target!), BELT_NUMBERS.scrollDice, { spell: 'cinder_bolt' });
  },
  // ---- the rarer items
  poultice: (ctx, h) => {
    for (const a of poulticeAllies(ctx.s, h)) {
      const amount = heal(a, herbHeal(a, BELT_NUMBERS.poulticeHeal));
      if (amount > 0) ctx.ev.push({ t: 'heal', to: a.id, amount, cause: 'item' });
    }
  },
  glare_powder: (ctx, h) => {
    for (const m of glareVictims(ctx.s, h)) freeze(ctx, m);
  },
  warding_salt: (ctx, h) => {
    for (const a of poulticeAllies(ctx.s, h, BELT_NUMBERS.saltReach)) {
      a.ward = Math.max(a.ward, BELT_NUMBERS.saltWard);
      ctx.ev.push({ t: 'buff', to: a.id, buff: 'ward', amount: BELT_NUMBERS.saltWard });
    }
  },
  cave_flare: (ctx, h) => flare(ctx, h),
  snare_net: (ctx, _h, target) => freeze(ctx, monsterById(ctx.s, target!)!),
  bull_tonic: (ctx, h) => {
    h.might = BELT_NUMBERS.tonicDice;
    ctx.ev.push({ t: 'buff', to: h.id, buff: 'might', amount: BELT_NUMBERS.tonicDice });
  },
  mana_vial: (ctx, _h, target) => giveMana(ctx, heroById(ctx.s, target as HeroClass), BELT_NUMBERS.vialMana),
  mana_elixir: (ctx, _h, target) => giveMana(ctx, heroById(ctx.s, target as HeroClass), Infinity),
};

/**
 * A cave flare lights the ground within its reach that the hero can see (in a room, that room's
 * tiles only): it is explored, and what a search there would find is found (engine/doors.ts).
 */
export function flare(ctx: Ctx, h: HeroState) {
  const { s, b } = ctx;
  const r = BELT_NUMBERS.flareReach;
  const room = b.region[h.y * b.w + h.x];
  const lit = new Set<number>();
  for (let y = Math.max(0, h.y - r); y <= Math.min(b.h - 1, h.y + r); y++)
    for (let x = Math.max(0, h.x - r); x <= Math.min(b.w - 1, h.x + r); x++) {
      const i = y * b.w + x;
      if (b.region[i] < 0 || (room > 0 && b.region[i] !== room) || !lineOfSight(b, s.doors, h.x, h.y, x, y)) continue;
      lit.add(i);
      s.explored[i] = 1;
    }
  ctx.ev.push({ t: 'flare', hero: h.id, x: h.x, y: h.y, r });
  const { traps, secrets } = revealHidden(ctx, (x, y) => inside(b, x, y) && lit.has(y * b.w + x));
  if (traps || secrets) ctx.ev.push({ t: 'found', traps, secrets, hero: h.id });
  gainXp(ctx, h.id, secrets * XP.secret, 'secret');
}

/** The belt item takes effect. */
export function useBeltItem(ctx: Ctx, h: HeroState, item: BeltItem, target: string | undefined, x?: number, y?: number) {
  BELT_EFFECTS[item](ctx, h, target, x!, y!);
}
