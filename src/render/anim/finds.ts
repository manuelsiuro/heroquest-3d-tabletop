// The Deep Vaults' finds on the table (engine/finds): one found, worn, handed over or used, a foe
// worn down, a blow turned, a hero who vanishes and appears.

import { FINDS } from '../../content/finds/finds';
import { t } from '../../i18n';
import { type Handlers, TEXT } from './context';

export const finds = {
  findGain: async (e, cx) => {
    const { world, hooks, pause, nameAt } = cx;
    const hero = `hero:${e.hero}` as const;
    cx.mirror(e);
    hooks.sound('gold');
    world.fx.burst(FINDS[e.id].kind === 'rune' ? 'shaft' : 'gold', world.chest(hero));
    world.floatText(nameAt(hero, 1), t(`item.${e.id}.name`), TEXT.gold, true);
    await pause(0.5);
  },

  findWear: async (e, cx) => {
    cx.hooks.sound('select');
    if (e.id) cx.world.floatText(cx.nameAt(`hero:${e.hero}`, 0), t(`item.${e.id}.name`), TEXT.gold);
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
    const rule = FINDS[e.id];
    const at = e.target ? world.tileOf(`monster:${e.target}`) : e.x != null && e.y != null ? ([e.x, e.y] as const) : null;
    if (at) world.face(hero, at[0], at[1]);
    world.floatText(nameAt(hero, 0), t(`item.${e.id}.name`), TEXT.gold);
    // a missile is thrown, the rest is drunk, read or raised
    const thrown = rule.kind === 'use' && rule.use.aim === 'foe' && rule.use.steps[0][0] === 'bolt' && rule.use.steps[0][2] === null;
    hooks.sound(thrown ? 'swing' : at ? 'scroll' : 'kindle');
    await pause(world.anim(hero, thrown ? 'attack' : 'cast') * 0.5);
  },

  findFoe: async (e, cx) => {
    const key = `monster:${e.id}` as const;
    if (!cx.world.tileOf(key)) return;
    cx.world.fx.burst('mist', cx.world.chest(key));
    cx.world.floatText(cx.world.head(key), t(`fx.foe.${e.stat}`, { n: e.n }), TEXT.nothing);
    await cx.pause(0.3);
  },

  findSave: async (e, cx) => {
    const key = `hero:${e.hero}` as const;
    cx.hooks.sound('block');
    cx.world.fx.burst(e.id ? 'heal' : 'mist', cx.world.chest(key));
    cx.world.floatText(cx.nameAt(key, 1), e.id ? t(`item.${e.id}.name`) : t('fx.trait.dodge'), TEXT.gold, Boolean(e.id));
    await cx.pause(0.35);
  },

  warp: async (e, cx) => {
    const { world, hooks, pause, refreshVision } = cx;
    const key = `hero:${e.hero}` as const;
    hooks.sound('chill');
    world.fx.burst('mist', world.chest(key));
    cx.mirror(e);
    await world.slide(key, e.x, e.y, 0.12 * cx.speed);
    refreshVision();
    world.fx.burst('mist', world.chest(key));
    await pause(0.2);
  },
} satisfies Partial<Handlers>;
