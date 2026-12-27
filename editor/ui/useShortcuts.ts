// The key handler: one for the whole editor, driven by the table in shortcuts.ts.

import { useEffect, useRef } from 'react';
import { commandFor, type Actions } from './shortcuts';

/** Runs the commands' keys while `on`; a field being typed in keeps its own. */
export function useShortcuts(actions: Actions, on: boolean) {
  const live = useRef(actions);
  live.current = actions;
  useEffect(() => {
    if (!on) return;
    const onKey = (e: KeyboardEvent) => {
      const at = e.target instanceof HTMLElement ? e.target : null;
      const id = commandFor(e);
      if (!id) return;
      if (at?.closest('input, textarea, select, [role="menu"]') && id !== 'palette') return;
      // Enter on a button presses it
      if (id === 'place' && at?.closest('button, a')) return;
      if (live.current[id]() !== false) e.preventDefault();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [on]);
}
