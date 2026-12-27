// The keys of a workspace that covers the map editor (the story, the campaign).

import { useEffect } from 'react';

/** Escape leaves the field first, then the workspace; undo and redo, except in a field: one undoes its own typing. */
export function useWorkspaceKeys(keys: { onClose(): void; onUndo(): void; onRedo(): void }): void {
  const { onClose, onUndo, onRedo } = keys;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const field = (e.target as HTMLElement).closest?.<HTMLElement>('input, textarea, select');
      if (e.key === 'Escape') {
        if (field) field.blur();
        else onClose();
      } else if ((e.metaKey || e.ctrlKey) && !field && (e.code === 'KeyZ' || e.code === 'KeyY')) {
        e.preventDefault();
        if (e.code === 'KeyY' || e.shiftKey) onRedo();
        else onUndo();
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [onClose, onUndo, onRedo]);
}
