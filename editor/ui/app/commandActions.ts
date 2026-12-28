// What every command of shortcuts.ts does, whether by its key, a button or the palette.

import { boundsOf } from '../../core/selecting';
import type { ToolId, ToolOptions } from '../../core/types';
import { turnScenery } from '../PlacePalettes';
import { turnFurniture } from '../ObjectPalettes';
import { COMMAND_IDS, type Actions } from '../shortcuts';
import type { EditorState } from './useEditor';

type ToolCommand = `tool.${ToolId}`;
const TOOL_COMMANDS = COMMAND_IDS.filter((id): id is ToolCommand => id.startsWith('tool.'));

export function commandActions(ed: EditorState): Actions {
  const { studio, dialogs, blueprint, viewport3d, view, opts, patchOpts, selection, tool, pickTool, chapterIndex, steps } = ed;
  const start = (startIndex: ToolOptions['startIndex']) => {
    pickTool('start');
    patchOpts({ startIndex });
  };
  const brush = (by: 1 | -1) => patchOpts({ brushSize: Math.max(1, Math.min(3, opts.brushSize + by)) as ToolOptions['brushSize'] });

  return {
    ...(Object.fromEntries(TOOL_COMMANDS.map((id) => [id, () => pickTool(id.slice(5) as ToolId)])) as Record<ToolCommand, () => void>),
    start1: () => start(0),
    start2: () => start(1),
    start3: () => start(2),
    start4: () => start(3),
    paintPath: () => {
      pickTool('paint');
      patchOpts({ paintTarget: 'path' });
    },
    brushSmaller: () => brush(-1),
    brushLarger: () => brush(1),
    undo: steps.undo,
    redo: steps.redo,
    cut: studio.cut,
    copy: () => !getSelection()?.toString() && studio.copy(),
    paste: () => studio.paste(),
    duplicate: studio.duplicate,
    delete: studio.remove,
    rotate: () => {
      // a brush that turns goes first, unless the selection is what it just placed
      const inHand = !studio.held && (tool === 'furniture' || tool === 'scenery' || tool === 'decor') && selection.kind !== tool && !(tool === 'decor' && selection.kind === 'furniture');
      if (!inHand && studio.turn('right')) return;
      patchOpts(tool === 'scenery' ? turnScenery(opts) : tool === 'decor' ? { lookRot: ((opts.lookRot + 1) % 4) as 0 | 1 | 2 | 3 } : turnFurniture(opts));
    },
    mirror: () => studio.turn('mirror'),
    place: () => studio.putDown(),
    replace: () => dialogs.open('replace'),
    pieces: () => dialogs.openPieces(null),
    savePiece: () => {
      const piece = studio.piece();
      if (piece) dialogs.openPieces(piece);
      else ed.showToast('Select an area, a room or some objects first.');
    },
    cancel: () => {
      if (ed.picking.mode) ed.picking.cancel();
      else if (studio.dropHeld() || blueprint.current?.cancel()) return;
      else if (selection.kind !== 'none') ed.setSelection({ kind: 'none' });
      else ed.setTool('select');
    },
    selectAll: studio.selectAll,
    selectAlike: studio.selectAlike,
    selectRoom: studio.selectInside,
    nudgeLeft: () => studio.nudge(-1, 0),
    nudgeRight: () => studio.nudge(1, 0),
    nudgeUp: () => studio.nudge(0, -1),
    nudgeDown: () => studio.nudge(0, 1),
    leapLeft: () => studio.nudge(-5, 0),
    leapRight: () => studio.nudge(5, 0),
    leapUp: () => studio.nudge(0, -5),
    leapDown: () => studio.nudge(0, 5),
    turnMap: () => studio.turnMap('right'),
    mirrorMap: () => studio.turnMap('mirror'),
    crop: studio.crop,
    wallOff: studio.wallOff,
    doorsRound: studio.doorsRound,
    clearObjects: studio.clearObjects,
    palette: () => dialogs.open('palette'),
    help: () => dialogs.open('help'),
    map: () => {
      dialogs.go('map');
      view.showMap();
    },
    campaign: () => dialogs.go('campaign'),
    story: () => dialogs.go('story'),
    inspector: () => ed.showTab('inspect'),
    outline: () => ed.showTab('outline'),
    questTab: () => ed.showTab('quest'),
    eventsTab: () => ed.showTab('events'),
    castTab: () => ed.showTab('cast'),
    scenarioTab: () => ed.showTab('scenario'),
    toolNames: view.toggleToolNames,
    fit: () => {
      blueprint.current?.fit();
      viewport3d.current?.wholeMap();
    },
    zoomIn: () => blueprint.current?.zoomStep(1.22),
    zoomOut: () => blueprint.current?.zoomStep(0.82),
    zoomSelection: () => {
      const box = boundsOf(ed.quest, selection);
      if (!box) return false;
      view.showMap();
      blueprint.current?.zoomTo(box);
    },
    cast: () => ed.setCastShown((v) => !v),
    minimap: studio.toggleMinimap,
    view2d: () => view.look('2d'),
    viewSplit: () => view.look('split'),
    view3d: () => view.look('3d'),
    save: ed.scenarios.save,
    versions: () => dialogs.open('versions'),
    library: () => dialogs.open('library'),
    templates: () => dialogs.open('templates'),
    io: () => dialogs.open('io'),
    balance: ed.openBalance,
    playtest: () => ed.playtest(),
    playFrom: () => ed.openSetup(chapterIndex, false),
    talks: () => dialogs.openStory({ tab: 'talks' }),
    texts: () => dialogs.openStory({ tab: 'texts' }),
    addChapter: ed.chapters.actions.onAdd,
    nextChapter: () => (chapterIndex < ed.pack.chapters.length - 1 ? ed.show(chapterIndex + 1) : false),
    previousChapter: () => (chapterIndex > 0 ? ed.show(chapterIndex - 1) : false),
  };
}
