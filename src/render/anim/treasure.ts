// Treasure on the table: a strongbox's lock tried, trade with a trader, a cave flare's light, and
// the rarer belt items being used.

import type { GameEvent } from '../../engine/types';
import { t } from '../../i18n';
import { type AnimCtx, type Handlers, LET_GO, TEXT } from './context';
import { chestOf } from './mirror';

export const treasure = {
  lockpick: async (e, cx) => {
    const { world, hooks, sh, pause } = cx;
    const c = chestOf(sh, e.id);
    const at = c ? world.chest([c.x, c.y]) : world.chest(`hero:${e.hero}`);
    if (c) world.face(`hero:${e.hero}`, c.x, c.y);
    world.anim(`hero:${e.hero}`, 'cast');
    hooks.sound('disarm');
    await pause(0.35);
    // a carried key turns the lock without a roll
    world.floatText(at.clone().setY(0.9), e.key ? t(`key.${e.key}`) : `${e.die}+${e.bonus}`, e.ok ? TEXT.gold : TEXT.nothing);
    if (!e.ok) {
      world.fx.burst('dust', at);
      hooks.sound('block');
    }
    await pause(0.4);
  },

  trade: async (e, cx) => {
    const { world, hooks, pause, nameAt } = cx;
    const hero = `hero:${e.hero}` as const;
    const trader = `trader:${e.trader}`;
    const [at, there] = [world.tileOf(hero), world.tileOf(trader)];
    if (at && there) {
      // they turn to each other and the trader bows over the bargain
      world.face(hero, there[0], there[1]);
      world.face(trader, at[0], at[1]);
      world.anim(trader, 'cheer');
      await pause(0.2);
      world.anim(hero, 'cast');
    }
    world.fx.burst('gold', world.chest(e.sold && there ? trader : hero));
    world.floatText(nameAt(hero, 0), `${e.sold || e.gold < 0 ? '+' : '−'}${Math.abs(e.gold)}`, TEXT.gold, true);
    hooks.sound(e.sold ? 'gold' : 'buy');
    await pause(0.35);
  },

  talk: async (e, cx) => {
    const { world, hooks, pause, nameAt } = cx;
    const hero = `hero:${e.hero}` as const;
    const folk = `folk:${e.folk}` as const;
    const [at, there] = [world.tileOf(hero), world.tileOf(folk)];
    if (at && there) {
      world.face(hero, there[0], there[1]);
      world.face(folk, at[0], at[1]);
    }
    if (!e.gold && !e.items?.length) return;
    world.anim(folk, 'cast');
    world.fx.burst('gold', world.chest(there && (e.gold ?? 0) < 0 ? folk : hero));
    if (e.gold) world.floatText(nameAt(hero, 0), `${e.gold > 0 ? '+' : '−'}${Math.abs(e.gold)}`, TEXT.gold, true);
    hooks.sound((e.gold ?? 0) < 0 ? 'buy' : 'gold');
    await pause(0.35);
  },

  mana: async (e, cx) => {
    const { world, hooks, pause } = cx;
    const hero = `hero:${e.to}` as const;
    hooks.sound('item_insight');
    world.fx.item('insight', world.chest(hero), world.chest(hero), 'sapphire');
    world.floatText(world.head(hero), t('misc.mana', { n: e.amount }), TEXT.mana);
    await pause(0.45);
  },

  flare: async (e, cx) => {
    const { world, hooks, sh, explored, pause, refreshVision } = cx;
    world.fx.burst('flare', world.chest([e.x, e.y]));
    world.fx.burst('shaft', world.chest(`hero:${e.hero}`));
    hooks.sound('kindle');
    // the lit tiles were explored by the flare: the fog lifts over them now (the fog's own record
    // of explored tiles takes them too: it is what refreshVision draws)
    cx.mirror(e);
    for (let i = 0; i < sh.explored.length; i++) if (sh.explored[i]) explored[i] = 1;
    refreshVision();
    await pause(0.5);
  },
} satisfies Partial<Handlers>;

/** A rarer belt item used (the `use` handler's own items come first): its moment before its effects. */
export async function rareUse(e: Extract<GameEvent, { t: 'use' }>, cx: AnimCtx) {
  const { world, hooks, pause } = cx;
  const hero = `hero:${e.hero}` as const;
  const at = world.chest(hero);
  switch (e.item) {
    case 'poultice':
      world.anim(hero, 'cast');
      hooks.sound('heal');
      world.fx.burst('mend', at);
      await pause(0.3);
      break;
    case 'glare_powder':
      world.anim(hero, 'attack');
      hooks.sound('smoke');
      world.fx.burst('flare', at);
      world.floatText(world.head(hero), t('item.glare_powder.name'), TEXT.item);
      await pause(0.35);
      break;
    case 'warding_salt':
      world.anim(hero, 'cast');
      hooks.sound('ward');
      world.fx.burst('dust', at.clone().setY(0.05));
      await pause(0.3);
      break;
    case 'cave_flare':
      world.anim(hero, 'cast');
      await pause(0.15);
      break;
    case 'snare_net': {
      const tp = e.target ? world.tileOf(`monster:${e.target}`) : null;
      if (!tp) break;
      world.face(hero, tp[0], tp[1]);
      await cx.strike(hero, 'attack', LET_GO);
      hooks.sound('swing');
      const flight = world.throwItem('snare_net', at.clone().setY(0.9), world.chest([tp[0], tp[1]]).setY(0.4));
      await pause(flight);
      hooks.sound('snap');
      world.fx.burst('dust', world.chest([tp[0], tp[1]]));
      break;
    }
    case 'mana_vial':
    case 'mana_elixir': {
      // (handed to another caster: the hero turns to them)
      const to = e.target && e.target !== e.hero ? world.tileOf(`hero:${e.target}`) : null;
      if (to) world.face(hero, to[0], to[1]);
      world.anim(hero, 'cheer');
      hooks.sound('glass');
      await pause(0.3);
      break;
    }
    case 'bull_tonic':
      world.anim(hero, 'cheer');
      hooks.sound('glass');
      await pause(0.3);
      break;
    default:
      break;
  }
}
