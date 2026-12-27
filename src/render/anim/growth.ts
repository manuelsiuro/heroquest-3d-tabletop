// A delve hero's experience: the points rise over them, a new level is a moment of its own (a
// shaft of light, a banner), and a chosen gain glints, as does a class skill come back.

import { t } from '../../i18n';
import type { HeroClass } from '../../engine/types';
import { heroById } from '../../engine/queries';
import { TEXT, type AnimCtx, type Handlers } from './context';

/** The hero's figure, when it stands on the board to show anything over. */
const standing = (cx: AnimCtx, id: HeroClass) => {
  const h = heroById(cx.next, id);
  const key = `hero:${id}` as const;
  return h && h.alive && !h.escaped && cx.world.has(key) ? key : null;
};

/** A hero's small gain (a trinket, a stat grown): a glint at the chest, sparkles at the head. */
export async function heroGlint(cx: AnimCtx, hero: string) {
  const { world, hooks, pause } = cx;
  world.fx.burst('glint', world.chest(hero));
  world.fx.burst('sparkle', world.head(hero).setY(world.head(hero).y - 0.25));
  hooks.sound('found');
  await pause(0.4);
}

export const growth = {
  xp: (e, cx) => {
    const hero = standing(cx, e.hero);
    // no pause: the points drift up while the blow or the find plays on
    if (hero) cx.world.floatText(cx.nameAt(hero, 2), t('fx.xp', { n: e.amount }), TEXT.xp);
  },

  levelUp: async (e, cx) => {
    const { world, hooks, pause } = cx;
    const hero = standing(cx, e.hero);
    if (hero) {
      world.fx.burst('shaft', world.chest(hero));
      world.anim(hero, 'cheer');
    }
    hooks.sound('offer');
    await hooks.banner(t('xp.banner', { hero: t(`hero.${e.hero}.name`), n: e.level }), 'victory');
    await pause(0.2);
  },

  skillBack: async (e, cx) => {
    const hero = standing(cx, e.hero);
    if (hero) await heroGlint(cx, hero);
  },

  grow: async (e, cx) => {
    const hero = standing(cx, e.hero);
    if (hero) await heroGlint(cx, hero);
  },
} satisfies Partial<Handlers>;
