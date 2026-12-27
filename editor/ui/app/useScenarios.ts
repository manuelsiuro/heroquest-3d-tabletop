// The scenarios as wholes: another one opened, the other tab's work, the library.

import { useState } from 'react';
import { deleteLibraryPack, loadLibrary, restoreBundledLibrary, upsertLibraryPack } from '../../../src/scenario/library';
import type { ScenarioPack } from '../../../src/scenario/pack';
import { createBlankScenario } from '../../core/grid';
import { loadActiveScenario } from '../../core/storage';
import type { useAutosave } from '../useAutosave';
import type { usePackHistory } from '../usePackHistory';

export const STORAGE_FULL = 'Not saved: the browser’s storage is full or blocked.';

interface ScenarioDeps {
  pack: ScenarioPack;
  chapterIndex: number;
  history: ReturnType<typeof usePackHistory>;
  autosave: ReturnType<typeof useAutosave>;
  show(chapter: number): void;
  keepVersion(name: string): void;
  /** Another scenario took the place of the one that was open. */
  onAnother(): void;
  onToast(msg: string): void;
}

export function useScenarios({ pack, chapterIndex, history, autosave, show, keepVersion, onAnother, onToast }: ScenarioDeps) {
  const [library, setLibrary] = useState<ScenarioPack[]>(() => loadLibrary());

  const open = (next: ScenarioPack, why = 'Before opening another') => {
    keepVersion(why);
    history.editPack(() => next);
    // the same scenario from a file or an older version: its chapter stays on screen
    if (next.id === pack.id) return show(chapterIndex);
    show(0);
    onAnother();
  };
  return {
    open,
    takeOtherTab: () => {
      const { pack: theirs, error } = loadActiveScenario();
      if (!theirs) return onToast(error ?? 'There is nothing to load.');
      open(theirs, 'Before loading the other tab’s work');
      autosave.yield(history.current());
    },
    library,
    openFromLibrary: (p: ScenarioPack) => {
      open(p);
      onToast(`Opened "${p.title.en}"`);
    },
    openNew: () => {
      open(createBlankScenario());
      onToast('Created new scenario pack');
    },
    save: () => {
      const res = upsertLibraryPack(pack);
      setLibrary(res.packs);
      onToast(res.ok ? `Saved "${pack.title.en || pack.id}" to Library` : STORAGE_FULL);
    },
    remove: (id: string) => {
      const res = deleteLibraryPack(id);
      setLibrary(res.packs);
      onToast(res.ok ? 'Deleted pack' : STORAGE_FULL);
    },
    restoreBundled: () => {
      const res = restoreBundledLibrary();
      setLibrary(res.packs);
      onToast(!res.ok ? STORAGE_FULL : res.added > 0 ? `Restored ${res.added} starter pack(s)` : 'All starter packs are already in the library');
    },
  };
}
