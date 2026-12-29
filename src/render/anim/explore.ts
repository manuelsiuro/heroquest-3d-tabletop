// Moving through the dungeon: selecting and walking heroes, doors, sightings, traps, searches, chests, the companion, escapes, rooms and shrines.

import { t } from '../../i18n';
import type { GameEvent, GameState } from '../../engine/types';
import { boardOfState, heroById, monsterById, questOf, terrainOf } from '../../engine/queries';
import { BUILDINGS, floorKindOf, ROOM_THEMES, type RoomTheme } from '../biomes';
import { type AnimCtx, captiveT, type Handlers, keyOf, TEXT } from './context';
import { settingOf } from '../scene/setPieces';
import { greatFind } from './finds';
import { doorOf, newShrine, propOf, trapOf, chestOf } from './mirror';

/** Surface-aware footstep sound key for tile (x, y). */
export function stepSoundFor(s: GameState, x: number, y: number, monster: boolean): string {
  const q = questOf(s);
  const b = boardOfState(s);
  const idx = y * b.w + x;
  const code = terrainOf(s, idx);
  const reg = b.region[idx];
  const theme = (reg >= 0 ? b.themes[reg] : 'corridor') as RoomTheme;
  const building = reg > 0 && (BUILDINGS[q.id] ?? '').includes(b.letters[reg]);
  const floor = floorKindOf(theme, settingOf(q), building);
  let surface: '' | '_water' | '_rubble' | '_gravel' | '_wood' = '';
  if (code === 'water' || ROOM_THEMES[theme]?.water) surface = '_water';
  else if (code === 'bridge' || floor === 'library' || floor === 'planking') surface = '_wood';
  else if (code === 'rubble' || floor === 'cave' || floor === 'ruined') surface = '_rubble';
  else if (floor === 'gravel' || floor === 'grass') surface = '_gravel';
  return (monster ? 'stepMonster' : 'step') + surface;
}

const pickupOrDrop = (e: Extract<GameEvent, { t: 'pickup' | 'drop' }>, cx: AnimCtx) => {
  const { world, hooks } = cx;
  hooks.sound(e.t === 'pickup' ? 'found' : 'drop');
  world.fx.burst('gold', world.chest(`hero:${e.hero}`));
};

const freeOrLead = async (e: Extract<GameEvent, { t: 'free' | 'lead' }>, cx: AnimCtx) => {
  const { world, hooks, sh, pause } = cx;
  cx.mirror(e);
  world.fx.burst(e.t === 'free' ? 'seal' : 'dust', world.chest('companion'));
  hooks.sound(e.t === 'free' ? 'free' : 'select');
  world.anim('companion', 'cheer');
  // a delve floor's captive says who they are as the chains fall
  if (e.t === 'free' && sh.sidequests) world.floatText(cx.nameAt('companion', 1), captiveT(sh.questId), TEXT.gold);
  await pause(0.6);
};

/** The company on the march: every hero's run of steps at once, each a pace behind the one before. */
async function marchTogether(cx: AnimCtx) {
  const { world, hooks, events, stepDur } = cx;
  const walks = new Map<string, Array<Extract<GameEvent, { t: 'step' }>>>();
  let j = cx.i;
  for (; j < events.length; j++) {
    const e = events[j];
    if (e.t !== 'step' || e.who.kind === 'monster') break;
    const key = keyOf(e.who);
    walks.set(key, [...(walks.get(key) ?? []), e]);
  }
  await Promise.all(
    [...walks].map(async ([key, steps], k) => {
      if (k) await world.wait(k * stepDur);
      for (const [n, e] of steps.entries()) {
        if (!world.alive) return;
        cx.mirror(e);
        if (k === 0 && n % 2 === 0) hooks.sound(stepSoundFor(cx.sh, e.x, e.y, false));
        await world.stepTo(key, e.x, e.y, stepDur);
        cx.refreshVision();
      }
      world.stopMoving(key);
    }),
  );
  cx.i = j - 1;
}

export const explore = {
  select: (e, cx) => {
    const { world, hooks } = cx;
    cx.mirror(e);
    world.setActive(`hero:${e.hero}`);
    hooks.sound('select');
  },

  roll: async (e, cx) => {
    const { world, hooks, o } = cx;
    if (o.reducedMotion) hooks.sound('dice');
    await hooks.dice([{ kind: 'd6', value: e.die }]);
    world.floatText(world.head(`hero:${e.hero}`), `${e.total}`, TEXT.gold);
  },

  // the company sets out: the one in front is lit, the others fall in behind
  travel: (e, cx) => {
    cx.world.setActive(`hero:${e.hero}`);
  },

  step: async (e, cx) => {
    const { world, hooks, events, stepDur, refreshVision } = cx;
    if (cx.travelling && e.who.kind === 'hero') return marchTogether(cx);
    // a run of steps by the same figure plays as one walk
    const key = keyOf(e.who);
    let j = cx.i;
    while (j < events.length) {
      const s = events[j];
      if (s.t !== 'step' || keyOf(s.who) !== key) {
        // the companion's step is interleaved with its leader's: let it ride along
        if (s.t === 'step' && s.who.kind === 'companion' && e.who.kind === 'hero') {
          cx.mirror(s);
          void world.stepTo('companion', s.x, s.y, stepDur);
          j++;
          continue;
        }
        break;
      }
      cx.mirror(s);
      if (j % 2 === 0) hooks.sound(stepSoundFor(cx.sh, s.x, s.y, e.who.kind === 'monster'));
      await world.stepTo(key, s.x, s.y, stepDur);
      refreshVision();
      j++;
    }
    world.stopMoving(key);
    world.stopMoving('companion');
    cx.i = j - 1;
  },

  door: async (e, cx) => {
    const { world, hooks, sh, pause, refreshVision } = cx;
    const d = doorOf(sh, e.id);
    cx.mirror(e);
    const hero = `hero:${e.hero}`;
    if (d) world.face(hero, d.x, d.y);
    world.openDoor(e.id);
    hooks.sound('door');
    if (d) world.fx.burst('door', world.chest([d.x, d.y]));
    await pause(0.45);
    refreshVision();
  },

  spotted: async (e, cx) => {
    const { world, hooks, sh, pause, refreshVision } = cx;
    refreshVision();
    hooks.sound('alert');
    const hero = heroById(sh, sh.active);
    const seen = sh.monsters.filter((m) => e.ids.includes(m.id)).map((m) => [m.x, m.y] as [number, number]);
    world.frameTiles(hero ? [[hero.x, hero.y], ...seen] : seen);
    for (const id of e.ids) world.floatText(world.head(`monster:${id}`), '!', TEXT.alert, true);
    await pause(0.55);
  },

  ambush: async (e, cx) => {
    const { world, hooks, sh, pause } = cx;
    const m = monsterById(sh, e.id);
    // out of hiding: the shadow state sees it from now on
    cx.mirror(e);
    if (m) {
      world.setShown(`monster:${e.id}`, true);
      await world.appear(`monster:${e.id}`);
    }
    hooks.sound('alert');
    world.floatText(world.head(`monster:${e.id}`), t('misc.ambush'), TEXT.alert, true);
    world.shake(0.12);
    await pause(0.5);
  },

  trap: async (e, cx) => {
    const { world, hooks, sh, next, pause } = cx;
    const h = heroById(sh, e.hero);
    const tr = next.traps.find((tt) => tt.x === h.x && tt.y === h.y);
    if (tr) world.revealTrap(tr.id, tr.type, tr.x, tr.y);
    cx.mirror(e);
    hooks.sound(`trap_${e.trap}`);
    world.fx.trap(e.trap, world.chest([h.x, h.y]));
    world.shake(0.15);
    if (e.dice?.length) await hooks.dice(e.dice.map((f) => ({ kind: 'rune' as const, face: f, side: 'foe' as const })));
    if (e.damage > 0) {
      world.anim(`hero:${e.hero}`, 'hit');
      world.floatText(world.head(`hero:${e.hero}`), `-${e.damage}`, TEXT.damage);
    }
    await pause(0.6);
  },

  found: async (e, cx) => {
    const { world, hooks, sh, next, pause } = cx;
    // what the shadow state did not know yet, read before it learns it: a trap newly seen (the owl
    // lens finds them as the hero walks), a secret door newly found, an illusory wall that stands open
    const fresh = new Set(next.traps.filter((tr) => tr.found && !tr.spent && !trapOf(sh, tr.id)?.found).map((tr) => tr.id));
    const doors = next.doors.filter((d) => d.secret && d.found && !doorOf(sh, d.id)?.found);
    const opened = doors.some((d) => d.open && doorOf(sh, d.id)?.open === false);
    cx.mirror(e);
    for (const tr of next.traps) {
      if (!tr.found || tr.spent) continue;
      // a puff where a new one lies
      if (fresh.has(tr.id)) world.fx.burst('dust', world.chest([tr.x, tr.y]));
      world.revealTrap(tr.id, tr.type, tr.x, tr.y);
    }
    hooks.sound(e.traps || e.secrets ? 'found' : 'search');
    world.floatText(
      world.head(`hero:${e.hero}`),
      e.traps || e.secrets ? t('misc.foundSomething') : t('misc.nothing'),
      e.traps || e.secrets ? TEXT.gold : TEXT.nothing
    );
    // a secret door newly found: a puff where it stands; an illusory wall found stands open, and sight passes it
    for (const d of doors) world.fx.burst('dust', world.chest([d.x, d.y]));
    if (opened) cx.refreshVision();
    await pause(0.6);
  },

  disarm: async (e, cx) => {
    const { world, hooks, sh, pause } = cx;
    const tr = trapOf(sh, e.trap);
    if (tr) world.fx.burst('dust', world.chest([tr.x, tr.y]));
    world.removeTrap(e.trap);
    cx.mirror(e);
    hooks.sound('disarm');
    await pause(0.4);
  },

  chest: async (e, cx) => {
    const { world, hooks, sh, pause } = cx;
    world.openChest(e.id);
    cx.mirror(e);
    hooks.sound('chest');
    const c = chestOf(sh, e.id);
    const at = c ? world.chest([c.x, c.y]) : world.chest(`hero:${e.hero}`);
    await pause(0.35);
    if (e.gold) {
      world.fx.burst('gold', at);
      world.floatText(at.clone().setY(1), `+${e.gold}`, TEXT.gold);
      hooks.sound('gold');
    }
    if (e.relic) world.fx.burst('confetti', at);
    // (told by the open chest only: nothing shows what a shut one holds)
    await pause(greatFind(cx, c?.finds ?? [], at));
    // the gear worn from a rack, the valuables found
    const finds = [...(e.gear ? [t(`item.${e.gear}.name`)] : []), ...(e.valuables ?? []).map((v) => t(`valuable.${v}.name`))];
    finds.forEach((name, i) => world.floatText(at.clone().setY(1.25 + i * 0.22), name, TEXT.item));
    if (e.valuables?.length) world.fx.burst('glint', at);
    await pause(0.5);
  },

  card: async (e, cx) => {
    const { world, hooks, pause, nameAt } = cx;
    const hero = `hero:${e.hero}`;
    const at = world.chest(hero);
    const finds = [...(e.gear ? [e.gear] : []), ...(e.items ?? [])];
    if (e.gold) {
      world.fx.burst('gold', at);
      world.floatText(world.head(hero), `+${e.gold}`, TEXT.gold);
      hooks.sound('gold');
    } else if (!e.damage && e.card !== 'wanderer') hooks.sound('found');
    if (finds.length) {
      world.fx.burst('glint', at);
      finds.forEach((id, k) => world.floatText(nameAt(hero, k + (e.gold ? 1 : 0)), t(`item.${id}.name`), TEXT.item));
      await pause(0.3);
    }
    await pause(0.5);
  },

  empty: async (e, cx) => {
    const { world, hooks, pause } = cx;
    world.floatText(world.head(`hero:${e.hero}`), t('misc.nothing'), TEXT.nothing);
    hooks.sound('search');
    await pause(0.4);
  },

  pickup: pickupOrDrop,

  drop: pickupOrDrop,

  free: freeOrLead,

  lead: freeOrLead,

  seal: async (e, cx) => {
    const { world, hooks, sh, pause } = cx;
    world.sealAltar(e.id);
    const p = propOf(sh, e.id);
    cx.mirror(e);
    if (p) world.fx.burst('seal', world.chest([p.x, p.y]));
    hooks.sound('seal');
    world.shake(0.1);
    await pause(0.9);
  },

  escape: async (e, cx) => {
    const { world, hooks, refreshVision } = cx;
    hooks.sound('escape');
    await world.descend(keyOf(e.who));
    cx.mirror(e);
    refreshVision();
  },

  kindle: async (e, cx) => {
    const { world, hooks, pause } = cx;
    const hero = `hero:${e.hero}`;
    const tile = world.brazierTile(e.id);
    if (tile) world.face(hero, tile[0], tile[1]);
    world.anim(hero, 'cast');
    cx.mirror(e);
    await pause(0.2);
    hooks.sound('kindle');
    const d = world.kindle(e.id);
    await pause(Math.min(0.8, d * 0.7));
  },

  room: async (e, cx) => {
    const { world, hooks, sh, next, pause } = cx;
    const hero = `hero:${e.hero}`;
    if (e.kind === 'ambush') cx.ambushRoom = true;
    else if (e.kind === 'omen') {
      hooks.sound('omen');
      world.omenRoom(e.room);
      world.fx.burst('omen', world.chest(hero));
      await pause(1.1);
    } else if (e.kind === 'shrine') {
      // the shrine the engine placed: the one in the new state the shadow does not know yet
      const p = newShrine(sh, next);
      if (p) {
        cx.mirror(e);
        world.frameTiles([[p.x, p.y]]);
        hooks.sound('rumble');
        await world.raiseShrine({ ...p, sealed: false });
        await pause(0.2);
      }
    }
  },

  pray: async (e, cx) => {
    const { world, hooks, sh, pause } = cx;
    const hero = `hero:${e.hero}`;
    const p = propOf(sh, e.id);
    cx.mirror(e);
    if (p) world.face(hero, p.x, p.y);
    world.anim(hero, 'cast');
    hooks.sound('pray');
    const d = world.pray(e.id);
    await pause(Math.min(1.2, d * 0.7));
    if (e.heal > 0) {
      world.fx.burst('mend', world.chest(hero));
      world.floatText(world.head(hero), `+${e.heal}`, TEXT.heal);
      hooks.sound('heal');
      await pause(0.4);
    }
    if (e.mana) {
      world.floatText(world.head(hero), t('misc.mana', { n: e.mana }), TEXT.mana);
      await pause(0.4);
    }
  },
} satisfies Partial<Handlers>;
