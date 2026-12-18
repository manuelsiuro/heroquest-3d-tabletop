// Blows, spells and what follows them: attacks with their dice, damage, healing, deaths, casts and their effects on figures.

import type * as THREE from 'three';
import type { Actor, GameEvent, MonsterType, WeaponId } from '../../engine/types';
import { countBlocks, countHits } from '../../engine/dice';
import { SPELLS } from '../../content/spells';
import type { SpellVisual } from '../types';
import { t } from '../../i18n';
import { type AnimCtx, type DiceRequest, type Handlers, figureOf, keyOf, TEXT } from './context';

/** What a ranged hero shoots, by weapon (the ranger's built-in bow and any other weapon shoot arrows). */
const WEAPON_SHOT: Partial<Record<WeaponId, 'arrow' | 'bolt'>> = { crossbow: 'bolt' };
/** What a ranged monster shoots, by kind (ash darts unless listed). */
const MONSTER_SHOT: Partial<Record<MonsterType, 'arrow' | 'bolt' | 'ash'>> = {};

/** Spells that jolt the camera as they land, and how hard. */
const SPELL_SHAKE: Partial<Record<SpellVisual, number>> = { ember_burst: 0.08, cinder_bolt: 0.08, chain_lightning: 0.08 };

const SIDE = (a: Actor): 'hero' | 'foe' => (a.kind === 'monster' ? 'foe' : 'hero');

/** What a ranged attacker shoots. */
function shotOf({ sh }: AnimCtx, a: Actor) {
  if (a.kind === 'hero') {
    const weapon = sh.heroes.find((h) => h.id === a.id)?.equipment.weapon;
    return (weapon && WEAPON_SHOT[weapon]) ?? 'arrow';
  }
  const type = a.kind === 'monster' ? sh.monsters.find((m) => m.id === a.id)?.type : undefined;
  return (type && MONSTER_SHOT[type]) ?? 'ash';
}

function spellTo({ world }: AnimCtx, e: Extract<GameEvent, { t: 'cast' }>): THREE.Vector3 {
  if (e.target) return world.chest(figureOf(e.target));
  if (e.x != null && e.y != null) return world.chest([e.x, e.y]);
  return world.chest(`hero:${e.hero}`);
}

async function showAttackDice({ hooks }: AnimCtx, e: Extract<GameEvent, { t: 'attack' }>) {
  const atkSide = SIDE(e.from);
  const defSide = SIDE(e.to);
  const req: DiceRequest = [
    ...e.atk.map((f) => ({ kind: 'rune' as const, face: f, side: atkSide })),
    ...e.def.map((f) => ({ kind: 'rune' as const, face: f, side: defSide })),
  ];
  const hits: number[] = [];
  const blocks: number[] = [];
  e.atk.forEach((f, i) => countHits([f]) && hits.push(i));
  e.def.forEach((f, i) => countBlocks([f], defSide) && blocks.push(e.atk.length + i));
  // blocks only count up to the number of hits
  await hooks.dice(req, { hits, blocks: blocks.slice(0, Math.max(0, hits.length)), damage: e.damage, crit: e.crit });
}

export const combat = {
  attack: async (e, cx) => {
    const { world, hooks, o, pause, nameAt } = cx;
    const from = keyOf(e.from);
    const to = keyOf(e.to);
    const tt = world.tileOf(to);
    const ft = world.tileOf(from);
    if (e.from.kind === 'monster') {
      cx.lastWounded = e.damage > 0 ? to : null;
      if (world.isElite(from)) world.eliteFlare(from);
    }
    if (tt) world.face(from, tt[0], tt[1]);
    if (e.spell === 'chain_lightning') {
      // the first strike is the cast's own bolt; the jump to the next foe plays here
      if (cx.chainFrom) {
        const flight = world.fx.bolt('lightning', cx.chainFrom, world.chest(to));
        await pause(flight);
      }
      cx.chainFrom = world.chest(to);
    }
    if (e.spell && cx.scrollBolt) {
      // the ember scroll's bolt: no cast event played it
      cx.scrollBolt = false;
      hooks.sound('spell_ember');
      const fxDur = world.fx.spell(e.spell as SpellVisual, world.chest(from), world.chest(to));
      world.shake(0.08);
      await pause(Math.min(1.1, fxDur * 0.75));
    }
    if (!e.spell) {
      if (ft && !e.ranged) world.face(to, ft[0], ft[1]);
      const isBow = e.from.kind === 'hero' && e.ranged;
      const dur = world.anim(from, e.ranged ? (isBow ? 'shoot' : 'cast') : 'attack');
      await pause(dur * 0.55);
      if (e.ranged) {
        const kind = shotOf(cx, e.from);
        hooks.sound(kind === 'ash' ? 'ash' : 'bow');
        const flight = world.fx.bolt(kind, world.chest(from), world.chest(to));
        await pause(flight * 0.9);
      } else hooks.sound('swing');
    }
    await showAttackDice(cx, e);
    world.fx.impact(world.chest(to), e.damage > 0);
    if (e.damage > 0) {
      hooks.sound(e.to.kind === 'hero' ? 'hurt' : 'hit');
      world.anim(to, 'hit');
      world.floatText(world.head(to), `-${e.damage}`, TEXT.damage, e.damage > 1);
      if (e.crit) {
        // a critical: a bright star and rings on the target, a heavier shake and a real freeze
        hooks.sound('crit');
        world.fx.burst('crit', world.chest(to));
        world.floatText(nameAt(to, 1), t('fx.crit'), TEXT.crit, true, { stroke: '#8a1a08', scale: 1.25, dur: 1.8 });
        world.shake(0.2 + e.damage * 0.04);
        if (!o.reducedMotion) world.hitStop(0.12);
      } else world.shake(0.05 + e.damage * 0.03);
      // hit-stop
      await pause(o.reducedMotion ? 0.05 : 0.12);
    } else {
      hooks.sound('block');
      world.floatText(world.head(to), e.hits ? t('misc.blocked') : t('misc.miss'), TEXT.blocked);
    }
    await pause(0.35);
  },

  damage: async (e, cx) => {
    const { world, hooks, pause } = cx;
    const to = keyOf(e.to);
    world.fx.impact(world.chest(to), true);
    world.anim(to, 'hit');
    world.floatText(world.head(to), `-${e.amount}`, TEXT.damage);
    hooks.sound(e.to.kind === 'hero' ? 'hurt' : 'hit');
    // the dungeon itself struck (a cart, a vent, cold water, whispers): a jolt like a trap's
    if (e.cause === 'hazard') world.shake(0.12);
    await pause(0.4);
  },

  heal: async (e, cx) => {
    const { world, hooks, pause, nameAt } = cx;
    if (e.cause === 'trinket') {
      // the bloodstone drinks a kill: a small blood-red glint
      world.fx.burst('bloodglint', world.chest(`hero:${e.to}`));
      world.floatText(nameAt(`hero:${e.to}`, 1), `+${e.amount}`, TEXT.bloodstone);
      hooks.sound('drain');
      await pause(0.35);
      return;
    }
    world.fx.burst(e.cause === 'event' ? 'mend' : 'heal', world.chest(`hero:${e.to}`));
    world.floatText(world.head(`hero:${e.to}`), `+${e.amount}`, TEXT.heal);
    hooks.sound('heal');
    await pause(0.5);
  },

  death: async (e, cx) => {
    const { world, hooks, o, sh, events, refreshVision, killStreak, fallen } = cx;
    const who = e.who;
    const key = keyOf(who);
    if (who.kind === 'monster' && fallen.has(who.id)) {
      // it fell into a chasm: already gone from sight
      const m = sh.monsters.find((mm) => mm.id === who.id);
      if (m) m.alive = false;
      killStreak(e.by, e.streak);
      world.remove(key);
      refreshVision();
      return;
    }
    // a skeleton that leaves its bones crumples into a pile instead of burning away
    const mid = who.kind === 'monster' ? who.id : null;
    const bn = mid ? events.find((x, k): x is Extract<GameEvent, { t: 'bones' }> => k > cx.i && x.t === 'bones' && x.id === mid) : undefined;
    if (mid && bn) {
      const m = sh.monsters.find((mm) => mm.id === mid);
      if (m) m.alive = false;
      killStreak(e.by, e.streak);
      hooks.sound('bones');
      await world.collapseToBones(key, mid, bn.x, bn.y);
      refreshVision();
      return;
    }
    hooks.sound(who.kind === 'hero' ? 'heroDeath' : 'death');
    const dur = world.anim(key, 'death');
    if (who.kind === 'monster') {
      const m = sh.monsters.find((mm) => mm.id === who.id);
      // a hero's killing blow: a brief slow-motion beat leaning towards the victim (longer for a boss)
      if (e.by && !o.fast && !o.reducedMotion) world.slowMo(world.chest(key), m?.boss ? 1.1 : 0.5);
      killStreak(e.by, e.streak);
      if (m) m.alive = false;
      if (m?.boss) world.shake(0.3);
    } else if (who.kind === 'hero') {
      const h = sh.heroes.find((hh) => hh.id === who.id);
      if (h) h.alive = false;
    }
    world.fx.burst('ash', world.chest(key));
    await world.wait(Math.min(dur, 1.8) * (o.fast ? 0.7 : 1));
    if (who.kind === 'monster') world.remove(key);
    else world.setShown(key, false);
    refreshVision();
  },

  cast: async (e, cx) => {
    const { world, hooks, pause } = cx;
    const caster = `hero:${e.hero}`;
    cx.chainFrom = null;
    const to = spellTo(cx, e);
    const tp = e.target ? world.tileOf(figureOf(e.target)) : e.x != null ? [e.x, e.y!] : null;
    if (tp && e.target !== e.hero) world.face(caster, tp[0], tp[1]);
    const dur = world.anim(caster, 'cast');
    hooks.sound(`spell_${SPELLS[e.spell].school}`);
    await pause(dur * 0.5);
    const fxDur = world.fx.spell(e.spell as SpellVisual, world.chest(caster), to);
    const shake = SPELL_SHAKE[e.spell];
    if (shake) world.shake(shake);
    await pause(Math.min(1.1, fxDur * 0.75));
  },

  resist: async (e, cx) => {
    const { world, pause } = cx;
    world.floatText(world.head(`monster:${e.id}`), t('misc.resisted'), TEXT.resisted);
    await pause(0.4);
  },

  frozen: async (e, cx) => {
    const { world, hooks, pause } = cx;
    world.setFrozen(`monster:${e.id}`, true);
    hooks.sound('freeze');
    await pause(0.3);
  },

  thaw: (e, cx) => {
    const { world } = cx;
    world.setFrozen(`monster:${e.id}`, false);
    world.fx.burst('dust', world.chest(`monster:${e.id}`));
  },

  pushed: async (e, cx) => {
    const { world, speed, refreshVision, setPos } = cx;
    setPos({ kind: 'monster', id: e.id }, e.x, e.y);
    await world.slide(`monster:${e.id}`, e.x, e.y, 0.35 * speed);
    refreshVision();
  },

  buff: async (e, cx) => {
    const { world, pause } = cx;
    const key = `hero:${e.to}`;
    if (e.buff === 'ward' || e.buff === 'veil') world.setWard(key, true);
    const label = { kindle: `+${e.amount ?? 0}⚔`, ward: `+${e.amount ?? 0}⛨`, veil: t('misc.veiled'), haste: `+${e.amount ?? 0}` }[e.buff];
    world.floatText(world.head(key), label, TEXT.buff);
    await pause(0.3);
  },

  cleave: async (e, cx) => {
    const { world, hooks, pause } = cx;
    world.floatText(world.head(`hero:${e.hero}`), t('misc.cleave'), TEXT.cleave, true);
    hooks.sound('cleave');
    await pause(0.3);
  },

  bossPhase: async (e, cx) => {
    const { world, hooks } = cx;
    hooks.sound('boss');
    world.shake(0.4);
    world.fx.burst('spawn', world.chest(`monster:${e.id}`));
    world.anim(`monster:${e.id}`, 'cast');
    await hooks.banner(t('misc.bossPhase'), 'danger');
  },

  holyWater: async (e, cx) => {
    const { world, hooks, pause } = cx;
    world.anim(`hero:${e.hero}`, 'cast');
    world.fx.burst('seal', world.chest(`monster:${e.target}`));
    hooks.sound('holy');
    await pause(0.5);
  },

  drain: async (e, cx) => {
    const { world, hooks, pause, nameAt } = cx;
    // a vampiric elite drinks from the wound it dealt
    const key = `monster:${e.id}`;
    const from = cx.lastWounded ?? key;
    hooks.sound('drain');
    const d = world.drain(from, key);
    await pause(d * 0.9);
    world.floatText(nameAt(key, 1), `+${e.amount}`, TEXT.drain);
    await pause(0.25);
  },

  sigil: async (e, cx) => {
    const { world, hooks, o, pause, nameAt } = cx;
    const hero = `hero:${e.hero}`;
    hooks.sound('ward');
    world.fx.burst('ward', world.chest(hero));
    world.floatText(nameAt(hero, 1), t('fx.sigil'), TEXT.sigil, true, { stroke: '#0a1a40', scale: 1.15, dur: 1.8 });
    world.shake(0.12);
    if (!o.reducedMotion) world.hitStop(0.1);
    await pause(0.9);
  },
} satisfies Partial<Handlers>;
