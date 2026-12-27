// What the author hid or locked in the outliner: it cannot be picked, painted over, moved or cleared.

import { useCallback, useState } from 'react';
import { KINDS, lockIds, type LockId } from '../core/objects';
import type { LayerFlags, ObjectKind, ToolId } from '../core/types';

const TILE_TOOLS: ReadonlySet<ToolId> = new Set(['paint', 'line', 'rect', 'shape', 'fill', 'corridor']);

/** A set kept as state, with a way to put a member in or take it out. */
function useLockSet(kept: unknown) {
  const [set, change] = useState(() => lockIds(kept));
  const toggle = useCallback((id: LockId) => change((was) => {
    const next = new Set(was);
    if (!next.delete(id)) next.add(id);
    return next;
  }), []);
  return [set, toggle] as const;
}

export function useLocks(prefs: { hidden?: unknown; locked?: unknown }, layers: LayerFlags, onToast: (msg: string) => void) {
  const [hidden, toggleHidden] = useLockSet(prefs.hidden);
  const [locked, toggleLocked] = useLockSet(prefs.locked);
  const shut = useCallback((k: ObjectKind) => hidden.has(k) || locked.has(k) || !layers[KINDS[k].layer], [hidden, locked, layers]);

  const refused = (id: 'tiles' | 'terrain'): boolean => {
    if (!locked.has(id)) return false;
    onToast(`The ${id === 'tiles' ? 'floors are' : 'terrain is'} locked (Outliner).`);
    return true;
  };
  return {
    hidden,
    locked,
    toggleHidden,
    toggleLocked,
    /** Whether a kind of object cannot be picked on the map. */
    shut,
    /** True (and said) when the floors are locked. */
    floorsRefused: () => refused('tiles'),
    /** True (and said) when a tool would change what is locked. */
    refuses: (tool: ToolId) => (TILE_TOOLS.has(tool) ? refused('tiles') : tool === 'terrain' && refused('terrain')),
  };
}
