// Room pieces worked by the heroes: powder barrels, chandeliers, levers, gates, statues, bridges.

import { chandelierTiles, pieceById } from '../../engine/queries';
import type { Handlers } from './context';

export const pieces = {
  explode: async (e, cx) => {
    const { world, hooks, o, pause, heroWorks } = cx;
    // the hero's blow or shot set it off (a flask or a scroll played its own throw)
    if (cx.i === 0) await heroWorks([e.x, e.y], 0.3);
    cx.mirror(e);
    world.frameTiles([[e.x, e.y]]);
    hooks.sound('fuse');
    await world.explodeBarrel(e.id, e.x, e.y);
    hooks.sound('blast');
    await pause(o.reducedMotion ? 0.3 : 0.5);
  },

  chandelier: async (e, cx) => {
    const { world, hooks, sh, pause, heroWorks } = cx;
    const p = pieceById(sh, e.id);
    if (cx.i === 0) await heroWorks([e.x, e.y], 1.05);
    const tiles = p ? chandelierTiles(sh, p) : [[e.x, e.y] as [number, number]];
    cx.mirror(e);
    world.frameTiles(tiles);
    hooks.sound('chain');
    await world.dropChandelier(e.id, tiles);
    hooks.sound('crash');
    await pause(0.35);
  },

  lever: async (e, cx) => {
    const { world, hooks, heroWorks } = cx;
    if (cx.i === 0) await heroWorks(world.pieceTile(e.id));
    cx.mirror(e);
    hooks.sound('lever');
    await world.pullLever(e.id, e.on);
  },

  gate: async (e, cx) => {
    const { world, hooks, speed, refreshVision } = cx;
    cx.mirror(e);
    world.frameTiles(world.doorTiles(e.id));
    hooks.sound(e.open ? 'gate' : 'gateDown');
    const done = world.setGate(e.id, e.open);
    await Promise.race([done, world.wait((e.open ? 1.0 : 0.6) * speed)]);
    refreshVision();
  },

  shove: async (e, cx) => {
    const { world, hooks, speed, heroWorks } = cx;
    if (cx.i === 0) await heroWorks(world.pieceTile(e.id));
    cx.mirror(e);
    hooks.sound('scrape');
    const done = world.shoveStatue(e.id, e.x, e.y, Boolean(e.filled));
    if (e.filled) await done;
    else await Promise.race([done, world.wait(1.3 * speed)]);
    if (e.filled) hooks.sound('crash');
  },

  cut: async (e, cx) => {
    const { world, hooks, speed, heroWorks } = cx;
    if (cx.i === 0) await heroWorks(world.pieceTile(e.id));
    cx.mirror(e);
    hooks.sound('snap');
    const done = world.cutBridge(e.id);
    await Promise.race([done, world.wait(0.9 * speed)]);
  },
} satisfies Partial<Handlers>;
