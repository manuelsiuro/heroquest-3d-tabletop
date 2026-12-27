// Something to be picked on the map for a card or a dialog: the next click on the plan answers it.

import { useCallback, useRef, useState } from 'react';
import type { PickTarget } from '../blueprint/useMapPointer';

interface Pick {
  mode: PickTarget['kind'];
  take(target: PickTarget): void;
  /** Where a cancelled pick goes back to, when it came from a dialog. */
  back?(): void;
}

export function usePicking(onCancelled: () => void) {
  const asked = useRef<Pick | null>(null);
  const [mode, setMode] = useState<Pick['mode'] | null>(null);
  const ask = (pick: Pick) => {
    asked.current = pick;
    setMode(pick.mode);
  };
  /** Forgets what was asked. */
  const drop = useCallback(() => {
    const pick = asked.current;
    asked.current = null;
    setMode(null);
    return pick;
  }, []);
  return {
    mode,
    drop,
    door: (take: (doorId: string) => void) => ask({ mode: 'door', take: (t) => t.kind === 'door' && take(t.doorId) }),
    tile: (take: (x: number, y: number) => void, back?: () => void) => ask({ mode: 'tile', take: (t) => t.kind === 'tile' && take(t.x, t.y), back }),
    answer: (target: PickTarget) => drop()?.take(target),
    cancel: () => {
      const pick = drop();
      if (pick?.back) pick.back();
      else onCancelled();
    },
  };
}
