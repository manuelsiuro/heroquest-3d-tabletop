// The scenario being edited, with its undo steps. Every change goes through here.

import { useCallback, useMemo, useRef, useState } from 'react';
import { createHistory, jumpHistory, pushHistory, redoHistory, resetCoalesce, undoHistory, type History } from '../core/history';
import type { ScenarioChapter, ScenarioPack } from '../../src/scenario/pack';

export function usePackHistory(initial: () => ScenarioPack) {
  const [hist, setHist] = useState(() => createHistory(initial()));
  // The truth between two renders: a fast drag makes several edits before React shows the first,
  // and the caller needs at once what its edit gave (the index of a new object, say).
  const live = useRef(hist);

  /** Puts a new history in place; false when it is the one already there. */
  const apply = useCallback((next: History<ScenarioPack>) => {
    if (next === live.current) return false;
    live.current = next;
    setHist(next);
    return true;
  }, []);

  const actions = useMemo(() => {
    const editPack = (change: (p: ScenarioPack) => ScenarioPack, coalesceKey?: string) => {
      const h = live.current;
      const next = change(h.present);
      return next !== h.present && apply(pushHistory(h, { ...next, updatedAt: Date.now() }, { coalesceKey }));
    };
    return {
      /** Edits with the same key, one after the other, make one undo step. True when something changed. */
      editPack,
      editChapter: (idx: number, change: (c: ScenarioChapter) => ScenarioChapter, coalesceKey?: string) =>
        editPack((p) => {
          const next = change(p.chapters[idx]);
          return next === p.chapters[idx] ? p : { ...p, chapters: p.chapters.map((c, i) => (i === idx ? next : c)) };
        }, coalesceKey && `${idx}:${coalesceKey}`),
      undo: () => apply(undoHistory(live.current)),
      redo: () => apply(redoHistory(live.current)),
      /** The scenario as the last edit left it, before the next render. */
      current: () => live.current.present,
      /** Several steps back (below zero) or forward at once. */
      jump: (steps: number) => apply(jumpHistory(live.current, steps)),
      /** The next edit starts a new undo step, whatever its key. */
      endStroke: () => apply(resetCoalesce(live.current)),
    };
  }, [apply]);

  return { hist, ...actions };
}
