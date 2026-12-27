// The scenario on screen goes to the browser's storage by itself, a moment after each change.

import { useCallback, useEffect, useRef, useState } from 'react';
import { freeAutoSnapshots } from '../core/snapshots';
import { EDITOR_KEYS, saveActiveScenario } from '../core/storage';
import type { ScenarioPack } from '../../src/scenario/pack';

/** `elsewhere`: another tab saved its own work over this one's. */
export type SaveState = 'saved' | 'saving' | 'error' | 'elsewhere';

const DELAY_MS = 350;

export function useAutosave(pack: ScenarioPack, onRefused: () => void) {
  const [state, setState] = useState<SaveState>('saved');
  /** The scenario as the storage holds it, as far as this tab knows. */
  const stored = useRef(pack);
  const live = useRef(pack);
  live.current = pack;
  /** Another tab holds the storage: nothing is written until the author chooses. */
  const away = useRef(false);

  const save = useCallback((): boolean => {
    const now = live.current;
    if (now === stored.current) return true;
    if (away.current) return false;
    // the scenario comes before its automatic versions when the browser is full
    if (!saveActiveScenario(now) && !(freeAutoSnapshots() && saveActiveScenario(now))) return false;
    stored.current = now;
    return true;
  }, []);

  useEffect(() => {
    if (away.current) return;
    if (pack === stored.current) return setState('saved');
    setState('saving');
    const t = setTimeout(() => {
      // the other tab saved while this one waited: the author chooses first
      if (away.current) return;
      const ok = save();
      setState(ok ? 'saved' : 'error');
      if (!ok) onRefused();
    }, DELAY_MS);
    return () => clearTimeout(t);
  }, [pack, save, onRefused]);

  useEffect(() => {
    // leaving: what still waits is written now, and only work that cannot be kept asks to stay
    const onUnload = (e: BeforeUnloadEvent) => {
      if (save()) return;
      e.preventDefault();
      e.returnValue = '';
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key !== EDITOR_KEYS.active || e.newValue === null) return;
      away.current = true;
      setState('elsewhere');
    };
    addEventListener('beforeunload', onUnload);
    addEventListener('pagehide', save);
    addEventListener('storage', onStorage);
    return () => {
      removeEventListener('beforeunload', onUnload);
      removeEventListener('pagehide', save);
      removeEventListener('storage', onStorage);
    };
  }, [save]);

  return {
    state,
    /** This tab's work it is: the storage takes it, and the other tab is told. */
    keep: () => {
      away.current = false;
      stored.current = { ...live.current };
      const ok = save();
      setState(ok ? 'saved' : 'error');
      if (!ok) onRefused();
    },
    /** `taken`: the other tab's work, now open here too. */
    yield: (taken: ScenarioPack) => {
      away.current = false;
      stored.current = taken;
    },
  };
}
