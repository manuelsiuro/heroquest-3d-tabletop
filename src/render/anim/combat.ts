// Blows, spells and what follows them: attacks with their dice, damage, healing, deaths, casts and their effects on figures.

import type * as THREE from 'three';
import type { Actor, GameEvent, HeroSkillId, MonsterType, WeaponId } from '../../engine/types';
import { countBlocks, countHits } from '../../engine/dice';
import { SPELLS } from '../../content/spells';
import { holdsOn } from '../../engine/guard';
import { heroById, monsterById } from '../../engine/queries';
import { SPELL_FX } from '../fx/spellTable';
import { phaseKey, t } from '../../i18n';
import type { BurstKind, RigAnim } from '../types';
import { findBolt } from './finds';
import { weaponFoleyClass } from './foley';
import { type AnimCtx, type DiceRequest, type Handlers, figureOf, keyOf, TEXT } from './context';

/** What a ranged hero shoots, by weapon (the ranger's built-in bow and any other weapon shoot arrows). */
const WEAPON_SHOT: Partial<Record<WeaponId, 'arrow' | 'bolt'>> = { crossbow: 'bolt' };
/** What a ranged monster shoots, by kind (ash darts unless listed). */
const MONSTER_SHOT: Partial<Record<MonsterType, 'arrow' | 'bolt' | 'ash' | 'hex'>> = { bone_archer: 'arrow', goblin_hexer: 'hex' };

/** Foes who, beaten, sit down instead of falling (by their id in the quest): their own tale says so. */
const YIELDS: ReadonlySet<string> = new Set(['ysolt']);

const SIDE = (a: Actor): 'hero' | 'foe' => (a.kind === 'monster' ? 'foe' : 'hero');

/** What a ranged attacker shoots. */
function shotOf({ sh }: AnimCtx, a: Actor) {
  if (a.kind === 'hero') {
    const weapon = heroById(sh, a.id)?.equipment.weapon;
    return (weapon && WEAPON_SHOT[weapon]) ?? 'arrow';
  }
  const type = a.kind === 'monster' ? monsterById(sh, a.id)?.type : undefined;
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

/** How each class skill looks and sounds. */
const SKILL_SHOWS: Record<HeroSkillId, { anim: RigAnim; sound: string; burst?: BurstKind; shot?: 'arrow'; shake: number }> = {
  battle_cry: { anim: 'cheer', sound: 'battle_cry', burst: 'crit', shake: 0.12 },
  rune_aegis: { anim: 'cast', sound: 'rune_aegis', burst: 'seal', shake: 0.08 },
  pinning_shot: { anim: 'shoot', sound: 'bow', shot: 'arrow', shake: 0.1 },
  // (the step itself is the warp event's)
  ash_step: { anim: 'cast', sound: 'spell_ember', burst: 'ash', shake: 0 },
};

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
    const thrown = e.from.kind === 'hero' && cx.using?.bolt ? cx.using : null;
    if (e.spell === 'chain_lightning' && !thrown) {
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
      const fxDur = world.fx.spell(e.spell, world.chest(from), world.chest(to));
      world.shake(0.08);
      await pause(Math.min(1.1, fxDur * 0.75));
    }
    const foley = weaponFoleyClass(cx.sh, e.from, Boolean(e.ranged));
    if (thrown) {
      // a find's own missile, once the dice have settled
      await showAttackDice(cx, e);
      await findBolt(cx, thrown);
    } else if (!e.spell) {
      if (ft && !e.ranged) world.face(to, ft[0], ft[1]);
      // Wind up visually as dice roll, then unleash swing/shot and impact cleanly as dice resolve
      const isBow = e.from.kind === 'hero' && e.ranged;
      await showAttackDice(cx, e);
      const left = await cx.strike(from, e.ranged ? (isBow ? 'shoot' : 'cast') : 'attack', e.ranged ? 0 : 0.18);
      if (e.ranged) {
        const kind = shotOf(cx, e.from);
        hooks.sound(kind === 'ash' || kind === 'hex' ? 'ash' : kind === 'bolt' ? 'crossbow' : 'bow');
        const flight = world.fx.bolt(kind, world.chest(from), world.chest(to));
        await pause(flight * 0.85);
      } else {
        // the swing is heard as it starts forward, and lands as the weapon arrives
        hooks.sound(`swing_${foley}`);
        await pause(left);
      }
    } else {
      await showAttackDice(cx, e);
    }
    // the blow lands (a lurker struck is in the open)
    cx.mirror(e);
    world.fx.impact(world.chest(to), e.damage > 0);
    if (e.damage > 0) {
      hooks.sound(e.to.kind === 'hero' ? 'hurt' : `hit_${foley}`);
      world.anim(to, 'hit');
      // the weight of it: the harder the blow, the further it drives them back and the longer the beat it lands on
      world.knock(to, from, Math.min(0.26, 0.09 + e.damage * 0.05));
      if (e.damage > 1) world.fx.burst('scuff', world.chest(to));
      world.floatText(world.head(to), `-${e.damage}`, TEXT.damage, e.damage > 1);
      if (e.crit) {
        // a critical: a bright star and rings on the target, a heavier shake and a real freeze
        hooks.sound('crit');
        world.fx.burst('crit', world.chest(to));
        world.floatText(nameAt(to, 1), t('fx.crit'), TEXT.crit, true, { stroke: '#8a1a08', scale: 1.25, dur: 1.8 });
        world.shake(0.2 + e.damage * 0.04);
        if (!o.reducedMotion) world.hitStop(0.12);
      } else {
        world.shake(0.05 + e.damage * 0.03);
        if (!o.reducedMotion && !o.fast) world.hitStop(Math.min(0.09, 0.03 + e.damage * 0.02));
      }
      await pause(o.reducedMotion ? 0.05 : 0.12);
    } else {
      hooks.sound('block');
      // a blow turned jars the shield arm; one that finds nothing is stepped out of
      world.knock(to, from, e.hits ? 0.05 : 0.1, !e.hits);
      world.floatText(world.head(to), e.hits ? t('misc.blocked') : t('misc.miss'), TEXT.blocked);
    }
    await pause(0.35);
  },

  // a hero takes their stance; it shows until it is spent or broken
  guard: async (e, cx) => {
    const { world, hooks, pause } = cx;
    const key = `hero:${e.hero}` as const;
    hooks.sound('guard');
    world.setGuard(key, true);
    world.floatText(world.head(key), t('fx.guard'), TEXT.buff, true);
    await pause(0.45);
  },

  // a foe walks into a hero's guard: the view goes there if it is out of sight, a word over the guard, then their blow
  guardMeets: async (e, cx) => {
    const { world, hooks, pause, sh } = cx;
    const key = `hero:${e.hero}` as const;
    const foe = `monster:${e.id}` as const;
    const at = world.tileOf(foe);
    world.keepInView(foe);
    if (at) world.face(key, at[0], at[1]);
    const h = heroById(sh, e.hero);
    if (!h || !holdsOn(h)) world.setGuard(key, false);
    hooks.sound('guard');
    world.floatText(world.head(key), t(e.ranged ? 'fx.guard.shoots' : e.stops ? 'fx.guard.stopped' : 'fx.guard.meets'), TEXT.buff, true);
    if (e.stops) world.fx.burst('dust', world.chest(foe));
    await pause(0.4);
  },

  damage: async (e, cx) => {
    const { world, hooks, pause } = cx;
    const to = keyOf(e.to);
    cx.mirror(e);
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
      cx.mirror(e);
      killStreak(e.by, e.streak);
      world.remove(key);
      refreshVision();
      return;
    }
    // a skeleton that leaves its bones crumples into a pile instead of burning away
    const mid = who.kind === 'monster' ? who.id : null;
    const bn = mid ? events.find((x, k): x is Extract<GameEvent, { t: 'bones' }> => k > cx.i && x.t === 'bones' && x.id === mid) : undefined;
    if (mid && bn) {
      cx.mirror(e);
      killStreak(e.by, e.streak);
      hooks.sound('bones');
      await world.collapseToBones(key, mid, bn.x, bn.y);
      refreshVision();
      return;
    }
    if (mid && YIELDS.has(mid) && world.has(key)) {
      // no cry, no ash: a long breath, and they sit down
      killStreak(e.by, e.streak);
      cx.mirror(e);
      hooks.sound('stir');
      await world.wait(world.sit(key) * (o.fast ? 0.7 : 1));
      refreshVision();
      return;
    }
    hooks.sound(who.kind === 'hero' ? 'heroDeath' : 'death');
    const dur = world.anim(key, 'death');
    if (who.kind === 'monster') {
      const m = monsterById(sh, who.id);
      // a hero's killing blow: a brief slow-motion beat leaning towards the victim (longer for a boss)
      if (e.by && !o.fast && !o.reducedMotion) world.slowMo(world.chest(key), m?.boss ? 1.1 : 0.5);
      killStreak(e.by, e.streak);
      cx.mirror(e);
      if (m?.boss) world.shake(0.3);
    } else cx.mirror(e);
    world.fx.burst('ash', world.chest(key));
    await world.wait(Math.min(dur, 1.8) * (o.fast ? 0.7 : 1));
    if (who.kind === 'monster') world.remove(key);
    else world.setShown(key, false);
    refreshVision();
  },

  // a hero goes down: they lie there, and the company has a few rounds to reach them
  down: async (e, cx) => {
    const { world, hooks, pause } = cx;
    const key = `hero:${e.hero}` as const;
    hooks.sound('heroDown');
    cx.mirror(e);
    world.setWard(key, false);
    world.setWebbed(key, false);
    world.setDown(key, true);
    world.fx.burst('dust', world.chest(key));
    world.shake(0.2);
    world.floatText(world.head(key), t('fx.down'), TEXT.alert, true, { dur: 2 });
    await pause(1);
    cx.refreshVision();
  },

  raise: async (e, cx) => {
    const { world, hooks, pause } = cx;
    const key = `hero:${e.hero}` as const;
    const at = world.tileOf(key);
    if (e.by) {
      if (at) world.face(`hero:${e.by}`, at[0], at[1]);
      world.anim(`hero:${e.by}`, 'cast');
      await pause(0.35);
    }
    cx.mirror(e);
    hooks.sound('raise');
    world.setDown(key, false);
    if (at && (at[0] !== e.x || at[1] !== e.y)) void world.slide(key, e.x, e.y, 0.3 * cx.speed);
    world.fx.burst('mend', world.chest(key));
    world.floatText(world.head(key), t('fx.raise'), TEXT.heal, true);
    await pause(0.8);
    cx.refreshVision();
  },

  bond: async (e, cx) => {
    const { world, hooks, pause } = cx;
    const key = `hero:${e.hero}`;
    world.fx.burst(e.how === 'ease' ? 'ward' : 'mend', world.chest(`hero:${e.friend}`));
    hooks.sound('buff');
    world.floatText(world.head(key), t(`fx.bond.${e.how}`, { friend: t(`hero.${e.friend}.name`), n: e.n }), TEXT.buff, true, { dur: 1.8 });
    await pause(0.5);
  },

  pinned: async (e, cx) => {
    const { world, pause } = cx;
    const key = `monster:${e.id}` as const;
    world.fx.burst('dust', world.chest(key));
    world.floatText(cx.nameAt(key, 1), t('fx.pinned'), TEXT.web, true);
    await pause(0.35);
  },

  cast: async (e, cx) => {
    const { world, hooks, pause } = cx;
    const caster = `hero:${e.hero}`;
    cx.chainFrom = null;
    const to = spellTo(cx, e);
    const tp = e.target ? world.tileOf(figureOf(e.target)) : e.x != null ? [e.x, e.y!] : null;
    if (tp && e.target !== e.hero) world.face(caster, tp[0], tp[1]);
    const dur = world.anim(caster, 'cast');
    // whose spell this is, and which
    world.floatText(world.head(caster), t(`spell.${e.spell}.name`), TEXT.mana);
    hooks.sound(SPELL_FX[e.spell].sound ?? `spell_${SPELLS[e.spell].school}`);
    await pause(dur * 0.45);
    const fxDur = world.fx.spell(e.spell, world.chest(caster), to);
    // Wait until projectile/effect arrives before triggering impact shake
    const impactWait = Math.min(1.1, fxDur * 0.72);
    await pause(impactWait * 0.6);
    const shake =
      SPELL_FX[e.spell].shake ??
      (e.spell === 'rime_lance' || e.spell === 'gale' ? 0.1 : e.spell === 'frostbind' ? 0.06 : 0);
    if (shake) world.shake(shake);
    await pause(impactWait * 0.4);
  },

  resist: async (e, cx) => {
    const { world, hooks, pause } = cx;
    hooks.sound('resist');
    world.floatText(world.head(`monster:${e.id}`), t('misc.resisted'), TEXT.resisted);
    await pause(0.4);
  },

  mindSave: async (e, cx) => {
    const { world, hooks, pause } = cx;
    hooks.sound('resist');
    world.floatText(world.head(`hero:${e.hero}`), t('misc.mindSaved'), TEXT.buff);
    await pause(0.32);
  },

  skill: async (e, cx) => {
    const { world, hooks, pause } = cx;
    const key = `hero:${e.hero}`;
    const show = SKILL_SHOWS[e.skill];
    if (e.target) {
      const at = world.tileOf(figureOf(e.target));
      if (at) world.face(key, at[0], at[1]);
    }
    const shot = show.shot && e.target ? world.chest(figureOf(e.target)) : null;
    // a shaft is heard as it is let go
    if (shot) await cx.strike(key, show.anim);
    else world.anim(key, show.anim);
    hooks.sound(show.sound);
    if (show.burst) world.fx.burst(show.burst, world.chest(key));
    world.floatText(world.head(key), t(`skill.${e.skill}.name`), TEXT.buff, true);
    if (show.shot && shot) await pause(world.fx.bolt(show.shot, world.chest(key), shot) * 0.85);
    world.shake(show.shake);
    await pause(0.45);
  },

  frozen: async (e, cx) => {
    const { world, hooks, pause } = cx;
    world.setFrozen(`monster:${e.id}`, true);
    hooks.sound('freeze');
    await pause(0.3);
  },

  thaw: (e, cx) => {
    const { world, hooks } = cx;
    hooks.sound('thaw');
    world.setFrozen(`monster:${e.id}`, false);
    world.fx.burst('dust', world.chest(`monster:${e.id}`));
  },

  pushed: async (e, cx) => {
    const { world, speed, refreshVision } = cx;
    cx.mirror(e);
    await world.slide(`monster:${e.id}`, e.x, e.y, 0.35 * speed);
    refreshVision();
  },

  buff: async (e, cx) => {
    const { world, hooks, pause } = cx;
    const key = `hero:${e.to}`;
    hooks.sound('buff');
    if (e.buff === 'ward' || e.buff === 'veil') world.setWard(key, true);
    const label = { kindle: `+${e.amount ?? 0}⚔`, ward: `+${e.amount ?? 0}⛨`, veil: t('misc.veiled'), haste: `+${e.amount ?? 0}`, might: `+${e.amount ?? 0}⚔` }[e.buff];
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
    const key = `monster:${e.id}` as const;
    // the second act: all eyes on the boss, its name, its words
    const at = world.tileOf(key);
    if (at) world.focus(at[0], at[1]);
    hooks.sound('boss');
    world.shake(0.4);
    world.fx.burst('spawn', world.chest(key));
    world.anim(key, 'cast');
    const m = monsterById(cx.next, e.id);
    const name = m && t(m.name ?? `monster.${m.type}`);
    await hooks.banner(t(phaseKey(m?.name, 'misc.bossPhase')), 'danger', name && name.charAt(0).toUpperCase() + name.slice(1));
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

  lastStand: async (e, cx) => {
    const { world, hooks, o, pause, nameAt } = cx;
    const hero = `hero:${e.hero}`;
    hooks.sound('raise');
    world.fx.burst('ember', world.chest(hero));
    world.floatText(nameAt(hero, 1), t('fx.lastStand'), TEXT.sigil, true, { stroke: '#3a1206', scale: 1.2, dur: 1.8 });
    world.shake(0.16);
    if (!o.reducedMotion) world.hitStop(0.12);
    await pause(0.9);
  },
} satisfies Partial<Handlers>;
