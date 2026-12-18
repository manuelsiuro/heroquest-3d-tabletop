// The Deep Vaults' own monsters: a gloom weaver's web and the hero it holds, a stonehide hulk
// throwing a hero back, a murk wraith's chill.

import { t } from '../../i18n';
import { type Handlers, TEXT } from './context';

export const delve = {
  web: async (e, cx) => {
    const { world, hooks, sh, pause } = cx;
    const from = `monster:${e.id}`;
    const to = `hero:${e.hero}`;
    const at = world.tileOf(to);
    if (at) world.face(from, at[0], at[1]);
    const d = world.anim(from, 'shoot');
    await pause(d * 0.5);
    hooks.sound('web');
    const flight = world.fx.bolt('web', world.chest(from), world.chest(to));
    await pause(flight * 0.9);
    const h = sh.heroes.find((x) => x.id === e.hero);
    if (h) h.webbed = sh.round + 1;
    world.setWebbed(to, true);
    world.anim(to, 'hit');
    world.floatText(world.head(to), t('fx.webbed'), TEXT.web, true);
    await pause(0.45);
  },

  stuck: async (e, cx) => {
    const { world, hooks, pause } = cx;
    const key = `hero:${e.hero}`;
    hooks.sound('web');
    world.anim(key, 'hit');
    world.floatText(world.head(key), t('fx.stuck'), TEXT.web);
    await pause(0.5);
  },

  knock: async (e, cx) => {
    const { world, hooks, o, pause, speed, nameAt, refreshVision, setPos } = cx;
    const key = `hero:${e.hero}`;
    hooks.sound('slam');
    world.shake(0.18);
    if (!o.reducedMotion) world.hitStop(0.08);
    if (e.slam) {
      // nowhere to go: slammed into whatever is behind
      world.fx.burst('dust', world.chest(key));
      world.floatText(nameAt(key, 1), t('fx.slam'), TEXT.alert, true);
      await pause(0.35);
      return;
    }
    setPos({ kind: 'hero', id: e.hero }, e.x, e.y);
    await world.slide(key, e.x, e.y, 0.28 * speed);
    world.fx.burst('dust', world.chest(key));
    refreshVision();
    await pause(0.15);
  },

  chill: async (e, cx) => {
    const { world, hooks, sh, pause, nameAt } = cx;
    const key = `hero:${e.hero}`;
    const h = sh.heroes.find((x) => x.id === e.hero);
    if (h) h.mind -= e.amount;
    hooks.sound('chill');
    world.fx.burst('mist', world.chest(key));
    world.floatText(nameAt(key, 1), t('fx.chill', { n: e.amount }), TEXT.chill);
    await pause(0.45);
  },
} satisfies Partial<Handlers>;
