// The turn's flow: phase banners, victory and defeat, messages.

import { inVaults } from '../../content/world/openAir';
import { messageKey, t } from '../../i18n';
import type { Handlers } from './context';
import { ritualProgress } from '../scene/pieces';

export const flow = {
  // the monsters' initiative roll shows in the interface only
  monsterRoll: () => {},

  message: async (e, cx) => {
    const { hooks } = cx;
    hooks.sound('alert');
    await hooks.banner(t(messageKey(e.key, cx.next.questId)), 'danger');
  },

  // its words are on the event card (ui/screens/game/useFeedback.ts)
  echo: (_, { hooks }) => hooks.sound('found'),

  phase: async (e, cx) => {
    const { world, hooks, sh, next } = cx;
    cx.mirror(e);
    if (e.phase === 'enemies') {
      world.setActive(null, false);
      if (cx.travelling) return;
      hooks.sound('enemyTurn');
      await hooks.banner(t(inVaults(next.questId) ? 'hud.enemyTurn' : 'hud.enemyTurn.open'), 'danger');
    } else {
      for (const h of next.heroes) {
        world.setWard(`hero:${h.id}`, false);
        world.setGuard(`hero:${h.id}`, false);
      }
      // rituals under way glow brighter: they complete on the cultist's next turn
      for (const m of sh.monsters) if (m.alive && m.ritual !== undefined) world.ritualProgress(m.id, ritualProgress(e.round, m.ritual));
      if (cx.travelling) return;
      hooks.sound('round');
      await hooks.banner(t('hud.round', { n: e.round }), 'info');
    }
  },

  won: async (e, cx) => {
    const { world, hooks, next, pause } = cx;
    cx.mirror(e);
    hooks.sound('victory');
    for (const h of next.heroes) if (h.alive && !h.escaped) world.anim(`hero:${h.id}`, 'cheer');
    world.fx.burst('confetti', world.chest(`hero:${next.active}`));
    await pause(1.2);
  },

  lost: async (e, cx) => {
    const { hooks, pause } = cx;
    cx.mirror(e);
    hooks.sound('defeat');
    await pause(1.2);
  },
} satisfies Partial<Handlers>;
