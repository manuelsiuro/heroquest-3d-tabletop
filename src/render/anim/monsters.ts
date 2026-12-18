// Monsters that behave: summoned and spawned ones, bones that rise, lurkers, rituals.

import { computeVisible } from '../../engine/los';
import { monsterVisible } from '../../engine/queries';
import { t } from '../../i18n';
import { type Handlers, TEXT } from './context';

export const monsters = {
  spawn: async (e, cx) => {
    const { world, hooks, sh, next, b, pause } = cx;
    const m = next.monsters.find((mm) => mm.id === e.id);
    if (!m) return;
    const sm = structuredClone(m);
    sh.monsters.push(sm);
    world.addMonster(m, false);
    const vis = computeVisible(b, sh);
    const key = `monster:${m.id}`;
    if (e.cause === 'ritual' && monsterVisible(sh, vis, sm)) {
      // the rite's summoned dead climb out of the floor beside the circle
      world.frameTiles([[m.x, m.y]]);
      world.fx.burst('rise', world.chest([m.x, m.y]));
      hooks.sound('rise');
      await world.riseFromGround(key);
      if (e.elite) world.eliteFlare(key);
      await pause(0.2);
    } else if (e.cause === 'room' && cx.ambushRoom && monsterVisible(sh, vis, sm)) {
      // a room's ambush: it drops from above
      cx.ambushRoom = false;
      world.frameTiles([[m.x, m.y]]);
      hooks.sound('alert');
      await world.dropIn(key);
      world.floatText(world.head(key), t('misc.ambush'), TEXT.alert, true);
      await pause(0.45);
    } else if (monsterVisible(sh, vis, sm)) {
      world.fx.burst('spawn', world.chest([m.x, m.y]));
      hooks.sound('spawn');
      await world.appear(key);
      if (e.elite) world.eliteFlare(key);
      await pause(0.25);
    } else hooks.sound('stir');
  },

  bones: (e, cx) => {
    const { world, sh } = cx;
    if (!sh.bones.some((bn) => bn.id === e.id)) sh.bones.push({ id: e.id, x: e.x, y: e.y });
    // the collapse already laid them (see 'death'); bones from an unseen fall just lie there
    if (!world.hasBones(e.id)) world.addBones(e.id, e.x, e.y);
  },

  rise: async (e, cx) => {
    const { world, hooks, sh, next, b, explored, pause, refreshVision } = cx;
    const key = `monster:${e.id}`;
    sh.bones = sh.bones.filter((bn) => bn.id !== e.id);
    const m = sh.monsters.find((mm) => mm.id === e.id);
    if (m) {
      m.alive = true;
      m.x = e.x;
      m.y = e.y;
    }
    const nm = next.monsters.find((mm) => mm.id === e.id);
    const seen = explored[e.y * b.w + e.x] === 1;
    if (seen) world.frameTiles([[e.x, e.y]]);
    hooks.sound('rise');
    await world.riseBones(e.id, e.x, e.y);
    if (nm && !world.has(key)) world.addMonster({ ...nm, alive: true, x: e.x, y: e.y }, false);
    const vis = computeVisible(b, sh);
    if (m && monsterVisible(sh, vis, m)) {
      world.setShown(key, true);
      await world.appear(key);
    }
    refreshVision();
    await pause(0.2);
  },

  crush: async (e, cx) => {
    const { world, hooks, sh, pause } = cx;
    sh.bones = sh.bones.filter((bn) => bn.id !== e.id);
    const hero = `hero:${e.hero}`;
    world.anim(hero, 'attack');
    await pause(0.25);
    hooks.sound('crush');
    await world.crushBones(e.id);
    await pause(0.2);
  },

  lurk: async (e, cx) => {
    const { world, hooks, sh, next, pause, refreshVision } = cx;
    const key = `monster:${e.id}`;
    const m = sh.monsters.find((mm) => mm.id === e.id);
    if (m) {
      m.lurking = false;
      m.aware = true;
    }
    if (!world.has(key)) {
      const nm = next.monsters.find((mm) => mm.id === e.id);
      if (nm) world.addMonster(nm, false);
    }
    const at = world.tileOf(key);
    if (at) world.frameTiles([at]);
    hooks.sound('burst');
    await world.burstOut(key);
    world.floatText(world.head(key), t('misc.ambush'), TEXT.alert, true);
    refreshVision();
    await pause(0.15);
  },

  ritual: async (e, cx) => {
    const { world, hooks, sh, pause } = cx;
    const key = `monster:${e.id}`;
    const m = sh.monsters.find((mm) => mm.id === e.id);
    if (e.stage === 'begin') {
      if (m) m.ritual = sh.round;
      const at = world.tileOf(key);
      if (at) world.frameTiles([at]);
      const d = world.anim(key, 'cast');
      hooks.sound('chant');
      world.ritualBegin(key, e.id);
      await pause(Math.max(0.6, d * 0.8));
    } else if (e.stage === 'done') {
      if (m) m.ritual = undefined;
      world.anim(key, 'cast');
      hooks.sound('chant');
      await world.ritualDone(key, e.id);
      hooks.sound('spawn');
      await pause(0.2);
    } else {
      if (m) m.ritual = undefined;
      hooks.sound('fizzle');
      await world.ritualBroken(key, e.id);
    }
  },
} satisfies Partial<Handlers>;
