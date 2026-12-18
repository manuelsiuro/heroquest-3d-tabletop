// The dungeon itself changing: terrain, the collapse, falling masonry, the tide of dread, carts and vents, smoke.

import * as THREE from 'three';
import { terrainCode } from '../../engine/queries';
import { t } from '../../i18n';
import { type Handlers, TEXT } from './context';

export const dungeon = {
  smoke: async (e, cx) => {
    const { world, hooks, pause } = cx;
    world.addSmoke(e.x, e.y, e.r);
    hooks.sound('smoke');
    await pause(0.6);
  },

  smokeFade: (e, cx) => {
    const { world } = cx;
    world.fadeSmoke(e.x, e.y);
  },

  terrain: async (e, cx) => {
    const { world, hooks, sh, explored, speed, pause, refreshVision, tilesXY, prevCracks } = cx;
    // the ground changes under the party's eyes
    const code = terrainCode(e.terrain);
    const was = new Set(e.tiles.map((i) => sh.terrain[i]));
    for (const i of e.tiles) sh.terrain[i] = code;
    // a cut bridge leaves the chasm it spanned: the cut itself was the show
    const bridged = e.terrain === 'chasm' && was.size === 1 && was.has(terrainCode('bridge'));
    const seen = bridged ? [] : e.tiles.filter((i) => explored[i]);
    // cracked ground giving way (the collapse): the slabs drop with their own crash
    const cracked = e.terrain === 'chasm' && e.tiles.some((i) => prevCracks.has(i));
    if (seen.length) {
      world.frameTiles(tilesXY(seen));
      if (cracked) hooks.sound('slabFall');
      else if (e.terrain === 'rubble') hooks.sound(cx.masonryFell ? 'settle' : 'rumble');
      else if (e.terrain === 'water') {
        // the water spreads: a swell over the stones
        hooks.sound('splash');
        hooks.sound('lap');
      }
      else if (e.terrain === 'embers') hooks.sound('kindle');
      else if (e.terrain === 'dark') hooks.sound('gloom');
      else if (e.terrain === 'chasm') hooks.sound('rumble');
      if (e.terrain === 'rubble' || e.terrain === 'chasm') world.shake(0.14);
    }
    const settle = world.terrainChange(e.tiles, e.terrain);
    // darkness lifting is quiet; the rest is worth watching
    if (seen.length && !(e.terrain === null && was.has(terrainCode('dark')))) await Promise.race([settle, world.wait(1.1 * speed)]);
    else if (seen.length) await pause(0.5);
    refreshVision();
  },

  collapse: async (_e, cx) => {
    const { world, hooks, o, sh, pause } = cx;
    // the lord has fallen and the hall comes down: the UI shows the warning; this is the sound and the dust
    sh.collapse = { from: sh.round };
    hooks.sound('collapse');
    world.collapseBegin();
    await pause(o.reducedMotion ? 0.6 : 1.5);
  },

  cracks: async (e, cx) => {
    const { world, hooks, sh, explored, pause, tilesXY, prevCracks } = cx;
    sh.cracks.forEach((i) => prevCracks.add(i));
    sh.cracks = e.tiles.slice();
    e.tiles.forEach((i) => prevCracks.add(i));
    const seen = e.tiles.filter((i) => explored[i]);
    if (seen.length) world.frameTiles(tilesXY(seen));
    hooks.sound('crack');
    world.addCracks(e.tiles);
    await pause(seen.length ? 0.9 : 0.3);
  },

  tumble: async (e, cx) => {
    const { world, hooks, refreshVision, setPos } = cx;
    const key = `hero:${e.hero}`;
    setPos({ kind: 'hero', id: e.hero }, e.x, e.y);
    hooks.sound('tumble');
    await world.tumble(key, e.x, e.y);
    refreshVision();
  },

  masonry: async (e, cx) => {
    const { world, hooks, sh, explored, pause, tilesXY } = cx;
    sh.masonry = e.tiles.slice();
    const seen = e.tiles.filter((i) => explored[i]);
    if (seen.length) world.frameTiles(tilesXY(seen));
    hooks.sound('masonryWarn');
    world.markMasonry(e.tiles);
    await pause(0.9);
  },

  masonryFall: async (e, cx) => {
    const { world, hooks, sh, explored, speed, tilesXY } = cx;
    sh.masonry = [];
    cx.masonryFell = true;
    const seen = e.tiles.filter((i) => explored[i]);
    if (seen.length) world.frameTiles(tilesXY(seen));
    hooks.sound('masonry');
    const done = world.masonryFall(e.tiles);
    // the blow lands before the damage that follows
    await Promise.race([done, world.wait(1.1 * speed)]);
  },

  fall: async (e, cx) => {
    const { world, hooks, fallen } = cx;
    fallen.add(e.id);
    hooks.sound('trap_pit');
    await world.fall(`monster:${e.id}`);
  },

  dread: (e, cx) => {
    const { world, sh } = cx;
    sh.dread = e.value;
    world.setDread(e.value);
  },

  dreadLevel: async (e, cx) => {
    const { world, hooks, o, sh, pause } = cx;
    world.tidePulse(e.rising);
    if (e.rising) {
      hooks.sound('tide');
      const at = world.head(`hero:${sh.active}`).add(new THREE.Vector3(0, 0.35, 0));
      world.floatText(at, t('fx.tideRises'), TEXT.tide, true, { stroke: '#3a0a04', scale: 0.8, dur: 2.2 });
      await pause(o.reducedMotion ? 0.6 : 1.0);
    } else {
      hooks.sound('ebb');
      await pause(0.4);
    }
  },

  dungeon: async (e, cx) => {
    const { pause } = cx;
    // the card shows in the interface; give it a beat before its effects play
    if (e.card !== 'quiet') await pause(0.6);
  },

  cart: async (e, cx) => {
    const { world, hooks } = cx;
    hooks.sound('cart');
    world.shake(0.1);
    await world.runCart(e.tiles);
  },

  vents: async (e, cx) => {
    const { world, hooks, sh, pause, tilesXY } = cx;
    sh.vents = e.tiles.slice();
    world.frameTiles(tilesXY(e.tiles));
    hooks.sound('rumble');
    world.addVents(e.tiles);
    await pause(0.9);
  },

  erupt: async (e, cx) => {
    const { world, hooks, sh, speed } = cx;
    sh.vents = [];
    hooks.sound('erupt');
    const done = world.eruptVents(e.tiles);
    // the blast lands before the burns that follow; the fire dies down behind them
    await Promise.race([done, world.wait(0.9 * speed)]);
  },
} satisfies Partial<Handlers>;
