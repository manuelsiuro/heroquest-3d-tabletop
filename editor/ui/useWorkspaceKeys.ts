// The keys of a workspace that covers the map editor (the story, the campaign).

import { useEffect } from 'react';
import { commandFor } from './shortcuts';
import { WORKSPACES, type Workspace } from './WorkspaceBar';

/** Escape leaves the field first, then the workspace; undo and redo, except in a field: one undoes its own typing; and the keys of the workspaces. */
export function useWorkspaceKeys(keys: { onGo(to: Workspace): void; onUndo(): void; onRedo(): void }): void {
  const { onGo, onUndo, onRedo } = keys;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const field = (e.target as HTMLElement).closest?.<HTMLElement>('input, textarea, select');
      if (e.key === 'Escape') {
        if (field) field.blur();
        else onGo('map');
        return;
      }
      if (field) return;
      const id = commandFor(e);
      const to = WORKSPACES.find((w) => w === id);
      if (to) onGo(to);
      else if (id === 'undo') onUndo();
      else if (id === 'redo') onRedo();
      else return;
      e.preventDefault();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [onGo, onUndo, onRedo]);
}
