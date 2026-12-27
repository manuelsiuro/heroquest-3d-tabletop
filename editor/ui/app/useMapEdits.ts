// What the plain tools do on the plan, from the canvas's clicks and strokes to the scenario.

import { useRef } from 'react';
import type { QuestDef } from '../../../src/engine/types';
import { sampleTile } from '../../core/eyedropper';
import { paintRect } from '../../core/grid';
import { eraseAtTile, moveEntity, toggleOrPlaceDoor } from '../../core/ops';
import { moveScenery } from '../../core/places';
import { paintTerrainTile } from '../../core/terrain';
import { applyTool, brushChar, brushTheme, type ToolUse } from '../../core/tools';
import type { Selection, ToolId, ToolOptions } from '../../core/types';
import type { StrokeHost } from '../blueprint/toolStrokes';
import type { MapStudio } from '../useMapStudio';

interface MapEditDeps {
  quest: QuestDef;
  tool: ToolId;
  opts: ToolOptions;
  selection: Selection;
  studio: MapStudio;
  editQuest(change: (q: QuestDef) => QuestDef, coalesceKey?: string): boolean;
  setTool(t: ToolId): void;
  patchOpts(p: Partial<ToolOptions>): void;
  /** Selects, with the inspector left as it is. */
  setSelection(sel: Selection): void;
  /** Selects and shows the object's card. */
  inspect(sel: Selection): void;
  onToast(msg: string): void;
}

export function useMapEdits(deps: MapEditDeps): Pick<StrokeHost, 'onPickEdge' | 'onTile' | 'onRectCommit' | 'onMoveEntity' | 'onEyedrop'> {
  const { quest, tool, opts, selection, studio, editQuest, patchOpts, setSelection, inspect, onToast } = deps;
  /** The map as it was when the building being dragged was taken. */
  const taken = useRef<{ stroke: string; from: QuestDef } | null>(null);

  const erase = (x: number, y: number, stroke?: string) => {
    if (tool === 'terrain') editQuest((q) => paintTerrainTile(q, x, y, null, opts.brushSize), stroke);
    else editQuest((q) => eraseAtTile(q, x, y, (what) => (what === 'terrain' ? studio.locked.has(what) : studio.work.shut(what))), stroke);
  };

  return {
    onPickEdge: (x, y, d) => {
      let index: number | null = null;
      editQuest((q) => {
        const res = toggleOrPlaceDoor(q, x, y, d, opts.doorPreset, opts.doorLock);
        index = res.index;
        return res.quest;
      });
      if (index === null) setSelection({ kind: 'none' });
      else inspect({ kind: 'door', index });
    },

    onTile: (x, y, how) => {
      if (studio.refuses(tool)) return;
      if (how.erase || tool === 'erase') return erase(x, y, how.stroke);
      let use: Omit<ToolUse, 'quest'> = {};
      editQuest((q) => {
        const { quest: next, ...rest } = applyTool(q, tool, x, y, opts, selection);
        use = rest;
        return next;
      }, how.stroke);
      if (use.placed) inspect(use.placed);
      if (use.selection) setSelection(use.selection);
      if (use.opts) patchOpts(use.opts);
      if (use.said) onToast(use.said);
    },

    onRectCommit: (x0, y0, x1, y1) => {
      if (!studio.refuses('rect')) editQuest((q) => paintRect(q, x0, y0, x1, y1, brushChar(opts), brushTheme(opts)));
    },

    onMoveEntity: (sel, x, y, stroke) =>
      void editQuest((q) => {
        if (sel.kind !== 'scenery') return moveEntity(q, sel, x, y);
        // from where the drag began: what it passes over on its way stays as it was
        if (taken.current?.stroke !== stroke) taken.current = { stroke, from: q };
        const { from } = taken.current;
        const moved = moveScenery(from, sel.index, x, y);
        const home = from.scenery?.[sel.index];
        return moved === from && (home?.x !== x || home.y !== y) ? q : moved;
      }, stroke),

    onEyedrop: (x, y) => {
      const sample = sampleTile(quest, x, y);
      deps.setTool(sample.tool);
      patchOpts(sample.opts);
      onToast(`Sampled ${sample.label}`);
    },
  };
}
