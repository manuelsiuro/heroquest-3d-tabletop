// Main Ashen Vaults Level Editor & Scenario Studio workspace.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { QuestDef } from '../../src/engine/types';
import { castOf } from '../core/cast';
import * as chaptersOf from '../core/chapters';
import { chapterTitle } from '../core/conditions';
import { MONSTER_CATALOG, SCENERY_CATALOG } from '../core/catalog';
import { factsBefore } from '../core/facts';
import { moveFolk, moveScenery, placeFolk, placeScenery, rotateScenery } from '../core/places';
import {
  createBlankScenario,
  ensureUniqueId,
  floodFillTile,
  mapSize,
  paintRect,
  paintTile,
  resolveChar,
  stampRoomShape,
} from '../core/grid';
import { sampleTile } from '../core/eyedropper';
import { canRedo, canUndo } from '../core/history';
import {
  addTriggerSpawn,
  duplicateSelection,
  entitiesAtTile,
  eraseAtTile,
  moveChest,
  moveCompanion,
  moveExit,
  moveFurniture,
  moveKey,
  moveMonster,
  movePiece,
  moveProp,
  moveSidequest,
  moveStart,
  moveTrader,
  moveTrap,
  placeChest,
  placeFurniture,
  placeKey,
  placeMonster,
  placePiece,
  placeProp,
  placeTrader,
  placeTrap,
  removeSelection,
  rotateFurniture,
  setCompanionTile,
  setExitTile,
  setStartTile,
  toggleBridgeTile,
  toggleOrPlaceDoor,
} from '../core/ops';
import {
  deleteLibraryPack,
  loadActiveScenario,
  loadLibrary,
  loadPrefs,
  restoreBundledLibrary,
  saveActiveScenario,
  savePrefs,
  upsertLibraryPack,
} from '../core/storage';
import { paintTerrainTile } from '../core/terrain';
import {
  DEFAULT_LAYERS,
  type DoorSide,
  type EditorIssue,
  type LayerFlags,
  type PartyPreset,
  type QuickFixId,
  type ScenarioChapter,
  type ScenarioPack,
  type Selection,
  type StoryPlace,
  type ToolId,
  type ToolOptions,
  type ViewMode,
} from '../core/types';
import { applyQuickFix, computeReachability, diagnoseChapter } from '../core/validate';
import { BlueprintCanvas, type BlueprintHandle } from './BlueprintCanvas';
import type { PlaytestRun } from '../runtime/playtestRun';
import type { Trace } from '../runtime/trace';
import { CampaignStudio, type StudioTab } from './campaign/CampaignStudio';
import { useCampaignSim } from './campaign/useCampaignSim';
import { CastPanel } from './CastPanel';
import { HeatBar, heatOf, type HeatKind } from './HeatBar';
import { EdIcon, type EdIconName } from './icons';
import { InspectorPanel, type InspectorTab } from './InspectorPanel';
import { BalanceModal, ImportExportModal, LibraryModal, TemplatesModal } from './Modals';
import { PlaytestModal } from './PlaytestModal';
import { StoryWorkspace } from './story/StoryWorkspace';
import { PlaytestSetup } from './PlaytestSetup';
import { turnScenery } from './PlacePalettes';
import { ToolPalette } from './ToolPalette';
import { usePackHistory } from './usePackHistory';
import { ValidationDrawer } from './ValidationDrawer';
import { Viewport3D, type Viewport3DHandle } from './Viewport3D';

const INITIAL_OPTS: ToolOptions = {
  paintTarget: 'room',
  roomLetter: 'A',
  roomTheme: 'hall',
  brushSize: 1,
  shape: 'circle',
  shapeW: 7,
  shapeH: 7,
  shapeVariant: 0,
  doorPreset: 'wood',
  doorLock: 'iron',
  monsterType: 'goblin',
  monsterBoss: false,
  monsterFixed: false,
  monsterBand: '',
  chestGold: 50,
  chestBounty: false,
  traderType: 'smith',
  folkId: 'innkeeper',
  sceneryKind: 'cottage',
  sceneryW: 3,
  sceneryH: 3,
  sceneryFace: 'S',
  furnitureType: 'table',
  furnitureW: 2,
  furnitureH: 1,
  furnitureRot: 0,
  trapType: 'spear',
  propType: 'ward_altar',
  terrainType: 'water',
  pieceType: 'barrel',
  pieceDoor: '',
  pieceHidden: false,
  keyColor: 'iron',
  startIndex: 0,
  activeTriggerId: null,
};

const STORAGE_FULL = 'Not saved: the browser’s storage is full or blocked.';

type ActiveModal = null | 'io' | 'templates' | 'library' | 'balance' | 'playtest' | 'setup' | 'campaign' | 'story';

function isSelectionValid(q: QuestDef, sel: Selection): boolean {
  switch (sel.kind) {
    case 'none':
    case 'tile':
    case 'room':
      return true;
    case 'door':
      return sel.index >= 0 && sel.index < q.doors.length;
    case 'monster':
      return sel.index >= 0 && sel.index < q.monsters.length;
    case 'chest':
      return sel.index >= 0 && sel.index < q.chests.length;
    case 'trader':
      return sel.index >= 0 && sel.index < (q.traders?.length ?? 0);
    case 'folk':
      return sel.index >= 0 && sel.index < (q.folk?.length ?? 0);
    case 'scenery':
      return sel.index >= 0 && sel.index < (q.scenery?.length ?? 0);
    case 'furniture':
      return sel.index >= 0 && sel.index < q.furniture.length;
    case 'trap':
      return sel.index >= 0 && sel.index < q.traps.length;
    case 'prop':
      return sel.index >= 0 && sel.index < (q.props?.length ?? 0);
    case 'piece':
      return sel.index >= 0 && sel.index < (q.pieces?.length ?? 0);
    case 'key':
      return sel.index >= 0 && sel.index < (q.keys?.length ?? 0);
    case 'start':
      return sel.index >= 0 && sel.index < q.start.length;
    case 'exit':
      return Boolean(q.exit);
    case 'companion':
      return Boolean(q.companion);
    case 'trigger':
      return sel.index >= 0 && sel.index < (q.triggers?.length ?? 0);
    case 'sidequest':
      return sel.index >= 0 && sel.index < (q.sidequests?.length ?? 0);
  }
}

type Pane = 'map' | '3d' | 'tools' | 'edit';
const PANES: Array<{ id: Pane; label: string; icon: EdIconName }> = [
  { id: 'map', label: 'Map', icon: 'fit' },
  { id: '3d', label: '3D', icon: 'eye' },
  { id: 'tools', label: 'Tools', icon: 'paint' },
  { id: 'edit', label: 'Edit', icon: 'layers' },
];
/** Room for one panel only (the same width as in editor.css). */
const narrow = () => matchMedia('(max-width: 760px)').matches;

export function EditorApp() {
  const initialPrefs = useMemo(() => loadPrefs(), []);
  const [loaded] = useState(loadActiveScenario);
  const { hist, editPack, editChapter, undo, redo, endStroke } = usePackHistory(() => loaded.pack ?? createBlankScenario());
  const pack = hist.present;
  const [chapterIndex, setChapterIndex] = useState(0);
  const safeChapterIndex = Math.min(Math.max(0, chapterIndex), pack.chapters.length - 1);
  const chapter = pack.chapters[safeChapterIndex];

  const [tool, setTool] = useState<ToolId>('select');
  const [opts, setOpts] = useState<ToolOptions>(INITIAL_OPTS);
  const [selection, setSelection] = useState<Selection>({ kind: 'none' });
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('inspect');
  const [layers, setLayers] = useState<LayerFlags>({ ...DEFAULT_LAYERS, ...initialPrefs.layers });
  const [viewMode, setViewMode] = useState<ViewMode>(narrow() ? '2d' : (initialPrefs.viewMode ?? 'split'));
  /** A narrow screen shows one panel at a time over the map (the bar at the foot, editor.css). */
  const [pane, setPane] = useState<Pane>('map');
  const [splitRatio, setSplitRatio] = useState(0.52);
  const [quality, setQuality] = useState<'low' | 'medium' | 'high'>(initialPrefs.quality ?? 'medium');
  const [workLight, setWorkLight] = useState<boolean>(initialPrefs.workLight ?? true);
  const [showFog, setShowFog] = useState<boolean>(initialPrefs.showFog ?? false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [modal, setModal] = useState<ActiveModal>(null);
  const [storyAt, setStoryAt] = useState<StoryPlace>({ tab: 'talks' });
  const [playtestCfg, setPlaytestCfg] = useState<{ seed: number; preset: PartyPreset; finds: boolean; run?: PlaytestRun } | null>(null);
  const [studioTab, setStudioTab] = useState<StudioTab>('board');
  /** The answers a simulated company gives in conversations (the facts they add). */
  const [said, setSaid] = useState<string[]>([]);
  /** What the simulated games did on each map, by quest id, and the map they were played on. */
  const [heats, setHeats] = useState<Record<string, { quest: QuestDef; trace: Trace; games: number }>>({});
  const [heatKind, setHeatKind] = useState<HeatKind | null>(null);
  const [playWhole, setPlayWhole] = useState(false);
  const sim = useCampaignSim(([report]) =>
    setHeats((prev) => ({ ...prev, ...Object.fromEntries(report.chapters.flatMap((c, i) => (c.games ? [[report.pack.chapters[i].quest.id, { quest: report.pack.chapters[i].quest, trace: c.trace, games: c.games }]] : []))) })),
  );
  const [castSeed, setCastSeed] = useState(1);
  const [castShown, setCastShown] = useState(false);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved');
  const [pickMode, setPickMode] = useState<'door' | 'tile' | null>(null);
  const pickCbRef = useRef<((target: { kind: 'door'; doorId: string } | { kind: 'tile'; x: number; y: number }) => void) | null>(null);
  const [cacheEpoch, setCacheEpoch] = useState(0);
  const prev3dActiveRef = useRef<boolean>(false);
  const [library, setLibrary] = useState<ScenarioPack[]>(() => loadLibrary());
  const viewportsRef = useRef<HTMLDivElement>(null);
  const blueprintRef = useRef<BlueprintHandle>(null);
  const viewport3dRef = useRef<Viewport3DHandle>(null);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400 + 40 * Math.max(0, msg.length - 60));
  }, []);
  useEffect(() => {
    if (loaded.error) showToast(loaded.error);
  }, [loaded, showToast]);

  // Bump cacheEpoch when Viewport3D or PlaytestModal unmounts so ModelPreview3D reloads shared caches
  const is3dActive = (viewMode === '3d' || viewMode === 'split') && modal !== 'playtest';
  useEffect(() => {
    if (prev3dActiveRef.current && !is3dActive) setCacheEpoch((n) => n + 1);
    prev3dActiveRef.current = is3dActive;
  }, [is3dActive]);
  const prevModalRef = useRef<ActiveModal>(modal);
  useEffect(() => {
    if (prevModalRef.current === 'playtest' && modal !== 'playtest') setCacheEpoch((n) => n + 1);
    prevModalRef.current = modal;
  }, [modal]);

  // Keep selection valid after undo/redo/erase/resize/delete
  useEffect(() => {
    if (!isSelectionValid(chapter.quest, selection)) {
      setSelection({ kind: 'none' });
    }
  }, [chapter.quest, selection]);

  // Clear stale activeTriggerId if that trigger was deleted
  useEffect(() => {
    if (opts.activeTriggerId && !(chapter.quest.triggers ?? []).some((t) => t.id === opts.activeTriggerId)) {
      setOpts((prev) => ({ ...prev, activeTriggerId: null }));
    }
  }, [chapter.quest.triggers, opts.activeTriggerId]);

  const known = useMemo(() => factsBefore(pack.chapters, safeChapterIndex), [pack.chapters, safeChapterIndex]);
  const issues = useMemo(() => diagnoseChapter(chapter, pack), [chapter, pack]);
  const cast = useMemo(() => (castShown || inspectorTab === 'cast' ? castOf(chapter.quest, castSeed) : null), [chapter.quest, castSeed, castShown, inspectorTab]);
  const mapCast = castShown ? cast : null;
  const reachability = useMemo(
    () => (layers.reachability ? computeReachability(chapter.quest) : null),
    [chapter.quest, layers.reachability]
  );

  // Autosave with dirty state & beforeunload protection
  const savePendingRef = useRef(false);
  useEffect(() => {
    savePendingRef.current = true;
    setSaveState('saving');
    const t = setTimeout(() => {
      const ok = saveActiveScenario(pack);
      savePendingRef.current = false;
      setSaveState(ok ? 'saved' : 'error');
      if (!ok) showToast(STORAGE_FULL);
    }, 350);
    return () => clearTimeout(t);
  }, [pack, showToast]);

  useEffect(() => {
    const onUnload = (e: BeforeUnloadEvent) => {
      if (savePendingRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, []);

  useEffect(() => {
    savePrefs({ viewMode, layers, quality, workLight, showFog });
  }, [viewMode, layers, quality, workLight, showFog]);

  const editThisChapter = useCallback(
    (change: (c: ScenarioChapter) => ScenarioChapter, coalesceKey?: string) => editChapter(safeChapterIndex, change, coalesceKey),
    [editChapter, safeChapterIndex]
  );
  const editQuest = useCallback(
    (change: (q: QuestDef) => QuestDef, coalesceKey?: string) =>
      editThisChapter((c) => {
        const quest = change(c.quest);
        return quest === c.quest ? c : { ...c, quest };
      }, coalesceKey),
    [editThisChapter]
  );
  /** Another pack, or another chapter, comes on screen. */
  const show = useCallback((idx: number) => {
    setChapterIndex(idx);
    setSelection({ kind: 'none' });
    setPickMode(null);
    pickCbRef.current = null;
  }, []);

  const patchOpts = useCallback((p: Partial<ToolOptions>) => {
    setOpts((prev) => ({ ...prev, ...p }));
  }, []);

  const savePackToLibrary = useCallback(() => {
    const res = upsertLibraryPack(pack);
    setLibrary(res.packs);
    if (res.ok) showToast(`Saved "${pack.title.en || pack.id}" to Library`);
    else showToast(STORAGE_FULL);
  }, [pack, showToast]);

  const selectAndInspect = useCallback((sel: Selection) => {
    setSelection(sel);
    if (sel.kind !== 'none' && sel.kind !== 'tile') setInspectorTab('inspect');
  }, []);

  const handleDuplicateSelection = useCallback(() => {
    let copy: Selection = selection;
    const done = editQuest((q) => {
      const res = duplicateSelection(q, selection);
      copy = res.selection;
      return res.quest;
    });
    if (!done) {
      if (selection.kind === 'folk' || selection.kind === 'scenery') showToast('No room for another one, or nobody left to place.');
      return;
    }
    selectAndInspect(copy);
    showToast('Duplicated');
  }, [editQuest, selection, selectAndInspect, showToast]);

  const deleteSelection = useCallback(() => {
    if (selection.kind === 'none' || selection.kind === 'tile' || selection.kind === 'room') return;
    editQuest((q) => removeSelection(q, selection));
    setSelection({ kind: 'none' });
  }, [editQuest, selection]);

  const handlePickEdge = useCallback(
    (x: number, y: number, d: DoorSide) => {
      let placedIdx: number | null = null;
      editQuest((q) => {
        const res = toggleOrPlaceDoor(q, x, y, d, opts.doorPreset, opts.doorLock);
        placedIdx = res.index;
        return res.quest;
      });
      if (placedIdx !== null) selectAndInspect({ kind: 'door', index: placedIdx });
      else setSelection({ kind: 'none' });
    },
    [opts.doorPreset, opts.doorLock, editQuest, selectAndInspect]
  );

  const applyToolAt = useCallback(
    (x: number, y: number, coalesceKey?: string, rightClick = false) => {
      if (rightClick || tool === 'erase') {
        if (tool === 'terrain' && rightClick) {
          editQuest((q) => paintTerrainTile(q, x, y, null, opts.brushSize), coalesceKey);
          return;
        }
        editQuest((q) => eraseAtTile(q, x, y), coalesceKey);
        return;
      }
      const place = (kind: 'monster' | 'chest' | 'trader' | 'folk' | 'furniture' | 'trap' | 'prop' | 'piece' | 'key', put: (q: QuestDef) => { quest: QuestDef; index: number }) => {
        let index = -1;
        editQuest((q) => {
          const res = put(q);
          index = res.index;
          return res.quest;
        });
        if (index >= 0) selectAndInspect({ kind, index });
      };
      switch (tool) {
        case 'paint': {
          const ch = resolveChar(opts.paintTarget, opts.roomLetter);
          editQuest(
            (q) => paintTile(q, x, y, ch, opts.brushSize, opts.paintTarget === 'room' ? opts.roomTheme : undefined),
            coalesceKey
          );
          break;
        }
        case 'shape': {
          editQuest((q) =>
            stampRoomShape(q, x, y, opts.shape, opts.shapeW, opts.shapeH, opts.shapeVariant, opts.roomLetter, opts.roomTheme)
          );
          break;
        }
        case 'fill': {
          const ch = resolveChar(opts.paintTarget, opts.roomLetter);
          editQuest((q) => floodFillTile(q, x, y, ch, opts.paintTarget === 'room' ? opts.roomTheme : undefined));
          break;
        }
        case 'monster':
          place('monster', (q) => placeMonster(q, x, y, opts.monsterType, { boss: opts.monsterBoss, key: opts.monsterKey, fixed: opts.monsterFixed, band: opts.monsterBand }));
          break;
        case 'chest':
          place('chest', (q) => placeChest(q, x, y, { gold: opts.chestGold, kind: opts.chestKind, bounty: opts.chestBounty }));
          break;
        case 'trader':
          place('trader', (q) => placeTrader(q, x, y, opts.traderType));
          break;
        case 'folk':
          place('folk', (q) => placeFolk(q, x, y, opts.folkId));
          break;
        case 'scenery': {
          let index = -1;
          editQuest((q) => {
            const res = placeScenery(q, x, y, opts.sceneryKind, { w: opts.sceneryW, h: opts.sceneryH, face: opts.sceneryFace });
            index = res?.index ?? -1;
            return res?.quest ?? q;
          });
          if (index >= 0) selectAndInspect({ kind: 'scenery', index });
          else showToast(`No room for a ${SCENERY_CATALOG[opts.sceneryKind].label.toLowerCase()} here: something stands in its way, or the map ends.`);
          break;
        }
        case 'furniture':
          place('furniture', (q) => placeFurniture(q, x, y, opts.furnitureType, { w: opts.furnitureW, h: opts.furnitureH, rot: opts.furnitureRot }));
          break;
        case 'trap':
          place('trap', (q) => placeTrap(q, x, y, opts.trapType));
          break;
        case 'prop':
          place('prop', (q) => placeProp(q, x, y, opts.propType));
          break;
        case 'terrain': {
          editQuest((q) => paintTerrainTile(q, x, y, opts.terrainType, opts.brushSize), coalesceKey);
          break;
        }
        case 'piece': {
          if (opts.pieceType === 'bridge' && selection.kind === 'piece' && chapter.quest.pieces?.[selection.index]?.type === 'bridge') {
            editQuest((q) => toggleBridgeTile(q, selection.index, x, y));
            break;
          }
          place('piece', (q) => placePiece(q, x, y, opts.pieceType, { door: opts.pieceDoor || undefined, hidden: opts.pieceHidden || undefined }));
          break;
        }
        case 'key':
          place('key', (q) => placeKey(q, x, y, opts.keyColor));
          break;
        case 'start': {
          editQuest((q) => setStartTile(q, opts.startIndex, x, y));
          selectAndInspect({ kind: 'start', index: opts.startIndex });
          patchOpts({ startIndex: ((opts.startIndex + 1) % 4) as 0 | 1 | 2 | 3 });
          break;
        }
        case 'exit': {
          let placed = false;
          editQuest((q) => {
            const next = setExitTile(q, x, y);
            placed = Boolean(next.exit);
            return next;
          });
          setSelection(placed ? { kind: 'exit' } : { kind: 'none' });
          break;
        }
        case 'companion': {
          let placed = false;
          editQuest((q) => {
            const next = setCompanionTile(q, x, y);
            placed = Boolean(next.companion);
            return next;
          });
          setSelection(placed ? { kind: 'companion' } : { kind: 'none' });
          break;
        }
        case 'triggerSpawn': {
          const trId = opts.activeTriggerId ?? chapter.quest.triggers?.[0]?.id;
          if (!trId || !(chapter.quest.triggers ?? []).some((t) => t.id === trId)) {
            showToast('Add a trigger in the Events tab first.');
            return;
          }
          editQuest((q) => addTriggerSpawn(q, trId, opts.monsterType, x, y));
          showToast(`Added ${MONSTER_CATALOG[opts.monsterType].label} spawn to "${trId}"`);
          break;
        }
      }
    },
    [tool, opts, selection, chapter.quest, editQuest, selectAndInspect, patchOpts, showToast]
  );

  const handleRectCommit = useCallback(
    (x0: number, y0: number, x1: number, y1: number) => {
      const ch = resolveChar(opts.paintTarget, opts.roomLetter);
      editQuest((q) => paintRect(q, x0, y0, x1, y1, ch, opts.paintTarget === 'room' ? opts.roomTheme : undefined));
    },
    [opts, editQuest]
  );

  const houseDrag = useRef<{ key: string; from: QuestDef } | null>(null);
  const handleMoveEntity = useCallback(
    (sel: Selection, x: number, y: number, moveOpts?: { coalesceKey?: string }) => {
      const ck = moveOpts?.coalesceKey ?? `move:${sel.kind}:${'index' in sel ? sel.index : 0}`;
      editQuest((q) => {
        switch (sel.kind) {
          case 'monster':
            return moveMonster(q, sel.index, x, y);
          case 'chest':
            return moveChest(q, sel.index, x, y);
          case 'trader':
            return moveTrader(q, sel.index, x, y);
          case 'folk':
            return moveFolk(q, sel.index, x, y);
          case 'scenery': {
            // from where the drag began: what it passes over on its way stays as it was
            if (houseDrag.current?.key !== ck) houseDrag.current = { key: ck, from: q };
            const { from } = houseDrag.current;
            const moved = moveScenery(from, sel.index, x, y);
            const home = from.scenery?.[sel.index];
            return moved === from && (home?.x !== x || home.y !== y) ? q : moved;
          }
          case 'furniture':
            return moveFurniture(q, sel.index, x, y);
          case 'trap':
            return moveTrap(q, sel.index, x, y);
          case 'prop':
            return moveProp(q, sel.index, x, y);
          case 'piece':
            return movePiece(q, sel.index, x, y);
          case 'key':
            return moveKey(q, sel.index, x, y);
          case 'sidequest':
            return moveSidequest(q, sel.index, x, y);
          case 'start':
            return moveStart(q, sel.index, x, y);
          case 'exit':
            return moveExit(q, x, y);
          case 'companion':
            return moveCompanion(q, x, y);
          default:
            return q;
        }
      }, ck);
    },
    [editQuest]
  );

  const handleEyedrop = useCallback(
    (x: number, y: number) => {
      const sample = sampleTile(chapter.quest, x, y);
      setTool(sample.tool);
      patchOpts(sample.opts);
      showToast(`Sampled ${sample.label}`);
    },
    [chapter.quest, patchOpts, showToast]
  );

  const undoStep = useCallback(() => {
    if (undo()) showToast('Undo');
  }, [undo, showToast]);
  const redoStep = useCallback(() => {
    if (redo()) showToast('Redo');
  }, [redo, showToast]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (modal) return;
      if ((e.target as HTMLElement)?.closest('input, textarea, select')) return;

      if (e.key === 'Escape') {
        if (pickMode) {
          setPickMode(null);
          pickCbRef.current = null;
          showToast('Pick cancelled');
        } else if (selection.kind !== 'none') {
          setSelection({ kind: 'none' });
        } else {
          setTool('select');
        }
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.code === 'KeyZ') {
        e.preventDefault();
        if (e.shiftKey) redoStep();
        else undoStep();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.code === 'KeyY') {
        e.preventDefault();
        redoStep();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.code === 'KeyS') {
        e.preventDefault();
        savePackToLibrary();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.code === 'KeyD') {
        e.preventDefault();
        handleDuplicateSelection();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const map: Record<string, () => void> = {
        KeyV: () => setTool('select'),
        KeyB: () => setTool('paint'),
        KeyR: () => setTool('rect'),
        KeyS: () => setTool('shape'),
        KeyG: () => setTool('fill'),
        KeyE: () => setTool('erase'),
        KeyI: () => setTool('eyedropper'),
        KeyD: () => setTool('door'),
        KeyM: () => setTool('monster'),
        KeyC: () => setTool('chest'),
        KeyH: () => setTool('trader'),
        KeyJ: () => setTool('folk'),
        KeyY: () => setTool('scenery'),
        KeyL: () => setCastShown((v) => !v),
        KeyF: () => setTool('furniture'),
        KeyT: () => setTool('trap'),
        KeyP: () => setTool('prop'),
        KeyO: () => setTool('terrain'),
        KeyW: () => setTool('piece'),
        KeyK: () => setTool('key'),
        KeyX: () => setTool('exit'),
        KeyN: () => setTool('companion'),
        KeyU: () => setTool('triggerSpawn'),
        BracketLeft: () => patchOpts({ brushSize: Math.max(1, opts.brushSize - 1) as 1 | 2 | 3 }),
        BracketRight: () => patchOpts({ brushSize: Math.min(3, opts.brushSize + 1) as 1 | 2 | 3 }),
        Digit0: () => {
          blueprintRef.current?.fit();
          viewport3dRef.current?.wholeMap();
        },
        Digit1: () => { setTool('start'); patchOpts({ startIndex: 0 }); },
        Digit2: () => { setTool('start'); patchOpts({ startIndex: 1 }); },
        Digit3: () => { setTool('start'); patchOpts({ startIndex: 2 }); },
        Digit4: () => { setTool('start'); patchOpts({ startIndex: 3 }); },
        KeyQ: () => {
          if (selection.kind === 'furniture') editQuest((q) => rotateFurniture(q, selection.index));
          else if (selection.kind === 'scenery') editQuest((q) => rotateScenery(q, selection.index));
          else if (tool === 'scenery') setOpts((o) => ({ ...o, ...turnScenery(o) }));
          else patchOpts({ furnitureW: opts.furnitureH, furnitureH: opts.furnitureW, furnitureRot: ((opts.furnitureRot + 1) % 4) as 0 | 1 | 2 | 3 });
        },
        Delete: deleteSelection,
        Backspace: deleteSelection,
      };
      const fn = map[e.code];
      if (fn) {
        e.preventDefault();
        fn();
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [modal, pickMode, undoStep, redoStep, savePackToLibrary, handleDuplicateSelection, deleteSelection, patchOpts, selection, opts.brushSize, opts.furnitureW, opts.furnitureH, opts.furnitureRot, tool, editQuest, showToast]);

  // Debug handle
  useEffect(() => {
    const api = {
      pack: () => pack,
      chapter: () => chapter,
      issues: () => issues,
      setViewMode,
      setModal,
      setTool,
      setTab: setInspectorTab,
      openTemplates: () => setModal('templates'),
    };
    Object.assign(window, { __editor: api });
    return () => {
      delete (window as unknown as Record<string, unknown>).__editor;
    };
  }, [pack, chapter, issues]);

  // Draggable splitter handler
  const startSplitDrag = (e: React.PointerEvent) => {
    e.preventDefault();
    const wrap = viewportsRef.current;
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    const onMove = (ev: PointerEvent) => {
      const ratio = (ev.clientX - rect.left) / Math.max(1, rect.width);
      setSplitRatio(Math.max(0.22, Math.min(0.78, ratio)));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const openPack = (next: ScenarioPack) => {
    editPack(() => next);
    show(0);
  };

  // Chapter management
  const addChapter = () => {
    editPack(chaptersOf.addChapter);
    show(pack.chapters.length);
    showToast(`Added chapter ${pack.chapters.length + 1}`);
  };
  const duplicateChapter = (idx: number) => {
    editPack((p) => chaptersOf.duplicateChapter(p, idx));
    show(idx + 1);
  };
  const deleteChapter = (idx: number) => {
    if (!editPack((p) => chaptersOf.deleteChapter(p, idx))) return;
    if (idx <= safeChapterIndex) show(Math.max(0, safeChapterIndex - 1));
    showToast(`Deleted "${chapterTitle(pack.chapters[idx])}": Undo brings it back`);
  };
  const moveChapterTo = (from: number, to: number) => {
    if (!editPack((p) => chaptersOf.moveChapter(p, from, to))) return;
    // the chapter on screen stays there, wherever it went
    const order = pack.chapters.map((_, i) => i).filter((i) => i !== from);
    order.splice(to, 0, from);
    show(order.indexOf(safeChapterIndex));
  };
  const chapterActions = { onSelect: show, onAdd: addChapter, onDuplicate: duplicateChapter, onDelete: deleteChapter, onMoveTo: moveChapterTo };

  const handleLoadTemplate = (ch: ScenarioChapter, mode: 'replace' | 'add') => {
    const at = mode === 'add' ? pack.chapters.length : safeChapterIndex;
    const id = ensureUniqueId(ch.quest.id, pack.chapters.filter((_, i) => i !== at).map((c) => c.quest.id));
    const loaded: ScenarioChapter = { ...ch, quest: { ...ch.quest, id, order: mode === 'add' ? at : ch.quest.order } };
    editPack((p) => ({ ...p, chapters: [...p.chapters.slice(0, at), loaded, ...p.chapters.slice(at + 1)] }));
    show(at);
    showToast(`${mode === 'add' ? 'Added' : 'Loaded'} "${id}"`);
  };

  const handleQuickFix = (fixId: QuickFixId) => {
    const done = editThisChapter((c) => applyQuickFix(c, fixId));
    showToast(done ? 'Applied quick fix' : 'Nothing here can be fixed automatically: please change it by hand.');
  };

  /** On a narrow screen: back to the plan, to see or pick something on it. */
  const showMap = () => {
    if (!narrow()) return;
    setPane('map');
    setViewMode('2d');
  };
  const focusTile = (x: number, y: number) => {
    showMap();
    blueprintRef.current?.focusTile(x, y);
    viewport3dRef.current?.focusTile(x, y);
  };

  const closeStory = useCallback(() => setModal(null), []);
  const openStory = (at: StoryPlace) => {
    setStoryAt(at);
    setModal('story');
  };

  const handleJump = (issue: EditorIssue) => {
    if (issue.story) openStory(issue.story);
    if (issue.selection) selectAndInspect(issue.selection);
    if (issue.tile) focusTile(...issue.tile);
  };

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const { w: mapW, h: mapH } = mapSize(chapter.quest);
  const fitKey = `${pack.id}:${safeChapterIndex}:${mapW}x${mapH}`;

  const measured = heats[chapter.quest.id];
  // a map of another size has other tiles
  const heat = measured && mapSize(measured.quest).w === mapW && mapSize(measured.quest).h === mapH ? measured : null;
  const heatShown = useMemo(() => (heat && heatKind ? heatOf(heat.trace, heatKind) : null), [heat, heatKind]);

  /** Chapter `i` with what is wrong with its map, or null when it can be played. */
  const faultOf = (i: number) => (diagnoseChapter(pack.chapters[i], pack).some((x) => x.severity === 'error') ? `Chapter ${i + 1} has errors: mend them before playing.` : null);
  const openSetup = (i: number, whole: boolean) => {
    const fault = pack.chapters.map((_, k) => (k === i || (whole && k > i) ? faultOf(k) : null)).find(Boolean);
    if (fault) return showToast(fault);
    if (i !== safeChapterIndex) show(i);
    setPlayWhole(whole);
    setModal('setup');
  };
  const startSetup = (seed: number, run: PlaytestRun) => {
    setPlaytestCfg({ seed, preset: pack.partyPreset, finds: true, run });
    setModal('playtest');
  };
  const openStudio = (tab: StudioTab) => {
    setStudioTab(tab);
    setModal('campaign');
  };
  const closeStudio = useCallback(() => setModal(null), []);
  const studioHistory = useMemo(() => ({ canUndo: canUndo(hist), canRedo: canRedo(hist), undo: undoStep, redo: redoStep }), [hist, undoStep, redoStep]);
  /** Out of the studio, to a chapter's map and what is to be seen on it. */
  const openChapter = (i: number, issue?: EditorIssue) => {
    setModal(null);
    if (i !== safeChapterIndex) show(i);
    showMap();
    if (!issue) return;
    // once the chapter's map is on screen
    setTimeout(() => {
      if (issue.selection) selectAndInspect(issue.selection);
      if (issue.tile) blueprintRef.current?.focusTile(...issue.tile);
    }, 0);
  };

  const tryOpenPlaytest = (seed = 42, preset: PartyPreset = pack.partyPreset, finds = true) => {
    if (errorCount > 0) {
      setDrawerOpen(true);
      showToast(`Fix ${errorCount} validation error(s) before playtesting.`);
      return;
    }
    setPlaytestCfg({ seed, preset, finds });
    setModal('playtest');
  };

  const tryOpenBalance = () => {
    if (errorCount > 0) {
      setDrawerOpen(true);
      showToast(`Fix ${errorCount} validation error(s) before running balance simulation.`);
      return;
    }
    setModal('balance');
  };

  return (
    <div className="ed-shell" data-pane={pane}>
      {/* Top Studio Bar */}
      <header className="ed-topbar">
        <div className="ed-brand">
          <img className="ed-brand-mark" src="/icon.svg" alt="" width={24} height={24} />
          <div>
            <div className="ed-brand-title">Ashen Vaults</div>
            <div className="ed-brand-sub">Level & Scenario Studio</div>
          </div>
        </div>

        <div className="ed-topbar-group">
          <button type="button" className="ed-btn ed-btn-sm" onClick={() => openStudio(studioTab)} title="The whole campaign: chapters, curves, simulation, publish check">
            <EdIcon name="campaign" size={13} /> Campaign
          </button>
          <button type="button" className="ed-btn ed-btn-sm" onClick={() => setModal('library')} title="Scenario Library">
            <EdIcon name="library" size={13} /> Library
          </button>
          <button type="button" className="ed-btn ed-btn-sm" onClick={() => setModal('templates')} title="Load campaign template or generate delve floor">
            <EdIcon name="template" size={13} /> Templates
          </button>
          <button type="button" className="ed-btn ed-btn-sm" onClick={() => openStory({ tab: 'talks' })} title="Conversations, and every text in English and French">
            <EdIcon name="speech" size={13} /> Story
          </button>
          <button type="button" className="ed-btn ed-btn-sm" onClick={() => setModal('io')} title="Import or Export scenario & TS/i18n code">
            <EdIcon name="download" size={13} /> Export
          </button>
          <button
            type="button"
            className="ed-btn ed-btn-sm"
            onClick={tryOpenBalance}
            title={errorCount > 0 ? `Fix ${errorCount} error(s) before simulating` : 'Run AI balance simulation'}
          >
            <EdIcon name="bot" size={13} /> Balance
          </button>
        </div>

        <div className="ed-divider" />

        <div className="ed-topbar-group">
          <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" disabled={!canUndo(hist)} onClick={undoStep} title={`Undo (${hist.past.length}) · Ctrl/Cmd+Z`}>
            <EdIcon name="undo" size={13} />
          </button>
          <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" disabled={!canRedo(hist)} onClick={redoStep} title={`Redo (${hist.future.length}) · Ctrl/Cmd+Shift+Z`}>
            <EdIcon name="redo" size={13} />
          </button>
        </div>

        <button
          type="button"
          className="ed-chapter-pill"
          title={`${pack.title.en} · ${chapter.quest.id} (click to open Scenario tab)`}
          onClick={() => setInspectorTab('scenario')}
        >
          <b>#{safeChapterIndex + 1}</b>
          <span>{chapter.i18n.title.en || chapter.quest.id}</span>
        </button>

        <span className="ed-save-state" title={saveState === 'error' ? 'Storage quota exceeded' : saveState === 'saving' ? 'Autosaving…' : 'Saved locally'}>
          {saveState === 'saving' ? 'Saving…' : saveState === 'error' ? 'Save Err' : 'Saved'}
        </span>

        <div className="ed-topbar-spacer" />

        <div className="ed-segmented" role="group" aria-label="View mode">
          {(['2d', 'split', '3d'] as ViewMode[]).map((vm) => (
            <button key={vm} type="button" className={viewMode === vm ? 'is-active' : ''} onClick={() => setViewMode(vm)}>
              {vm.toUpperCase()}
            </button>
          ))}
        </div>

        <button
          type="button"
          className={`ed-btn ed-btn-primary ${errorCount > 0 ? 'is-warn' : ''}`}
          title={errorCount > 0 ? `Fix ${errorCount} validation error(s) before playtesting` : 'Playtest live in sandbox mode'}
          onClick={() => tryOpenPlaytest()}
        >
          <EdIcon name="play" size={12} /> Playtest
        </button>
        <button type="button" className="ed-btn" title="Play from a tile, with the company of the chapters before, or to the end of the campaign" onClick={() => openSetup(safeChapterIndex, false)}>
          Play from…
        </button>
      </header>

      {/* Main Workspace */}
      <div className="ed-workspace">
        <ToolPalette
          quest={chapter.quest}
          selection={selection}
          tool={tool}
          opts={opts}
          quality={quality}
          cacheEpoch={cacheEpoch}
          hidePreview={modal === 'playtest'}
          onTool={setTool}
          onOpts={patchOpts}
          onNewBridge={() => {
            setSelection({ kind: 'none' });
            patchOpts({ pieceType: 'bridge' });
            setTool('piece');
            showToast('Click a floor tile to place a new bridge');
          }}
        />

        <main className="ed-center">
          <div ref={viewportsRef} className="ed-viewports">
            {(viewMode === '2d' || viewMode === 'split') && (
              <div className="ed-pane-slot" style={{ flex: viewMode === 'split' ? `${splitRatio} 1 0` : '1 1 0' }}>
                <BlueprintCanvas
                  ref={blueprintRef}
                  quest={chapter.quest}
                  fitKey={fitKey}
                  tool={tool}
                  toolOpts={opts}
                  selection={selection}
                  layers={layers}
                  reachability={reachability}
                  cast={mapCast}
                  heat={heatShown}
                  pickMode={pickMode}
                  onToggleLayer={(k) => setLayers((prev) => ({ ...prev, [k]: !prev[k] }))}
                  onSelect={selectAndInspect}
                  onPickEdge={handlePickEdge}
                  onPickTarget={(target) => {
                    pickCbRef.current?.(target);
                    pickCbRef.current = null;
                    setPickMode(null);
                  }}
                  onCancelPick={() => {
                    pickCbRef.current = null;
                    setPickMode(null);
                  }}
                  onTileDown={(x, y, o) => applyToolAt(x, y, o.coalesceKey, o.rightClick)}
                  onTileDrag={(x, y, o) => applyToolAt(x, y, o.coalesceKey, Boolean(o.rightClick))}
                  onRectCommit={handleRectCommit}
                  onMoveEntity={handleMoveEntity}
                  onStrokeEnd={endStroke}
                  onEyedrop={handleEyedrop}
                />
              </div>
            )}

            {viewMode === 'split' && (
              <div
                className="ed-splitter"
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize 2D and 3D panes"
                onPointerDown={startSplitDrag}
              />
            )}

            {(viewMode === '3d' || viewMode === 'split') && modal !== 'playtest' && (
              <div className="ed-pane-slot" style={{ flex: viewMode === 'split' ? `${1 - splitRatio} 1 0` : '1 1 0' }}>
                <Viewport3D
                  ref={viewport3dRef}
                  chapter={chapter}
                  castSeed={mapCast ? castSeed : null}
                  selection={selection}
                  quality={quality}
                  workLight={workLight}
                  showFog={showFog}
                  onQuality={setQuality}
                  onWorkLight={setWorkLight}
                  onShowFog={setShowFog}
                  onPickTile={(sel, [x, y]) => {
                    if (sel.kind !== 'tile') {
                      selectAndInspect(sel);
                    } else {
                      const hits = entitiesAtTile(chapter.quest, x, y);
                      selectAndInspect(hits[0] ?? sel);
                    }
                    blueprintRef.current?.focusTile(x, y);
                  }}
                />
              </div>
            )}
            {mapCast && (
              <button type="button" className="ed-cast-banner" title="Back to the foes as you placed them (L)" onClick={() => setCastShown(false)}>
                <EdIcon name="cast" size={12} /> Cast of seed {castSeed} <EdIcon name="close" size={10} />
              </button>
            )}
          </div>

          {heat && viewMode !== '3d' && <HeatBar trace={heat.trace} games={heat.games} stale={heat.quest !== chapter.quest} kind={heatKind} onKind={setHeatKind} />}

          <ValidationDrawer
            issues={issues}
            open={drawerOpen}
            onToggle={() => setDrawerOpen((o) => !o)}
            onJump={handleJump}
            onFix={handleQuickFix}
          />
        </main>

        <InspectorPanel
          pack={pack}
          chapterIndex={safeChapterIndex}
          selection={selection}
          tab={inspectorTab}
          castPanel={
            <CastPanel
              quest={chapter.quest}
              cast={cast}
              seed={castSeed}
              shown={castShown}
              onSeed={setCastSeed}
              onShown={setCastShown}
              onPlaytest={(seed) => tryOpenPlaytest(seed)}
              onFocusTile={focusTile}
            />
          }
          onTab={setInspectorTab}
          edit={editQuest}
          editChapter={editThisChapter}
          editPack={editPack}
          chapters={chapterActions}
          onStory={openStory}
          tools={{
            onSelect: selectAndInspect,
            onDuplicate: handleDuplicateSelection,
            onDelete: deleteSelection,
            onShowEvents: () => setInspectorTab('events'),
            onFocusTile: focusTile,
            onPickTriggerSpawn: (id) => {
              patchOpts({ activeTriggerId: id });
              setTool('triggerSpawn');
              showMap();
              showToast(`Click tiles to add spawns for "${id}"`);
            },
            onPickDoor: (picked) => {
              pickCbRef.current = (target) => target.kind === 'door' && picked(target.doorId);
              setPickMode('door');
              showMap();
              showToast('Click any door on the 2D blueprint to link it');
            },
            onPickTile: (picked) => {
              pickCbRef.current = (target) => target.kind === 'tile' && picked(target.x, target.y);
              setPickMode('tile');
              showMap();
              showToast('Click a floor tile on the 2D blueprint');
            },
          }}
        />
      </div>

      <nav className="ed-panes" aria-label="Panels">
        {PANES.map(({ id, label, icon }) => (
          <button
            key={id}
            type="button"
            className={pane === id ? 'is-active' : ''}
            aria-pressed={pane === id}
            onClick={() => {
              setPane(id);
              if (id === 'map') setViewMode('2d');
              if (id === '3d') setViewMode('3d');
            }}
          >
            <EdIcon name={icon} size={18} />
            {label}
            {id === 'edit' && pane !== 'edit' && selection.kind !== 'none' && <i aria-hidden="true" />}
          </button>
        ))}
      </nav>

      {/* Modals */}
      {modal === 'io' && (
        <ImportExportModal
          pack={pack}
          chapter={chapter}
          onImportPack={(imported) => {
            openPack(imported);
          }}
          onToast={showToast}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'templates' && (
        <TemplatesModal onLoadChapter={handleLoadTemplate} onClose={() => setModal(null)} />
      )}
      {modal === 'library' && (
        <LibraryModal
          library={library}
          activeId={pack.id}
          onSaveCurrent={savePackToLibrary}
          onOpen={(p) => {
            openPack(p);
            showToast(`Opened "${p.title.en}"`);
          }}
          onDelete={(id) => {
            const res = deleteLibraryPack(id);
            setLibrary(res.packs);
            showToast(res.ok ? 'Deleted pack' : STORAGE_FULL);
          }}
          onNew={() => {
            openPack(createBlankScenario());
            setModal(null);
            showToast('Created new scenario pack');
          }}
          onRestoreBundled={() => {
            const res = restoreBundledLibrary();
            setLibrary(res.packs);
            showToast(!res.ok ? STORAGE_FULL : res.added > 0 ? `Restored ${res.added} starter pack(s)` : 'All starter packs are already in the library');
          }}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'balance' && (
        <BalanceModal
          chapter={chapter}
          defaultPreset={pack.partyPreset}
          onPlaytestSeed={tryOpenPlaytest}
          onTrace={(trace, games) => setHeats((prev) => ({ ...prev, [chapter.quest.id]: { quest: chapter.quest, trace, games } }))}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'story' && (
        <StoryWorkspace
          pack={pack}
          chapterIndex={safeChapterIndex}
          at={storyAt}
          canUndo={canUndo(hist)}
          canRedo={canRedo(hist)}
          editPack={editPack}
          editChapter={editThisChapter}
          onUndo={undoStep}
          onRedo={redoStep}
          onChapter={show}
          onToast={showToast}
          onClose={closeStory}
        />
      )}
      {modal === 'playtest' && (
        <PlaytestModal
          chapter={chapter}
          run={playtestCfg?.run}
          defaultPreset={playtestCfg?.preset ?? pack.partyPreset}
          initialSeed={playtestCfg?.seed ?? 42}
          initialFinds={playtestCfg?.finds ?? true}
          facts={known}
          onClose={() => setModal(null)}
        />
      )}

      {modal === 'setup' && (
        <PlaytestSetup
          pack={pack}
          chapter={safeChapterIndex}
          tile={selection.kind === 'tile' ? [selection.x, selection.y] : null}
          said={said}
          whole={playWhole}
          onPickTile={() => {
            setModal(null);
            showMap();
            pickCbRef.current = (target) => {
              if (target.kind !== 'tile') return;
              setSelection(target);
              setModal('setup');
            };
            setPickMode('tile');
          }}
          onStart={startSetup}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'campaign' && (
        <CampaignStudio
          pack={pack}
          current={safeChapterIndex}
          tab={studioTab}
          sim={sim}
          said={said}
          chapters={chapterActions}
          history={studioHistory}
          editPack={editPack}
          editChapter={editChapter}
          onTab={setStudioTab}
          onSaid={setSaid}
          onOpen={openChapter}
          onHeat={(i) => {
            setHeatKind('body');
            if (viewMode === '3d') setViewMode('2d');
            openChapter(i);
          }}
          onPlay={(i) => openSetup(i, true)}
          onPackTexts={() => {
            setModal(null);
            setInspectorTab('scenario');
            if (narrow()) setPane('edit');
          }}
          onToast={showToast}
          onClose={closeStudio}
        />
      )}

      {toast && <div className="ed-toast" role="status">{toast}</div>}
    </div>
  );
}
