// The bar at the top of the map: the files, the chapter, undo, the view, and playing it.

import { chapterTitle } from '../../core/conditions';
import { canRedo, canUndo } from '../../core/history';
import type { ViewMode } from '../../core/types';
import { EdIcon, type EdIconName } from '../icons';
import { MenuButton, MenuItem } from '../Menu';
import { COMMANDS, keyOf, titleOf, type CommandId } from '../shortcuts';
import type { SaveState } from '../useAutosave';
import { WorkspaceBar } from '../WorkspaceBar';
import type { Editor } from './useEditor';

const SAVE_STATES: Record<SaveState, [string, string]> = {
  saved: ['Saved', 'Saved in this browser'],
  saving: ['Saving…', 'Saving…'],
  error: ['Not saved', 'The browser’s storage is full or blocked: export the scenario to keep it'],
  elsewhere: ['Paused', 'Another tab saved its work: choose which to keep'],
};
const VIEWS: readonly ViewMode[] = ['2d', 'split', '3d'];
const VIEW_COMMANDS = { '2d': 'view2d', split: 'viewSplit', '3d': 'view3d' } as const satisfies Record<ViewMode, CommandId>;
const FILE = ['save', 'library', 'templates', 'io', 'versions'] as const satisfies readonly CommandId[];
const TESTS = ['playtest', 'playFrom', 'balance'] as const satisfies readonly CommandId[];

function CommandItems({ ids, pick, run }: { ids: readonly CommandId[]; pick(act: () => void): () => void; run(id: CommandId): void }) {
  return ids.map((id) => <MenuItem key={id} label={COMMANDS[id].label} icon={COMMANDS[id].icon} hint={keyOf(id)} onClick={pick(() => run(id))} />);
}

/** The chapter on screen, those beside it, and the list of all. */
function ChapterNav({ ed }: { ed: Editor }) {
  const { pack, chapter, chapterIndex, run } = ed;
  const step = (id: 'previousChapter' | 'nextChapter', icon: EdIconName, off: boolean) => (
    <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" disabled={off} title={titleOf(id)} aria-label={COMMANDS[id].label} onClick={() => run(id)}>
      <EdIcon name={icon} size={12} />
    </button>
  );
  return (
    <div className="ed-topbar-group ed-chapter-nav" role="group" aria-label="Chapters">
      {step('previousChapter', 'up', chapterIndex === 0)}
      <MenuButton
        label={`Chapter ${chapterIndex + 1} of ${pack.chapters.length}: ${chapterTitle(chapter)}. Choose a chapter`}
        title="Choose a chapter"
        className="ed-chapter-pill"
        face={
          <>
            <b>{chapterIndex + 1}/{pack.chapters.length}</b>
            <span className="ed-ellipsis">{chapterTitle(chapter)}</span>
            <EdIcon name="down" size={10} />
          </>
        }
      >
        {(pick) => (
          <>
            <div className="ed-menu-head">{pack.title.en || pack.id}</div>
            {pack.chapters.map((c, i) => <MenuItem key={i} label={`${i + 1}. ${chapterTitle(c)}`} icon={i === chapterIndex ? 'check' : undefined} current={i === chapterIndex} onClick={pick(() => i !== chapterIndex && ed.show(i))} />)}
            <hr />
            <CommandItems ids={['addChapter']} pick={pick} run={run} />
            <MenuItem label="Title and Texts…" icon="edit" hint={keyOf('scenarioTab')} onClick={pick(() => run('scenarioTab'))} />
            <MenuItem label="Order, Copy, Delete…" icon="campaign" hint={keyOf('campaign')} onClick={pick(() => { ed.dialogs.setStudioTab('board'); run('campaign'); })} />
          </>
        )}
      </MenuButton>
      {step('nextChapter', 'down', chapterIndex === pack.chapters.length - 1)}
    </div>
  );
}

export function TopBar({ ed }: { ed: Editor }) {
  const { history: { hist }, autosave, errors, run, view } = ed;
  const [saved, savedTitle] = SAVE_STATES[autosave.state];
  /** Why a chapter with errors is not played, or what the button does. */
  const testTitle = (id: CommandId, about: string) => (errors > 0 ? `Fix ${errors} validation error(s) first` : `${about}${keyOf(id) && ` (${keyOf(id)})`}`);
  return (
    <WorkspaceBar at="map" onGo={ed.dialogs.go}>
      <MenuButton label="File" title="Library, templates, import and export, versions" className="ed-btn ed-btn-sm" face={<><EdIcon name="library" size={13} /> File <EdIcon name="down" size={10} /></>}>
        {(pick) => <CommandItems ids={FILE} pick={pick} run={run} />}
      </MenuButton>
      <ChapterNav ed={ed} />

      <div className="ed-topbar-group">
        <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" disabled={!canUndo(hist)} onClick={() => run('undo')} title={`${titleOf('undo')} · ${hist.past.length}`} aria-label="Undo">
          <EdIcon name="undo" size={13} />
        </button>
        <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" disabled={!canRedo(hist)} onClick={() => run('redo')} title={`${titleOf('redo')} · ${hist.future.length}`} aria-label="Redo">
          <EdIcon name="redo" size={13} />
        </button>
        {(['palette', 'help'] as const).map((id) => (
          <button key={id} type="button" className={`ed-btn ed-btn-sm ed-btn-icon ed-bar-${id}`} onClick={() => run(id)} title={titleOf(id)} aria-label={COMMANDS[id].label}>
            <EdIcon name={COMMANDS[id].icon ?? 'help'} size={13} />
          </button>
        ))}
      </div>

      <span className="ed-save-state" title={savedTitle}>{saved}</span>

      <div className="ed-topbar-spacer" />

      <div className="ed-segmented ed-views" role="group" aria-label="View mode">
        {VIEWS.map((vm) => (
          <button key={vm} type="button" className={view.viewMode === vm ? 'is-active' : ''} aria-pressed={view.viewMode === vm} title={titleOf(VIEW_COMMANDS[vm])} onClick={() => view.setViewMode(vm)}>
            {vm.toUpperCase()}
          </button>
        ))}
      </div>

      <div className="ed-topbar-group ed-tests">
        <button type="button" className="ed-btn ed-test-wide" title={testTitle('balance', 'The bot plays this chapter many times')} onClick={() => run('balance')}>
          <EdIcon name="bot" size={13} /> Balance
        </button>
        <button type="button" className="ed-btn ed-test-wide" title={testTitle('playFrom', 'Play from a tile, with the company of the chapters before, or to the end of the campaign')} onClick={() => run('playFrom')}>
          Play from…
        </button>
        <button type="button" aria-label="Playtest" className={`ed-btn ed-btn-primary ${errors > 0 ? 'is-warn' : ''}`} title={testTitle('playtest', 'Playtest live in sandbox mode')} onClick={() => run('playtest')}>
          <EdIcon name="play" size={12} /> <span className="ed-test-word">Playtest</span>
        </button>
        <MenuButton label="More ways to test" title="More ways to test" className={`ed-btn ed-btn-primary ed-btn-icon ed-test-more ${errors > 0 ? 'is-warn' : ''}`} face={<EdIcon name="down" size={11} />}>
          {(pick) => <CommandItems ids={TESTS} pick={pick} run={run} />}
        </MenuButton>
      </div>
    </WorkspaceBar>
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
