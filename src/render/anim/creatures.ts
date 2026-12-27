// The catalogue creatures' ways (engine/traits): an ailment taking hold, a trait showing itself, a
// lord's signature move, a leap from nowhere, a hero dragged or rooted.

import { getLang, t } from '../../i18n';
import { moveOf } from '../../content/bosses';
import { monsterById } from '../../engine/queries';
import type { GameEvent } from '../../engine/types';
import type { BurstKind } from '../types';
import { omenSigns } from '../scene/omenMarks';
import { type Handlers, TEXT } from './context';

type TraitNote = Extract<GameEvent, { t: 'trait' }>['trait'];

/** How a trait shows on the creature itself: its burst and the word over its head (none: told by what follows). */
const SHOWN: Partial<Record<TraitNote, { burst: BurstKind; text?: boolean }>> = {
  regen: { burst: 'heal' },
  mend: { burst: 'mend' },
  dodge: { burst: 'mist', text: true },
  split: { burst: 'spawn', text: true },
  second: { burst: 'spawn', text: true },
  burst: { burst: 'mist', text: true },
};

export const creatures = {
  ail: async (e, cx) => {
    const key = `hero:${e.hero}` as const;
    cx.hooks.sound('chill');
    cx.world.fx.burst('mist', cx.world.chest(key));
    cx.world.floatText(cx.nameAt(key, 1), t(`ail.${e.ail}`), e.ail === 'burn' ? TEXT.tide : TEXT.alert);
    await cx.pause(0.35);
  },

  trait: async (e, cx) => {
    const { world, hooks, pause } = cx;
    const from = `monster:${e.id}` as const;
    if (!world.tileOf(from)) return;
    if (e.trait === 'breath' || e.trait === 'hex' || e.trait === 'gaze') {
      const at = e.hero ? world.tileOf(`hero:${e.hero}`) : null;
      if (at) world.face(from, at[0], at[1]);
      hooks.sound('chill');
      await cx.strike(from, 'cast');
      return;
    }
    const shown = SHOWN[e.trait];
    if (shown) {
      world.fx.burst(shown.burst, world.chest(from));
      if (shown.text) world.floatText(world.head(from), t(`fx.trait.${e.trait}`), TEXT.nothing);
      else if (e.n) world.floatText(world.head(from), `+${e.n}`, TEXT.heal);
    } else if (e.hero) world.floatText(cx.nameAt(`hero:${e.hero}`, 1), t(`fx.trait.${e.trait}`, { n: e.n ?? 1 }), TEXT.alert);
    await pause(0.35);
  },

  signature: async (e, cx) => {
    const { world, hooks, pause } = cx;
    const key = `monster:${e.id}` as const;
    const m = monsterById(cx.sh, e.id);
    const sg = m && moveOf(m);
    if (!sg) return;
    world.dropOmen(e.id);
    hooks.sound('slam');
    world.floatText(world.head(key), sg.name[getLang()], TEXT.crit, true);
    world.shake(0.12);
    await pause(world.anim(key, 'cast') * 0.7);
  },

  // the name over its head, the tiles hatched: both stay until the move falls (scene/omenMarks.ts)
  omen: async (e, cx) => {
    const { world, hooks, pause } = cx;
    const key = `monster:${e.id}` as const;
    if (e.stage === 'begin') {
      const signs = omenSigns(cx.next);
      const mine = signs.find((o) => o.id === e.id);
      const at = world.tileOf(key);
      if (at) world.frameTiles([at, ...cx.tilesXY(mine?.tiles ?? [])]);
      const d = world.anim(key, 'cast');
      hooks.sound('chant');
      world.setOmens(signs);
      await pause(Math.max(0.7, d * 0.8));
      return;
    }
    world.dropOmen(e.id);
    hooks.sound(e.stage === 'broken' ? 'fizzle' : 'slam');
    if (e.stage === 'broken') world.fx.burst('dust', world.chest(key));
    else world.anim(key, 'cast');
    world.floatText(cx.nameAt(key, 1), t(`fx.omen.${e.stage}`), e.stage === 'broken' ? TEXT.streak : TEXT.nothing, true);
    await pause(0.7);
  },

  steady: async (e, cx) => {
    const { world, hooks, pause } = cx;
    const key = `monster:${e.id}` as const;
    hooks.sound('block');
    world.floatText(cx.nameAt(key, 1), t('fx.steady'), TEXT.resisted, true);
    await pause(0.35);
  },

  blink: async (e, cx) => {
    const { world, hooks, pause, refreshVision } = cx;
    const key = `monster:${e.id}` as const;
    hooks.sound('chill');
    world.fx.burst('mist', world.chest(key));
    cx.mirror(e);
    await world.slide(key, e.x, e.y, 0.12 * cx.speed);
    refreshVision();
    world.fx.burst('mist', world.chest(key));
    await pause(0.2);
  },

  drag: async (e, cx) => {
    const { world, hooks, pause, refreshVision } = cx;
    const key = `hero:${e.hero}` as const;
    const at = world.tileOf(key);
    if (at) world.face(`monster:${e.id}`, at[0], at[1]);
    await cx.strike(`monster:${e.id}`, 'attack');
    hooks.sound('web');
    world.anim(key, 'hit');
    cx.mirror(e);
    await world.slide(key, e.x, e.y, 0.4 * cx.speed);
    refreshVision();
    await pause(0.1);
  },

  root: async (e, cx) => {
    const { world, hooks, pause } = cx;
    const key = `hero:${e.hero}` as const;
    hooks.sound('web');
    cx.mirror(e);
    world.setWebbed(key, true);
    world.anim(key, 'hit');
    world.floatText(cx.nameAt(key, 1), t('fx.rooted'), TEXT.web, true);
    await pause(0.4);
  },
} satisfies Partial<Handlers>;
