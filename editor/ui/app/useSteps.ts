// Undo and redo on screen: what was selected at a step comes back with it, on the map it was selected on.

import { useCallback, useEffect, useRef } from 'react';
import type { ScenarioPack } from '../../../src/scenario/pack';
import { chapterAfterStep } from '../../core/chapters';
import type { Selection } from '../../core/types';
import type { usePackHistory } from '../usePackHistory';

interface StepDeps {
  history: ReturnType<typeof usePackHistory>;
  chapterIndex: number;
  selection: Selection;
  show(chapter: number): void;
  onSelect(sel: Selection): void;
  onToast(msg: string): void;
}

export function useSteps({ history, chapterIndex, selection, show, onSelect, onToast }: StepDeps) {
  const { hist, current, undo, redo, jump } = history;
  const selected = useRef(new WeakMap<ScenarioPack, { chapter: number; selection: Selection }>());
  useEffect(() => {
    selected.current.set(hist.present, { chapter: chapterIndex, selection });
  }, [hist.present, chapterIndex, selection]);

  const step = useCallback(
    (move: () => boolean, said: string) => {
      const was = current();
      if (!move()) return;
      const now = current();
      const then = selected.current.get(now);
      // what was undone must be seen: another chapter's change brings that chapter on screen
      const at = then && was.id !== now.id ? then.chapter : chapterAfterStep(was, now, chapterIndex);
      if (at !== chapterIndex) show(at);
      onSelect(then?.chapter === at ? then.selection : { kind: 'none' });
      onToast(at === chapterIndex ? said : `${said}: chapter ${at + 1}`);
    },
    [current, chapterIndex, show, onSelect, onToast]
  );
  return {
    undo: useCallback(() => step(undo, 'Undo'), [step, undo]),
    redo: useCallback(() => step(redo, 'Redo'), [step, redo]),
    jump: (steps: number) => step(() => jump(steps), steps < 0 ? 'Went back' : 'Went forward'),
  };
}
