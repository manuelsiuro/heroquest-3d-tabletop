// The dialogs and full-screen workspaces that open over the map, and the menu under the pointer.

import { useMemo } from 'react';
import { factsBefore } from '../../core/facts';
import { canRedo, canUndo } from '../../core/history';
import { replaceType } from '../../core/replace';
import { BalanceModal } from '../BalanceModal';
import { CampaignStudio } from '../campaign/CampaignStudio';
import { CommandPalette } from '../CommandPalette';
import { ContextMenu } from '../ContextMenu';
import { HelpDialog } from '../HelpDialog';
import { ImportExportModal } from '../ImportExportModal';
import { LibraryModal } from '../LibraryModal';
import { PiecesDialog } from '../PiecesDialog';
import { PlaytestModal } from '../PlaytestModal';
import { PlaytestSetup } from '../PlaytestSetup';
import { ReplaceDialog } from '../ReplaceDialog';
import { StoryWorkspace } from '../story/StoryWorkspace';
import { TemplatesModal } from '../TemplatesModal';
import { VersionsDialog } from '../VersionsDialog';
import type { Editor } from './useEditor';
import { isNarrow } from './useWorkspaceView';

export function AppDialogs({ ed }: { ed: Editor }) {
  const { pack, chapter, chapterIndex, quest, selection, dialogs, scenarios, studio, run, showToast } = ed;
  const { close } = dialogs;
  switch (dialogs.modal) {
    case null:
      return null;
    case 'io':
      return <ImportExportModal pack={pack} chapter={chapter} onImportPack={(p) => scenarios.open(p, 'Before an import')} onToast={showToast} onClose={close} />;
    case 'templates':
      return <TemplatesModal onLoadChapter={ed.chapters.loadTemplate} onClose={close} />;
    case 'library':
      return (
        <LibraryModal
          library={scenarios.library}
          activeId={pack.id}
          onSaveCurrent={scenarios.save}
          onOpen={scenarios.openFromLibrary}
          onDelete={scenarios.remove}
          onNew={() => {
            scenarios.openNew();
            close();
          }}
          onRestoreBundled={scenarios.restoreBundled}
          onClose={close}
        />
      );
    case 'balance':
      return <BalanceModal chapter={chapter} defaultPreset={pack.partyPreset} onPlaytestSeed={ed.playtest} onTrace={ed.measures.record} onClose={close} />;
    case 'playtest':
      return <PlaytestDialog ed={ed} />;
    case 'setup':
      return <SetupDialog ed={ed} />;
    case 'story':
      return <StoryDialog ed={ed} />;
    case 'campaign':
      return <CampaignDialog ed={ed} />;
    case 'palette':
      return (
        <CommandPalette
          pack={pack}
          chapterIndex={chapterIndex}
          run={run}
          onChapter={ed.show}
          onGoTo={(sel, at) => {
            ed.inspect(sel);
            if (at) ed.focusTile(...at);
          }}
          onMonster={(monsterType) => {
            ed.pickTool('monster');
            ed.patchOpts({ monsterType });
            ed.view.showMap();
          }}
          onClose={close}
        />
      );
    case 'help':
      return <HelpDialog onClose={close} />;
    case 'pieces':
      return <PiecesDialog saving={dialogs.saving} onTake={(f) => studio.hold(f)} onToast={showToast} onClose={close} />;
    case 'replace':
      return (
        <ReplaceDialog
          q={quest}
          selection={selection}
          onReplace={(what, from, to, sel, said) => {
            studio.keepVersion('Before a replacement');
            if (ed.editQuest((q) => replaceType(q, what, from, to, sel))) showToast(said);
          }}
          onClose={close}
        />
      );
    case 'versions':
      return (
        <VersionsDialog
          hist={ed.history.hist}
          onJump={ed.steps.jump}
          onRestore={(old, name) => {
            scenarios.open(old, 'Before going back to a version');
            close();
            showToast(`Back to “${name}”; undo returns to where you were.`);
          }}
          onToast={showToast}
          onClose={close}
        />
      );
  }
}

function PlaytestDialog({ ed: { pack, chapter, chapterIndex, dialogs } }: { ed: Editor }) {
  const facts = useMemo(() => factsBefore(pack.chapters, chapterIndex), [pack.chapters, chapterIndex]);
  const p = dialogs.playtest;
  return <PlaytestModal chapter={chapter} run={p?.run} defaultPreset={p?.preset ?? pack.partyPreset} initialSeed={p?.seed} initialFinds={p?.finds} facts={facts} onClose={dialogs.close} />;
}

function SetupDialog({ ed }: { ed: Editor }) {
  const { selection, dialogs, measures } = ed;
  return (
    <PlaytestSetup
      pack={ed.pack}
      chapter={ed.chapterIndex}
      tile={selection.kind === 'tile' ? [selection.x, selection.y] : null}
      said={measures.said}
      choices={dialogs.setup}
      onChoices={dialogs.setSetup}
      onSaid={measures.setSaid}
      onPickTile={() => {
        dialogs.close();
        ed.view.showMap();
        const back = () => dialogs.open('setup');
        ed.picking.tile((x, y) => {
          ed.setSelection({ kind: 'tile', x, y });
          back();
        }, back);
      }}
      onStart={ed.playSetup}
      onClose={dialogs.close}
    />
  );
}

function StoryDialog({ ed }: { ed: Editor }) {
  const { hist } = ed.history;
  return (
    <StoryWorkspace
      pack={ed.pack}
      chapterIndex={ed.chapterIndex}
      at={ed.dialogs.storyAt}
      canUndo={canUndo(hist)}
      canRedo={canRedo(hist)}
      editPack={ed.editPack}
      editChapter={ed.editThisChapter}
      onUndo={ed.steps.undo}
      onRedo={ed.steps.redo}
      onChapter={ed.show}
      onToast={ed.showToast}
      onClose={ed.dialogs.close}
    />
  );
}

function CampaignDialog({ ed }: { ed: Editor }) {
  const { history: { hist }, steps, dialogs, measures, view } = ed;
  const { undo, redo } = steps;
  const history = useMemo(() => ({ canUndo: canUndo(hist), canRedo: canRedo(hist), undo, redo }), [hist, undo, redo]);
  return (
    <CampaignStudio
      pack={ed.pack}
      current={ed.chapterIndex}
      tab={dialogs.studioTab}
      sim={measures.sim}
      said={measures.said}
      chapters={ed.chapters.actions}
      history={history}
      editPack={ed.editPack}
      editChapter={ed.editChapter}
      onTab={dialogs.setStudioTab}
      onSaid={measures.setSaid}
      onOpen={ed.openChapter}
      onHeat={(i) => {
        measures.setKind('body');
        if (view.viewMode === '3d') view.setViewMode('2d');
        ed.openChapter(i);
      }}
      onPlay={(i) => ed.openSetup(i, true)}
      onPackTexts={() => {
        dialogs.close();
        ed.setInspectorTab('scenario');
        if (isNarrow()) view.setPane('edit');
      }}
      onToast={ed.showToast}
      onClose={dialogs.close}
    />
  );
}

export function MapMenu({ ed }: { ed: Editor }) {
  const { studio, run } = ed;
  const { menu } = studio;
  if (!menu) return null;
  return (
    <ContextMenu
      q={ed.quest}
      at={menu}
      selection={ed.selection}
      canPick={(ref) => !studio.work.shut(ref.kind)}
      onSelect={ed.inspect}
      run={(id) => (id === 'paste' ? studio.paste(menu.tile) : run(id))}
      onClose={studio.closeMenu}
    />
  );
}
