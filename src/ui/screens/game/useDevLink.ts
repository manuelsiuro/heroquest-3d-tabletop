import { useEffect, useRef, type RefObject } from 'react';
import { devBridge } from '../../../dev/bridge';
import { devStep } from '../../../engine/devOps';
import type { HeroClass } from '../../../engine/types';
import type { World } from '../../../render/scene/world';
import type { Board } from './board';
import type { QuestEnd } from './questEnd';
import type { QuestTable } from './useQuestPlay';

/** The developer drawer (dev server only) runs its cheats through the same path as the player's actions. `changed`: what it shows has changed. */
export function useDevLink(o: { world: RefObject<Board | null>; table: QuestTable; openLevelUp(id: HeroClass): void; onEnd(end: QuestEnd): void }, changed: readonly unknown[]) {
  const latest = useRef(o);
  latest.current = o;
  const { world, table } = o;
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    devBridge.game = {
      state: table.state,
      // (the drawer is for the 3D table)
      world: () => world.current as World | null,
      busy: table.busy,
      run: async (fn) => {
        if (table.busy()) return 'busy';
        const prev = table.state();
        if (prev.phase === 'won' || prev.phase === 'lost') return 'the quest is over';
        const res = devStep(prev, fn);
        if (res.error) return res.error;
        await table.play(prev, res);
        return null;
      },
      openLevelUp: (id) => latest.current.openLevelUp(id),
    };
    // and the browser console (README): the table, the state, a won quest
    const globals = {
      __world: world.current,
      __state: table.state,
      __win: () => latest.current.onEnd(table.over({ ...structuredClone(table.state()), phase: 'won' })),
    };
    Object.assign(window, globals);
    devBridge.changed();
    return () => {
      for (const k of Object.keys(globals)) delete (window as unknown as Record<string, unknown>)[k];
      devBridge.game = null;
      devBridge.pick = null;
      devBridge.changed();
    };
  }, [world, table]);
  useEffect(() => {
    if (import.meta.env.DEV) devBridge.changed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, changed);
}
