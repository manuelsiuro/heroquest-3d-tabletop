// What a spell or a belt item does once cast or used (the reducer has checked it may be, and on
// what). One handler per id: a new spell or belt item does not compile until it has one.

import { DREAD } from '../content/dread';
import { DELVE_BELT } from '../content/delveLoot';
import { BELT_NUMBERS } from '../content/items';
import { herbHeal } from '../content/trinkets';
import { SPELL_NUMBERS } from '../content/spells';
import { cheb } from './board';
import { damageMonster, heal, igniteBarrels, resolveAttack, slay } from './combat';
import { gainXp, spellDice } from './growth';
import { XP } from '../content/growth';
import { heroActor, monsterActor } from './ctx';
import type { Ctx } from './ctx';
import { countBlocks, rollRunes } from './dice';
import { lineOfSight, passable } from './los';
import { boardOfState, flaskVictims, glareVictims, heroById, isFree, monsterById, monsterVisible, onBoard, poulticeAllies, terrainRule, visibleOf } from './queries';
import { BeltItem, DX, DY, HeroClass, HeroState, MonsterState, SpellDef, SpellId, SpellTarget } from './types';
import { changeDread } from './world';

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
const freeze = (ctx: Ctx, m: MonsterState) => {
  m.frozen = true;
  ctx.ev.push({ t: 'frozen', id: m.id });
};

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
  mending_bloom: (ctx, _h, spell, target) => {
    const a = heroById(ctx.s, target as HeroClass);
    ctx.ev.push({ t: 'heal', to: a.id, amount: heal(a, spell.heal!), cause: 'spell' });
  },
  verdant_veil: (ctx, h) => {
    h.veil = true;
    h.ward = Math.max(h.ward, SPELL_NUMBERS.veilWard);
    ctx.ev.push({ t: 'buff', to: h.id, buff: 'veil' });
  },
  renewal: (ctx, h, spell) => {
    const { s, b } = ctx;
    for (const a of s.heroes) {
      if (!onBoard(a) || !lineOfSight(b, s.doors, h.x, h.y, a.x, a.y)) continue;
      ctx.ev.push({ t: 'heal', to: a.id, amount: heal(a, spell.heal!), cause: 'spell' });
    }
  },
};

/** The spell takes effect. A foe may first resist one with a Mind save (any block on its Mind dice). */
export function castSpell(ctx: Ctx, h: HeroState, spell: SpellDef, target: string | undefined, x?: number, y?: number) {
  if (spell.mindSave) {
    const m = monsterById(ctx.s, target!)!;
    const save = rollRunes(ctx.s, m.mind);
    if (countBlocks(save, 'foe') > 0) {
      ctx.ev.push({ t: 'resist', id: m.id, spell: spell.id, dice: save });
      return;
    }
  }
  SPELL_EFFECTS[spell.id](ctx, h, spell, target, x!, y!);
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
  // ---- the Deep Vaults' items
  poultice: (ctx, h) => {
    for (const a of poulticeAllies(ctx.s, h)) {
      const amount = heal(a, herbHeal(a, DELVE_BELT.poulticeHeal));
      if (amount > 0) ctx.ev.push({ t: 'heal', to: a.id, amount, cause: 'item' });
    }
  },
  glare_powder: (ctx, h) => {
    for (const m of glareVictims(ctx.s, h)) freeze(ctx, m);
  },
  warding_salt: (ctx, h) => {
    for (const a of poulticeAllies(ctx.s, h, DELVE_BELT.saltReach)) {
      a.ward = Math.max(a.ward, DELVE_BELT.saltWard);
      ctx.ev.push({ t: 'buff', to: a.id, buff: 'ward', amount: DELVE_BELT.saltWard });
    }
  },
  cave_flare: (ctx, h) => flare(ctx, h),
  snare_net: (ctx, _h, target) => freeze(ctx, monsterById(ctx.s, target!)!),
  bull_tonic: (ctx, h) => {
    h.might = DELVE_BELT.tonicDice;
    ctx.ev.push({ t: 'buff', to: h.id, buff: 'might', amount: DELVE_BELT.tonicDice });
  },
};

/**
 * A cave flare lights the ground within its reach that the hero can see (in a room, that room's
 * tiles only): it is explored, and hidden traps and secret doors there are found.
 */
function flare(ctx: Ctx, h: HeroState) {
  const { s } = ctx;
  const b = boardOfState(s);
  const r = DELVE_BELT.flareReach;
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
  let traps = 0;
  for (const t of s.traps) {
    if (t.found || t.spent || !lit.has(t.y * b.w + t.x)) continue;
    t.found = true;
    traps++;
  }
  let secrets = 0;
  for (const d of s.doors) {
    if (!d.secret || d.found || !(lit.has(d.y * b.w + d.x) || lit.has((d.y + DY[d.d]) * b.w + d.x + DX[d.d]))) continue;
    d.found = true;
    secrets++;
  }
  if (traps || secrets) ctx.ev.push({ t: 'found', traps, secrets, hero: h.id });
  gainXp(ctx, h.id, secrets * XP.secret, 'secret');
}

/** The belt item takes effect. */
export function useBeltItem(ctx: Ctx, h: HeroState, item: BeltItem, target: string | undefined, x?: number, y?: number) {
  BELT_EFFECTS[item](ctx, h, target, x!, y!);
}
