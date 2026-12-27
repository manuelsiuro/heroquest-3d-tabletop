// The bar at the top: the scenario's dialogs, undo, the chapter, the view, and playing it.

import { canRedo, canUndo } from '../../core/history';
import type { ViewMode } from '../../core/types';
import { EdIcon, type EdIconName } from '../icons';
import { COMMANDS, titleOf, type CommandId } from '../shortcuts';
import type { SaveState } from '../useAutosave';
import type { Editor } from './useEditor';

const SAVE_STATES: Record<SaveState, [string, string]> = {
  saved: ['Saved', 'Saved in this browser'],
  saving: ['Saving…', 'Saving…'],
  error: ['Not saved', 'The browser’s storage is full or blocked: export the scenario to keep it'],
  elsewhere: ['Paused', 'Another tab saved its work: choose which to keep'],
};
const VIEWS: readonly ViewMode[] = ['2d', 'split', '3d'];
const DIALOGS: ReadonlyArray<{ id: CommandId; icon: EdIconName; label: string; title: string }> = [
  { id: 'campaign', icon: 'campaign', label: 'Campaign', title: 'The whole campaign: chapters, curves, simulation, publish check' },
  { id: 'library', icon: 'library', label: 'Library', title: 'Scenario Library' },
  { id: 'templates', icon: 'template', label: 'Templates', title: 'Load campaign template or generate delve floor' },
  { id: 'story', icon: 'speech', label: 'Story', title: 'Conversations, and every text in English and French' },
  { id: 'io', icon: 'download', label: 'Import / Export', title: 'Import or export: the scenario as a file, or its TypeScript and texts' },
];

export function TopBar({ ed }: { ed: Editor }) {
  const { history: { hist }, pack, chapter, chapterIndex, autosave, errors, run, view } = ed;
  const [saved, savedTitle] = SAVE_STATES[autosave.state];
  return (
    <header className="ed-topbar">
      <div className="ed-brand">
        <img className="ed-brand-mark" src="/icon.svg" alt="" width={24} height={24} />
        <div>
          <div className="ed-brand-title">Ashen Vaults</div>
          <div className="ed-brand-sub">Level & Scenario Studio</div>
        </div>
      </div>

      <div className="ed-topbar-group">
        {DIALOGS.map(({ id, icon, label, title }) => (
          <button key={id} type="button" className="ed-btn ed-btn-sm" onClick={() => run(id)} title={title}>
            <EdIcon name={icon} size={13} /> {label}
          </button>
        ))}
        <button type="button" className="ed-btn ed-btn-sm" onClick={() => run('balance')} title={errors > 0 ? `Fix ${errors} error(s) before simulating` : 'Run AI balance simulation'}>
          <EdIcon name="bot" size={13} /> Balance
        </button>
      </div>

      <div className="ed-divider" />

      <div className="ed-topbar-group">
        <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" disabled={!canUndo(hist)} onClick={() => run('undo')} title={`${titleOf('undo')} · ${hist.past.length}`} aria-label="Undo">
          <EdIcon name="undo" size={13} />
        </button>
        <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" disabled={!canRedo(hist)} onClick={() => run('redo')} title={`${titleOf('redo')} · ${hist.future.length}`} aria-label="Redo">
          <EdIcon name="redo" size={13} />
        </button>
        {(['versions', 'palette', 'help'] as const).map((id) => (
          <button key={id} type="button" className="ed-btn ed-btn-sm ed-btn-icon" onClick={() => run(id)} title={titleOf(id)} aria-label={COMMANDS[id].label}>
            <EdIcon name={COMMANDS[id].icon ?? 'help'} size={13} />
          </button>
        ))}
      </div>

      <button type="button" className="ed-chapter-pill" title={`${pack.title.en} · ${chapter.quest.id} (click to open Scenario tab)`} onClick={() => ed.setInspectorTab('scenario')}>
        <b>#{chapterIndex + 1}</b>
        <span>{chapter.i18n.title.en || chapter.quest.id}</span>
      </button>

      <span className="ed-save-state" title={savedTitle}>{saved}</span>

      <div className="ed-topbar-spacer" />

      <div className="ed-segmented" role="group" aria-label="View mode">
        {VIEWS.map((vm) => (
          <button key={vm} type="button" className={view.viewMode === vm ? 'is-active' : ''} onClick={() => view.setViewMode(vm)}>
            {vm.toUpperCase()}
          </button>
        ))}
      </div>

      <button
        type="button"
        className={`ed-btn ed-btn-primary ${errors > 0 ? 'is-warn' : ''}`}
        title={errors > 0 ? `Fix ${errors} validation error(s) before playtesting` : 'Playtest live in sandbox mode'}
        onClick={() => run('playtest')}
      >
        <EdIcon name="play" size={12} /> Playtest
      </button>
      <button type="button" className="ed-btn ed-play-from" title="Play from a tile, with the company of the chapters before, or to the end of the campaign" onClick={() => run('playFrom')}>
        Play from…
      </button>
    </header>
  );
}

/** Two tabs hold the same storage: the author chooses whose work stays. */
export function ElsewhereNotice({ ed }: { ed: Editor }) {
  if (ed.autosave.state !== 'elsewhere') return null;
  return (
    <div className="ed-elsewhere" role="alert">
      <EdIcon name="warn" size={13} />
      <span>Another tab of the editor saved its work after this one. Nothing is saved here until you choose.</span>
      <button type="button" className="ed-btn ed-btn-sm" onClick={ed.scenarios.takeOtherTab}>Load the other tab’s</button>
      <button type="button" className="ed-btn ed-btn-sm" onClick={ed.autosave.keep}>Keep this one</button>
    </div>
  );
}
