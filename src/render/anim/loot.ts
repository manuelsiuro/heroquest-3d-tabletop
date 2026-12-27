// Loot and belt items: coin drops and gathering, flasks, bombs and scrolls, trinkets offered and picked.

import { t } from '../../i18n';
import { type Handlers, LET_GO, TEXT } from './context';
import { greatFind } from './finds';
import { rareUse } from './treasure';
import { heroGlint } from './growth';

export const loot = {
  loot: async (e, cx) => {
    const { world, hooks, pause } = cx;
    // coins burst out of the fallen foe and land as a heap (a drop on a heap grows it)
    const dur = world.dropLoot(e.id, e.x, e.y, e.gold, e.items, world.chest([e.x, e.y]).setY(0.7), e.finds, e.trophies);
    hooks.sound('coins');
    await pause(Math.min(0.6, dur * 0.85));
    await pause(greatFind(cx, e.finds ?? [], world.chest([e.x, e.y])));
  },

  gather: async (e, cx) => {
    const { world, hooks, pause, nameAt } = cx;
    const hero = `hero:${e.hero}`;
    const quick = Boolean(e.end);
    const dur = world.gatherLoot(e.id, hero, quick);
    // the clink as the coins land in the purse
    await pause(dur * 0.65);
    hooks.sound('coins');
    let row = 0;
    if (e.gold) world.floatText(nameAt(hero, row++), `+${e.gold}`, TEXT.gold, true);
    for (const it of e.items) world.floatText(nameAt(hero, row++), t(`item.${it}.name`), TEXT.item);
    for (const id of e.trophies ?? []) world.floatText(nameAt(hero, row++), t(`trophy.${id}`, { n: 1 }), TEXT.item);
    if (e.items.length || e.trophies) world.fx.burst('glint', world.chest(hero));
    // at victory the heaps are handed out quickly, one after another
    await pause(quick ? 0.12 : Math.max(0.2, dur * 0.35));
  },

  use: async (e, cx) => {
    const { world, hooks, pause } = cx;
    const hero = `hero:${e.hero}`;
    if (e.item === 'fire_flask' && e.x != null && e.y != null) {
      // a spinning flask arcs to the tile, shatters, and the 3×3 square bursts into flame
      world.face(hero, e.x, e.y);
      await cx.strike(hero, 'attack', LET_GO);
      hooks.sound('swing');
      const flight = world.throwItem('fire_flask', world.chest(hero).setY(0.9), world.chest([e.x, e.y]).setY(0.1));
      await pause(flight);
      hooks.sound('glass');
      hooks.sound('spell_ember');
      world.fx.burst('flask', world.chest([e.x, e.y]));
      world.shake(0.14);
      await pause(0.45);
    } else if (e.item === 'smoke_bomb') {
      // dashed down at the hero's feet; the cloud itself comes with the next event
      await cx.strike(hero, 'attack', LET_GO);
      const at = world.chest(hero);
      const flight = world.throwItem('smoke_bomb', at.clone().setY(0.9), at.clone().setY(0.06), 0.15);
      await pause(flight);
      world.fx.burst('smoke', at);
    } else if (e.item === 'ember_scroll') {
      // the parchment flares and burns to ash; the bolt follows with the attack
      const tp = e.target ? world.tileOf(`monster:${e.target}`) : null;
      if (tp) world.face(hero, tp[0], tp[1]);
      world.anim(hero, 'cast');
      await pause(0.12);
      hooks.sound('scroll');
      const d = world.burnScroll(hero);
      await pause(d * 0.8);
      cx.scrollBolt = true;
    } else await rareUse(e, cx);
  },

  offer: async (e, cx) => {
    const { world, hooks, pause } = cx;
    // the choice shows in the interface: a warm shaft of light on the hero meanwhile
    const hero = `hero:${e.hero}`;
    world.fx.burst('shaft', world.chest(hero));
    hooks.sound('offer');
    await pause(0.6);
  },

  pick: async (e, cx) => {
    if (e.trinket) await heroGlint(cx, `hero:${e.hero}`);
  },
} satisfies Partial<Handlers>;
