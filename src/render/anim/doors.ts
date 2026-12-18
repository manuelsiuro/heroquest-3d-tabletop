// The Deep Vaults' doors: keys picked up and dropped, a lock turned, blows at a door and its
// fall, a rune stone or a sconce worked and the seal it breaks.

import { t } from '../../i18n';
import { countHits } from '../../engine/dice';
import { computeVisible } from '../../engine/los';
import { monsterVisible } from '../../engine/queries';
import { type Handlers, TEXT } from './context';

export const doors: Pick<Handlers, 'key' | 'keyDrop' | 'unlock' | 'bash' | 'break' | 'switch' | 'unseal'> = {
  key: async (e, cx) => {
    const { world, hooks, sh, pause } = cx;
    const h = sh.heroes.find((hh) => hh.id === e.hero);
    if (h) h.keys = [...(h.keys ?? []), e.key];
    if (sh.keys) sh.keys = sh.keys.filter((k) => !(k.key === e.key && k.x === e.x && k.y === e.y));
    hooks.sound('found');
    if (e.chest) world.fx.burst('glint', world.chest([e.x, e.y]));
    else void world.takeKey(e.key, e.x, e.y);
    world.floatText(world.head(`hero:${e.hero}`), t('fx.key', { key: t(`key.${e.key}`) }), TEXT.item);
    await pause(0.5);
  },

  keyDrop: async (e, cx) => {
    const { world, hooks, sh, pause } = cx;
    sh.keys = [...(sh.keys ?? []), { key: e.key, x: e.x, y: e.y }];
    hooks.sound('drop');
    await world.dropKey(e.key, e.x, e.y);
    await pause(0.15);
  },

  unlock: async (e, cx) => {
    const { world, hooks, sh, pause } = cx;
    const h = sh.heroes.find((hh) => hh.id === e.hero);
    const i = h?.keys?.indexOf(e.key) ?? -1;
    if (h?.keys && i >= 0) h.keys.splice(i, 1);
    const d = sh.doors.find((dd) => dd.id === e.id);
    if (d) world.face(`hero:${e.hero}`, d.x, d.y);
    hooks.sound('click');
    await world.unlockDoor(e.id);
    await pause(0.1);
  },

  bash: async (e, cx) => {
    const { world, hooks, sh, pause } = cx;
    const d = sh.doors.find((dd) => dd.id === e.id);
    if (d) {
      d.toughness = e.left;
      await cx.heroWorks([d.x, d.y]);
    }
    const hits: number[] = [];
    e.dice.forEach((f, i) => countHits([f]) && hits.push(i));
    await hooks.dice(
      e.dice.map((f) => ({ kind: 'rune' as const, face: f, side: 'hero' as const })),
      { hits, blocks: [] },
    );
    hooks.sound(e.hits ? 'crash' : 'block');
    void world.bashDoor(e.id);
    if (d) {
      world.fx.burst('dust', world.chest([d.x, d.y]));
      if (e.left > 0) world.floatText(world.chest([d.x, d.y]).setY(1.1), e.hits ? t('fx.doorGives', { n: e.left }) : t('fx.doorHolds'), e.hits ? TEXT.cleave : TEXT.nothing);
    }
    // the noise wakes what sleeps nearby
    if (e.woke.length) {
      const vis = computeVisible(cx.b, sh);
      for (const id of e.woke) {
        const m = sh.monsters.find((mm) => mm.id === id);
        if (!m) continue;
        m.aware = true;
        m.lurking = false;
        if (monsterVisible(sh, vis, m)) world.floatText(world.head(`monster:${id}`), '!', TEXT.alert, true);
      }
      hooks.sound('alert');
    }
    await pause(0.35);
  },

  break: async (e, cx) => {
    const { world, hooks, sh, pause, refreshVision } = cx;
    const d = sh.doors.find((dd) => dd.id === e.id);
    if (d) {
      d.open = true;
      d.broken = true;
      world.fx.burst('crash', world.chest([d.x, d.y]));
    }
    hooks.sound('crash');
    await world.smashDoor(e.id);
    await pause(0.3);
    refreshVision();
  },

  switch: async (e, cx) => {
    const { world, hooks, sh, heroWorks } = cx;
    const p = sh.pieces.find((pp) => pp.id === e.id);
    await heroWorks(world.pieceTile(e.id));
    if (p) p.on = true;
    hooks.sound(p?.type === 'sconce' ? 'lever' : 'chant');
    await world.workSwitch(e.id);
  },

  unseal: async (e, cx) => {
    const { world, hooks, sh, speed, refreshVision } = cx;
    const d = sh.doors.find((dd) => dd.id === e.id);
    if (d) {
      d.open = true;
      d.found = true;
    }
    world.frameTiles(world.doorTiles(e.id));
    hooks.sound(d?.secret ? 'scrape' : 'ward');
    await Promise.race([world.unsealDoor(e.id), world.wait(1.3 * speed)]);
    refreshVision();
  },
};
