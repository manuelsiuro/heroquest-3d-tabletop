// The panels on both sides of the map: the tools, and the inspector with its tabs.

import { renameObject } from '../../core/selecting';
import type { ObjectRef } from '../../core/types';
import { CastPanel } from '../CastPanel';
import { InspectorPanel } from '../InspectorPanel';
import { MapToolPanel } from '../MapToolPanel';
import { Outliner } from '../Outliner';
import { ToolPalette } from '../ToolPalette';
import type { Editor } from './useEditor';

export function ToolSide({ ed }: { ed: Editor }) {
  const { tool, studio, run } = ed;
  return (
    <ToolPalette
      quest={ed.quest}
      who={ed.who}
      selection={ed.selection}
      tool={tool}
      opts={ed.opts}
      quality={ed.view.quality}
      cacheEpoch={ed.cacheEpoch}
      hidePreview={ed.dialogs.modal === 'playtest'}
      names={ed.view.namesShown}
      onNames={ed.view.toggleToolNames}
      onUseOnMap={ed.view.showMap}
      onTool={ed.pickTool}
      onOpts={ed.patchOpts}
      mapPanel={<MapToolPanel tool={tool} doorsOpen={studio.doorsOpen} onDoorsOpen={studio.setDoorsOpen} run={run} />}
      onNewBridge={() => {
        ed.setSelection({ kind: 'none' });
        ed.patchOpts({ pieceType: 'bridge' });
        ed.setTool('piece');
        ed.showToast('Click a floor tile to place a new bridge');
      }}
    />
  );
}

export function InspectorSide({ ed }: { ed: Editor }) {
  const { quest, selection, studio, picking, showToast, focusTile, view } = ed;
  const rename = (ref: ObjectRef, id: string) => {
    let reason: string | undefined;
    ed.editThisChapter((c) => {
      const res = renameObject(c, ref, id);
      reason = res.reason;
      return res.chapter ?? c;
    });
    if (reason) showToast(reason);
  };
  return (
    <InspectorPanel
      pack={ed.pack}
      chapterIndex={ed.chapterIndex}
      selection={selection}
      tab={ed.inspectorTab}
      castPanel={<CastPanel quest={quest} cast={ed.cast} seed={ed.castSeed} shown={ed.castShown} onSeed={ed.setCastSeed} onShown={ed.setCastShown} onPlaytest={(seed) => ed.playtest(seed)} onFocusTile={focusTile} />}
      outliner={<Outliner q={quest} who={ed.who} issues={ed.issues} selection={selection} studio={studio} onSelect={ed.setSelection} onFocusTile={focusTile} onRename={rename} />}
      run={ed.run}
      onJoinRooms={studio.joinRooms}
      onTab={ed.setInspectorTab}
      edit={ed.editQuest}
      editChapter={ed.editThisChapter}
      editPack={ed.editPack}
      chapters={ed.chapters.actions}
      onStory={ed.dialogs.openStory}
      tools={{
        onSelect: ed.inspect,
        onDuplicate: studio.duplicate,
        onDelete: studio.remove,
        onShowEvents: () => ed.setInspectorTab('events'),
        onFocusTile: focusTile,
        onPickTriggerSpawn: (id) => {
          ed.patchOpts({ activeTriggerId: id });
          ed.setTool('triggerSpawn');
          view.showMap();
          showToast(`Click tiles to add spawns for "${id}"`);
        },
        onPickDoor: (picked) => {
          picking.door(picked);
          view.showMap();
          showToast('Click any door on the 2D blueprint to link it');
        },
        onPickTile: (picked) => {
          picking.tile(picked);
          view.showMap();
          showToast('Click a floor tile on the 2D blueprint');
        },
      }}
    />
  );
}
