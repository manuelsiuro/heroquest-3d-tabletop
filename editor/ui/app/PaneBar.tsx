import { EdIcon, type EdIconName } from '../icons';
import type { Editor } from './useEditor';
import type { Pane } from './useWorkspaceView';

const PANES: ReadonlyArray<{ id: Pane; label: string; icon: EdIconName }> = [
  { id: 'map', label: 'Map', icon: 'fit' },
  { id: '3d', label: '3D', icon: 'eye' },
  { id: 'tools', label: 'Tools', icon: 'paint' },
  { id: 'edit', label: 'Edit', icon: 'layers' },
];

/** The bar at the foot of a narrow screen, which shows one panel at a time. */
export function PaneBar({ ed: { view, selection } }: { ed: Editor }) {
  const { pane } = view;
  return (
    <nav className="ed-panes" aria-label="Panels">
      {PANES.map(({ id, label, icon }) => (
        <button
          key={id}
          type="button"
          className={pane === id ? 'is-active' : ''}
          aria-pressed={pane === id}
          onClick={() => {
            if (id === 'map' || id === '3d') view.look(id === 'map' ? '2d' : '3d');
            else view.setPane(id);
          }}
        >
          <EdIcon name={icon} size={18} />
          {label}
          {id === 'edit' && pane !== 'edit' && selection.kind !== 'none' && <i aria-hidden="true" />}
        </button>
      ))}
    </nav>
  );
}
