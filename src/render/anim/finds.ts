// The finds on the table (engine/finds): one found, worn, handed over or used, a foe
// worn down, a blow turned, a hero who vanishes and appears.

import type * as THREE from 'three';
import { FINDS, type FindId } from '../../content/finds/finds';
import { GRADE_COLOR, gradeOf, greatest } from '../../content/finds/grades';
import { t } from '../../i18n';
import { onBoard } from '../../engine/queries';
import { findLook, missileOf, stepLook, stepReach } from '../fx/findLooks';
import { ITEM_FX } from '../fx/items';
import { TINTS, type TintId } from '../fx/tints';
import type { GameEvent } from '../../engine/types';
import type { ItemFx } from '../types';
import { type AnimCtx, type Handlers, LET_GO, TEXT } from './context';
import { chestOf } from './mirror';

type Power = Extract<GameEvent, { t: 'findPower' }>['power'];
type Using = NonNullable<AnimCtx['using']>;

/** What a worn find's power shows; it plays from the wearer to the foe. */
const POWER_LOOKS: Record<Power, { fx: ItemFx; tint: TintId }> = {
  sear: { fx: 'sear', tint: 'ember' },
  stun: { fx: 'stars', tint: 'gold' },
  spikes: { fx: 'prick', tint: 'steel' },
  leech: { fx: 'sip', tint: 'blood' },
  feast: { fx: 'swirl', tint: 'blood' },
};

/** The find leaves its user's hand and strikes where it is aimed. */
async function throwIt(cx: AnimCtx, u: Using) {
  const { world, hooks } = cx;
  if (!u.target || !world.tileOf(u.target)) return;
  await cx.strike(u.hero, 'attack', LET_GO);
  hooks.sound('swing');
  const from = world.chest(u.hero);
  const to = world.chest(u.target);
  // the flight runs on the board's clock, not shortened in fast mode
  await world.wait(world.throwFind(u.id, from, to, u.look.tint, u.look.returns));
  world.fx.item('thrown', from, to, u.look.tint, { size: u.look.size });
}

/** The missile of a find whose dice have just settled. */
export async function findBolt(cx: AnimCtx, u: Using) {
  const { world, hooks, pause } = cx;
  u.bolt = false;
  if (u.step?.[0] !== 'bolt' || !u.target) return;
  const { fx, sound } = missileOf(u.id, u.step[2]);
  if (fx === 'thrown') return throwIt(cx, u);
  await cx.strike(u.hero, 'cast');
  hooks.sound(sound);
  const dur = world.fx.item(fx, world.chest(u.hero), world.chest(u.target), u.look.tint, { size: u.look.size });
  await pause(Math.min(1.1, dur * 0.75));
  const shake = ITEM_FX[fx].shake;
  if (shake) world.shake(shake);
}

/** A great find comes to light at `at`: its column of light and its chord (nothing for a lesser one). Returns how long to look at it. */
export function greatFind({ world, hooks }: AnimCtx, ids: readonly FindId[], at: THREE.Vector3): number {
  const best = greatest(ids);
  if (!best) return 0;
  const kind = gradeOf(best) === 5 ? 'peerless' : 'renowned';
  hooks.sound(`find_${kind}`);
  return world.fx.burst(kind, at) * 0.6;
}

export const finds = {
  findGain: async (e, cx) => {
    const { world, hooks, pause, nameAt } = cx;
    const hero = `hero:${e.hero}` as const;
    cx.mirror(e);
    // the chest it was in has shone already
    const shown = cx.events.slice(0, cx.i).some((o) => o.t === 'chest' && chestOf(cx.sh, o.id)?.finds?.includes(e.id));
    const great = shown ? 0 : greatFind(cx, [e.id], world.chest(hero));
    if (!great) {
      hooks.sound('gold');
      world.fx.burst(FINDS[e.id].kind === 'rune' ? 'shaft' : 'gold', world.chest(hero));
    }
    const grade = gradeOf(e.id);
    world.floatText(nameAt(hero, 1), t(`item.${e.id}.name`), GRADE_COLOR[grade], true);
    world.floatText(nameAt(hero, 0), t(`grade.${grade}`), GRADE_COLOR[grade]);
    await pause(Math.max(0.5, great));
  },

  findWear: async (e, cx) => {
    cx.hooks.sound('select');
    // one just gained and put on at once has shown its name
    const told = cx.events.slice(0, cx.i).some((o) => o.t === 'findGain' && o.id === e.id);
    if (e.id && !told) cx.world.floatText(cx.nameAt(`hero:${e.hero}`, 0), t(`item.${e.id}.name`), TEXT.gold);
    await cx.pause(0.15);
  },

  findGive: async (e, cx) => {
    cx.hooks.sound('select');
    cx.world.floatText(cx.nameAt(`hero:${e.to}`, 0), t(`item.${e.id}.name`), TEXT.gold);
    await cx.pause(0.15);
  },

  findUse: async (e, cx) => {
    const { world, hooks, pause, nameAt } = cx;
    const hero = `hero:${e.hero}` as const;
    const target = e.target ? (`monster:${e.target}` as const) : null;
    const tile: [number, number] | null = e.x != null && e.y != null ? [e.x, e.y] : null;
    const at = target ? world.tileOf(target) : tile;
    const look = findLook(e.id);
    cx.using = { id: e.id, hero, target, tile, look, step: null, bolt: false };
    if (at) world.face(hero, at[0], at[1]);
    world.floatText(nameAt(hero, 0), t(`item.${e.id}.name`), TEXT.gold);
    if (look.handling === 'throw') {
      const rule = FINDS[e.id];
      // one that attacks flies once its dice have settled
      if (rule.kind === 'use' && rule.use.steps[0][0] === 'bolt') return pause(0.15);
      return throwIt(cx, cx.using);
    }
    const drunk = look.handling === 'drink';
    hooks.sound(drunk ? 'item_drink' : look.handling === 'read' ? 'scroll' : 'item_raise');
    const dur = world.anim(hero, 'cast');
    const held = world.holdFind(e.id, hero, Math.max(0.75, dur) * cx.speed, drunk);
    if (look.size > 1) world.fx.eliteFlare(world.chest(hero), TINTS[look.tint].light);
    await pause(dur * 0.45);
    if (drunk) world.fx.item('swirl', world.chest(hero), world.chest(hero), look.tint, { size: look.size });
    else world.fx.item('jab', held, held, look.tint);
    await pause(drunk ? 0.3 : 0.12);
  },

  findStep: async (e, cx) => {
    const u = cx.using;
    const rule = FINDS[e.id];
    if (!u || rule.kind !== 'use') return;
    const { world, hooks, pause } = cx;
    const step = rule.use.steps[e.i];
    u.step = step;
    u.bolt = step[0] === 'bolt';
    const { fx, on, sound } = stepLook(e.id, step);
    // a draught going down has shown it already
    if (!fx || (fx === 'swirl' && on === 'user' && u.look.handling === 'drink')) return;
    const from = world.chest(u.hero);
    const at =
      on === 'party'
        ? cx.sh.heroes.filter((h) => onBoard(h) && world.has(`hero:${h.id}`)).map((h) => world.chest(`hero:${h.id}`))
        : on === 'foe'
          ? u.target && world.tileOf(u.target) ? [world.chest(u.target)] : []
          : [on === 'tile' && u.tile ? world.chest(u.tile) : from];
    if (!at.length) return;
    if (sound) hooks.sound(sound);
    const o = { reach: Math.max(1, stepReach(step)), size: u.look.size };
    const dur = Math.max(...at.map((p) => world.fx.item(fx, from, p, u.look.tint, o)));
    await pause(dur * 0.8);
    const shake = ITEM_FX[fx].shake;
    if (shake) world.shake(shake);
  },

  findPower: async (e, cx) => {
    const { world, pause } = cx;
    const wearer = world.chest(`hero:${e.hero}`);
    const foe = e.foe && world.tileOf(`monster:${e.foe}`) ? world.chest(`monster:${e.foe}`) : wearer;
    const { fx, tint } = POWER_LOOKS[e.power];
    await pause(world.fx.item(fx, wearer, foe, tint) * 0.6);
  },

  findFoe: async (e, cx) => {
    const key = `monster:${e.id}` as const;
    const { world } = cx;
    if (!world.tileOf(key)) return;
    // the step of a find aimed at this foe has shown it already
    const shown = cx.using?.step?.[0] === (e.stat === 'atk' ? 'weaken' : 'rend');
    if (!shown) world.fx.item(e.stat === 'atk' ? 'curse' : 'sunder', world.chest(key), world.chest(key), cx.using?.look.tint ?? (e.stat === 'atk' ? 'shadow' : 'stone'));
    world.floatText(world.head(key), t(`fx.foe.${e.stat}`, { n: e.n }), TEXT.nothing);
    await cx.pause(0.3);
  },

  findSave: async (e, cx) => {
    const key = `hero:${e.hero}` as const;
    cx.hooks.sound('block');
    if (e.id) cx.world.fx.burst('ward', cx.world.chest(key));
    else cx.world.fx.item('dodge', cx.world.chest(key), cx.world.chest(key), 'pearl');
    cx.world.floatText(cx.nameAt(key, 1), e.id ? t(`item.${e.id}.name`) : t('fx.trait.dodge'), TEXT.gold, Boolean(e.id));
    await cx.pause(0.35);
  },

  // a relic wakes: its light over the hero, a banner with its name, then the word over the hero it woke for
  relicWake: async (e, cx) => {
    const { world, hooks, pause, nameAt } = cx;
    const hero = `hero:${e.hero}` as const;
    hooks.sound('find_peerless');
    world.fx.burst('peerless', world.chest(hero));
    if (!cx.o.reducedMotion) world.anim(hero, 'cheer');
    await pause(0.5);
    await hooks.banner(t('relic.banner', { item: t(`item.${e.id}.name`) }), 'wonder');
    world.floatText(nameAt(hero, 0), t('relic.awake'), TEXT.gold, true);
  },

  warp: async (e, cx) => {
    const { world, hooks, pause, refreshVision } = cx;
    const key = `hero:${e.hero}` as const;
    const tint = cx.using?.look.tint ?? 'violet';
    hooks.sound('item_vanish');
    await pause(world.fx.item('vanish', world.chest(key), world.chest(key), tint));
    cx.mirror(e);
    await world.slide(key, e.x, e.y, 0.12 * cx.speed);
    refreshVision();
    world.fx.item('appear', world.chest(key), world.chest(key), tint);
    await pause(0.2);
  },
} satisfies Partial<Handlers>;
