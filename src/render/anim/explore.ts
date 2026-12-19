// Moving through the dungeon: selecting and walking heroes, doors, sightings, traps, searches, chests, the companion, escapes, rooms and shrines.

import { t } from '../../i18n';
import type { GameEvent } from '../../engine/types';
import { type AnimCtx, captiveT, type Handlers, keyOf, TEXT } from './context';

const pickupOrDrop = (e: Extract<GameEvent, { t: 'pickup' | 'drop' }>, cx: AnimCtx) => {
  const { world, hooks } = cx;
  hooks.sound(e.t === 'pickup' ? 'found' : 'drop');
  world.fx.burst('gold', world.chest(`hero:${e.hero}`));
};

const freeOrLead = async (e: Extract<GameEvent, { t: 'free' | 'lead' }>, cx: AnimCtx) => {
  const { world, hooks, sh, pause } = cx;
  if (sh.companion) {
    sh.companion.freed = true;
    sh.companion.leader = e.hero;
  }
  world.fx.burst(e.t === 'free' ? 'seal' : 'dust', world.chest('companion'));
  hooks.sound(e.t === 'free' ? 'free' : 'select');
  world.anim('companion', 'cheer');
  // a delve floor's captive says who they are as the chains fall
  if (e.t === 'free' && sh.sidequests) world.floatText(cx.nameAt('companion', 1), captiveT(sh.questId), TEXT.gold);
  await pause(0.6);
};

export const explore = {
  select: (e, cx) => {
    const { world, hooks, sh } = cx;
    sh.active = e.hero;
    world.setActive(`hero:${e.hero}`);
    hooks.sound('select');
  },

  roll: async (e, cx) => {
    const { world, hooks } = cx;
    hooks.sound('dice');
    await hooks.dice([{ kind: 'd6', value: e.die }]);
    world.floatText(world.head(`hero:${e.hero}`), `${e.total}`, TEXT.gold);
  },

  step: async (e, cx) => {
    const { world, hooks, events, stepDur, refreshVision, setPos } = cx;
    // a run of steps by the same figure plays as one walk
    const key = keyOf(e.who);
    let j = cx.i;
    while (j < events.length) {
      const s = events[j];
      if (s.t !== 'step' || keyOf(s.who) !== key) {
        // the companion's step is interleaved with its leader's: let it ride along
        if (s.t === 'step' && s.who.kind === 'companion' && e.who.kind === 'hero') {
          setPos(s.who, s.x, s.y);
          void world.stepTo('companion', s.x, s.y, stepDur);
          j++;
          continue;
        }
        break;
      }
      setPos(s.who, s.x, s.y);
      if (j % 2 === 0) hooks.sound(e.who.kind === 'monster' ? 'stepMonster' : 'step');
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
    const d = sh.doors.find((dd) => dd.id === e.id);
    if (d) d.open = true;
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
    const hero = sh.heroes.find((h) => h.id === sh.active);
    const seen = sh.monsters.filter((m) => e.ids.includes(m.id)).map((m) => [m.x, m.y] as [number, number]);
    world.frameTiles(hero ? [[hero.x, hero.y], ...seen] : seen);
    for (const id of e.ids) world.floatText(world.head(`monster:${id}`), '!', TEXT.alert, true);
    await pause(0.55);
  },

  ambush: async (e, cx) => {
    const { world, hooks, sh, pause } = cx;
    const m = sh.monsters.find((mm) => mm.id === e.id);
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
    const h = sh.heroes.find((hh) => hh.id === e.hero)!;
    const tr = next.traps.find((tt) => tt.x === h.x && tt.y === h.y);
    if (tr) world.revealTrap(tr.id, tr.type, tr.x, tr.y);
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
    for (const tr of next.traps) {
      if (!tr.found || tr.spent) continue;
      // a trap newly seen (the owl lens finds them as the hero walks): a puff where it lies
      if (!sh.traps.find((x) => x.id === tr.id)?.found) world.fx.burst('dust', world.chest([tr.x, tr.y]));
      const st = sh.traps.find((x) => x.id === tr.id);
      if (st) st.found = true;
      world.revealTrap(tr.id, tr.type, tr.x, tr.y);
    }
    hooks.sound(e.traps || e.secrets ? 'found' : 'search');
    world.floatText(
      world.head(`hero:${e.hero}`),
      e.traps || e.secrets ? t('misc.foundSomething') : t('misc.nothing'),
      e.traps || e.secrets ? TEXT.gold : TEXT.nothing
    );
    // a secret door newly found: a puff where it stands; an illusory wall found stands open, and sight passes it
    let opened = false;
    for (const d of next.doors) {
      if (!d.secret || !d.found) continue;
      const sd = sh.doors.find((x) => x.id === d.id);
      if (sd?.found) continue;
      world.fx.burst('dust', world.chest([d.x, d.y]));
      if (!sd) continue;
      sd.found = true;
      if (d.open && !sd.open) sd.open = opened = true;
    }
    if (opened) cx.refreshVision();
    await pause(0.6);
  },

  disarm: async (e, cx) => {
    const { world, hooks, sh, pause } = cx;
    const tr = sh.traps.find((tt) => tt.id === e.trap);
    if (tr) world.fx.burst('dust', world.chest([tr.x, tr.y]));
    world.removeTrap(e.trap);
    hooks.sound('disarm');
    await pause(0.4);
  },

  chest: async (e, cx) => {
    const { world, hooks, sh, pause } = cx;
    world.openChest(e.id);
    hooks.sound('chest');
    const c = sh.chests.find((cc) => cc.id === e.id);
    const at = c ? world.chest([c.x, c.y]) : world.chest(`hero:${e.hero}`);
    await pause(0.35);
    if (e.gold) {
      world.fx.burst('gold', at);
      world.floatText(at.clone().setY(1), `+${e.gold}`, TEXT.gold);
      hooks.sound('gold');
    }
    if (e.relic) world.fx.burst('confetti', at);
    // a Deep Vaults chest: the gear worn from a rack, the valuables found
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
    const p = sh.props.find((pp) => pp.id === e.id);
    if (p) {
      p.sealed = true;
      world.fx.burst('seal', world.chest([p.x, p.y]));
    }
    hooks.sound('seal');
    world.shake(0.1);
    await pause(0.9);
  },

  escape: async (e, cx) => {
    const { world, hooks, sh, refreshVision } = cx;
    const who = e.who;
    const key = keyOf(who);
    hooks.sound('escape');
    await world.descend(key);
    if (who.kind === 'hero') {
      const h = sh.heroes.find((hh) => hh.id === who.id);
      if (h) h.escaped = true;
    } else if (sh.companion) sh.companion.escaped = true;
    refreshVision();
  },

  kindle: async (e, cx) => {
    const { world, hooks, sh, pause } = cx;
    const hero = `hero:${e.hero}`;
    const tile = world.brazierTile(e.id);
    if (tile) world.face(hero, tile[0], tile[1]);
    world.anim(hero, 'cast');
    if (!sh.kindled.includes(e.id)) sh.kindled.push(e.id);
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
      const p = next.props.find((pp) => pp.type === 'shrine' && !sh.props.some((q2) => q2.id === pp.id));
      if (p) {
        sh.props.push({ ...p, sealed: false });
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
    const p = sh.props.find((pp) => pp.id === e.id);
    if (p) {
      p.sealed = true;
      world.face(hero, p.x, p.y);
    }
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
  },
} satisfies Partial<Handlers>;
