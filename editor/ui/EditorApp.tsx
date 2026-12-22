// Main Ashen Vaults Level Editor & Scenario Studio workspace.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { QuestDef } from '../../src/engine/types';
import { castOf } from '../core/cast';
import { MONSTER_CATALOG, TRADER_CATALOG } from '../core/catalog';
import {
  createBlankChapter,
  createBlankScenario,
  ensureUniqueId,
  floodFillTile,
  isRoomChar,
  mapSize,
  paintRect,
  paintTile,
  resolveChar,
  stampRoomShape,
} from '../core/grid';
import {
  canRedo,
  canUndo,
  createHistory,
  pushHistory,
  redoHistory,
  resetCoalesce,
  undoHistory,
} from '../core/history';
import {
  addTriggerSpawn,
  duplicateSelection,
  entitiesAtTile,
  eraseAtTile,
  moveChest,
  moveFurniture,
  moveKey,
  moveMonster,
  movePiece,
  moveProp,
  moveSidequest,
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
  tryUpsertLibraryPack,
} from '../core/storage';
import { paintTerrainTile, terrainMapFromQuest } from '../core/terrain';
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
  type ToolId,
  type ToolOptions,
  type ViewMode,
} from '../core/types';
import { applyQuickFix, computeReachability, diagnoseChapter } from '../core/validate';
import { BlueprintCanvas, type BlueprintHandle } from './BlueprintCanvas';
import { CastPanel } from './CastPanel';
import { EdIcon } from './icons';
import { InspectorPanel, type InspectorTab } from './InspectorPanel';
import { BalanceModal, ImportExportModal, LibraryModal, TemplatesModal } from './Modals';
import { PlaytestModal } from './PlaytestModal';
import { ToolPalette } from './ToolPalette';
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
  chestGold: 50,
  chestBounty: false,
  traderType: 'smith',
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

type ActiveModal = null | 'io' | 'templates' | 'library' | 'balance' | 'playtest';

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

export function EditorApp() {
  const initialPrefs = useMemo(() => loadPrefs(), []);
  const [hist, setHist] = useState(() => createHistory<ScenarioPack>(loadActiveScenario() ?? createBlankScenario()));
  const pack = hist.present;
  const [chapterIndex, setChapterIndex] = useState(0);
  const safeChapterIndex = Math.min(Math.max(0, chapterIndex), pack.chapters.length - 1);
  const chapter = pack.chapters[safeChapterIndex];

  const [tool, setTool] = useState<ToolId>('select');
  const [opts, setOpts] = useState<ToolOptions>(INITIAL_OPTS);
  const [selection, setSelection] = useState<Selection>({ kind: 'none' });
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('inspect');
  const [layers, setLayers] = useState<LayerFlags>({ ...DEFAULT_LAYERS, ...initialPrefs.layers });
  const [viewMode, setViewMode] = useState<ViewMode>(initialPrefs.viewMode ?? 'split');
  const [splitRatio, setSplitRatio] = useState(0.52);
  const [quality, setQuality] = useState<'low' | 'medium' | 'high'>(initialPrefs.quality ?? 'medium');
  const [workLight, setWorkLight] = useState<boolean>(initialPrefs.workLight ?? true);
  const [showFog, setShowFog] = useState<boolean>(initialPrefs.showFog ?? false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [modal, setModal] = useState<ActiveModal>(null);
  const [playtestCfg, setPlaytestCfg] = useState<{ seed: number; preset: PartyPreset; finds: boolean } | null>(null);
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
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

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

  const issues = useMemo(() => diagnoseChapter(chapter), [chapter]);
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
      if (!ok) showToast('Autosave failed: browser storage quota exceeded.');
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

  // State commit helpers (avoid stomping updatedAt before Object.is no-op guard)
  const commitPack = useCallback((next: ScenarioPack, coalesceKey?: string) => {
    setHist((h) => {
      if (Object.is(h.present, next)) return h;
      return pushHistory(h, { ...next, updatedAt: Date.now() }, { coalesceKey });
    });
  }, []);

  const commitChapter = useCallback(
    (nextChapter: ScenarioChapter, coalesceKey?: string) => {
      setHist((h) => {
        const idx = Math.min(Math.max(0, safeChapterIndex), h.present.chapters.length - 1);
        if (h.present.chapters[idx] === nextChapter) return h;
        const chapters = h.present.chapters.slice();
        chapters[idx] = nextChapter;
        return pushHistory(h, { ...h.present, chapters, updatedAt: Date.now() }, { coalesceKey });
      });
    },
    [safeChapterIndex]
  );

  const commitQuest = useCallback(
    (nextQuest: QuestDef, coalesceKey?: string) => {
      setHist((h) => {
        const idx = Math.min(Math.max(0, safeChapterIndex), h.present.chapters.length - 1);
        const cur = h.present.chapters[idx];
        if (cur.quest === nextQuest) return h;
        const chapters = h.present.chapters.slice();
        chapters[idx] = { ...cur, quest: nextQuest };
        return pushHistory(h, { ...h.present, chapters, updatedAt: Date.now() }, { coalesceKey });
      });
    },
    [safeChapterIndex]
  );

  const mutateQuest = useCallback(
    (fn: (q: QuestDef) => QuestDef, coalesceKey?: string) => {
      setHist((h) => {
        const idx = Math.min(Math.max(0, safeChapterIndex), h.present.chapters.length - 1);
        const cur = h.present.chapters[idx];
        const nextQuest = fn(cur.quest);
        if (nextQuest === cur.quest) return h;
        const chapters = h.present.chapters.slice();
        chapters[idx] = { ...cur, quest: nextQuest };
        return pushHistory(h, { ...h.present, chapters, updatedAt: Date.now() }, { coalesceKey });
      });
    },
    [safeChapterIndex]
  );

  const patchOpts = useCallback((p: Partial<ToolOptions>) => {
    setOpts((prev) => ({ ...prev, ...p }));
  }, []);

  const undo = useCallback(() => {
    let changed = false;
    setHist((h) => {
      if (!canUndo(h)) return h;
      changed = true;
      return undoHistory(h);
    });
    if (changed) showToast('Undo');
  }, [showToast]);

  const redo = useCallback(() => {
    let changed = false;
    setHist((h) => {
      if (!canRedo(h)) return h;
      changed = true;
      return redoHistory(h);
    });
    if (changed) showToast('Redo');
  }, [showToast]);

  const savePackToLibrary = useCallback(() => {
    const res = tryUpsertLibraryPack(pack);
    setLibrary(res.packs);
    if (res.ok) showToast(`Saved "${pack.title.en || pack.id}" to Library`);
    else showToast('Failed to save: browser storage quota exceeded.');
  }, [pack, showToast]);

  const selectAndInspect = useCallback((sel: Selection) => {
    setSelection(sel);
    if (sel.kind !== 'none' && sel.kind !== 'tile') setInspectorTab('inspect');
  }, []);

  const handleDuplicateSelection = useCallback(() => {
    let nextSel: Selection | null = null;
    mutateQuest((q) => {
      const res = duplicateSelection(q, selection);
      if (res.quest !== q) nextSel = res.selection;
      return res.quest;
    });
    if (nextSel) {
      selectAndInspect(nextSel);
      showToast('Duplicated');
    }
  }, [mutateQuest, selection, selectAndInspect, showToast]);

  // Tile & Edge interactions (computed inside functional setHist so fast drags never drop updates)
  const handlePickEdge = useCallback(
    (x: number, y: number, d: DoorSide) => {
      let placedIdx: number | null = null;
      mutateQuest((q) => {
        const res = toggleOrPlaceDoor(q, x, y, d, opts.doorPreset, opts.doorLock);
        placedIdx = res.index;
        return res.quest;
      });
      if (placedIdx !== null) selectAndInspect({ kind: 'door', index: placedIdx });
      else setSelection({ kind: 'none' });
    },
    [opts.doorPreset, opts.doorLock, mutateQuest, selectAndInspect]
  );

  const applyToolAt = useCallback(
    (x: number, y: number, coalesceKey?: string, rightClick = false) => {
      if (rightClick || tool === 'erase') {
        if (tool === 'terrain' && rightClick) {
          mutateQuest((q) => paintTerrainTile(q, x, y, null, opts.brushSize), coalesceKey);
          return;
        }
        mutateQuest((q) => eraseAtTile(q, x, y), coalesceKey);
        return;
      }
      switch (tool) {
        case 'paint': {
          const ch = resolveChar(opts.paintTarget, opts.roomLetter);
          mutateQuest(
            (q) => paintTile(q, x, y, ch, opts.brushSize, opts.paintTarget === 'room' ? opts.roomTheme : undefined),
            coalesceKey
          );
          break;
        }
        case 'shape': {
          mutateQuest((q) =>
            stampRoomShape(q, x, y, opts.shape, opts.shapeW, opts.shapeH, opts.shapeVariant, opts.roomLetter, opts.roomTheme)
          );
          break;
        }
        case 'fill': {
          const ch = resolveChar(opts.paintTarget, opts.roomLetter);
          mutateQuest((q) => floodFillTile(q, x, y, ch, opts.paintTarget === 'room' ? opts.roomTheme : undefined));
          break;
        }
        case 'monster': {
          let idx = 0;
          mutateQuest((q) => {
            const r = placeMonster(q, x, y, opts.monsterType, { boss: opts.monsterBoss, key: opts.monsterKey, fixed: opts.monsterFixed });
            idx = r.index;
            return r.quest;
          });
          selectAndInspect({ kind: 'monster', index: idx });
          break;
        }
        case 'chest': {
          let idx = 0;
          mutateQuest((q) => {
            const r = placeChest(q, x, y, { gold: opts.chestGold, kind: opts.chestKind, bounty: opts.chestBounty });
            idx = r.index;
            return r.quest;
          });
          selectAndInspect({ kind: 'chest', index: idx });
          break;
        }
        case 'trader': {
          let idx = 0;
          mutateQuest((q) => {
            const r = placeTrader(q, x, y, opts.traderType);
            idx = r.index;
            return r.quest;
          });
          selectAndInspect({ kind: 'trader', index: idx });
          break;
        }
        case 'furniture': {
          let idx = 0;
          mutateQuest((q) => {
            const r = placeFurniture(q, x, y, opts.furnitureType, {
              w: opts.furnitureW,
              h: opts.furnitureH,
              rot: opts.furnitureRot,
            });
            idx = r.index;
            return r.quest;
          });
          selectAndInspect({ kind: 'furniture', index: idx });
          break;
        }
        case 'trap': {
          let idx = 0;
          mutateQuest((q) => {
            const r = placeTrap(q, x, y, opts.trapType);
            idx = r.index;
            return r.quest;
          });
          selectAndInspect({ kind: 'trap', index: idx });
          break;
        }
        case 'prop': {
          let idx = 0;
          mutateQuest((q) => {
            const r = placeProp(q, x, y, opts.propType);
            idx = r.index;
            return r.quest;
          });
          selectAndInspect({ kind: 'prop', index: idx });
          break;
        }
        case 'terrain': {
          mutateQuest((q) => paintTerrainTile(q, x, y, opts.terrainType, opts.brushSize), coalesceKey);
          break;
        }
        case 'piece': {
          if (opts.pieceType === 'bridge' && selection.kind === 'piece' && chapter.quest.pieces?.[selection.index]?.type === 'bridge') {
            mutateQuest((q) => toggleBridgeTile(q, selection.index, x, y));
            break;
          }
          let idx = 0;
          mutateQuest((q) => {
            const r = placePiece(q, x, y, opts.pieceType, {
              door: opts.pieceDoor || undefined,
              hidden: opts.pieceHidden || undefined,
            });
            idx = r.index;
            return r.quest;
          });
          selectAndInspect({ kind: 'piece', index: idx });
          break;
        }
        case 'key': {
          let idx = 0;
          mutateQuest((q) => {
            const r = placeKey(q, x, y, opts.keyColor);
            idx = r.index;
            return r.quest;
          });
          selectAndInspect({ kind: 'key', index: idx });
          break;
        }
        case 'start': {
          mutateQuest((q) => setStartTile(q, opts.startIndex, x, y));
          selectAndInspect({ kind: 'start', index: opts.startIndex });
          patchOpts({ startIndex: ((opts.startIndex + 1) % 4) as 0 | 1 | 2 | 3 });
          break;
        }
        case 'exit': {
          let placed = false;
          mutateQuest((q) => {
            const next = setExitTile(q, x, y);
            placed = Boolean(next.exit);
            return next;
          });
          setSelection(placed ? { kind: 'exit' } : { kind: 'none' });
          break;
        }
        case 'companion': {
          let placed = false;
          mutateQuest((q) => {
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
          mutateQuest((q) => addTriggerSpawn(q, trId, opts.monsterType, x, y));
          showToast(`Added ${MONSTER_CATALOG[opts.monsterType].label} spawn to "${trId}"`);
          break;
        }
      }
    },
    [tool, opts, selection, chapter.quest, mutateQuest, selectAndInspect, patchOpts, showToast]
  );

  const handleRectCommit = useCallback(
    (x0: number, y0: number, x1: number, y1: number) => {
      const ch = resolveChar(opts.paintTarget, opts.roomLetter);
      mutateQuest((q) => paintRect(q, x0, y0, x1, y1, ch, opts.paintTarget === 'room' ? opts.roomTheme : undefined));
    },
    [opts, mutateQuest]
  );

  const handleMoveEntity = useCallback(
    (sel: Selection, x: number, y: number, moveOpts?: { coalesceKey?: string }) => {
      const ck = moveOpts?.coalesceKey ?? `move:${sel.kind}:${'index' in sel ? sel.index : 0}`;
      mutateQuest((q) => {
        switch (sel.kind) {
          case 'monster':
            return moveMonster(q, sel.index, x, y);
          case 'chest':
            return moveChest(q, sel.index, x, y);
          case 'trader':
            return moveTrader(q, sel.index, x, y);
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
            return setStartTile(q, sel.index as 0 | 1 | 2 | 3, x, y);
          case 'exit':
            return { ...q, exit: [x, y] };
          case 'companion':
            return { ...q, companion: { x, y } };
          default:
            return q;
        }
      }, ck);
    },
    [mutateQuest]
  );

  // Complete Eyedropper for all entity types + terrain + tiles
  const handleEyedrop = useCallback(
    (x: number, y: number) => {
      const q = chapter.quest;
      const hits = entitiesAtTile(q, x, y);
      const hit = hits[0];
      if (hit) {
        switch (hit.kind) {
          case 'monster': {
            const m = q.monsters[hit.index];
            patchOpts({ monsterType: m.type, monsterBoss: Boolean(m.boss), monsterFixed: Boolean(m.fixed), monsterKey: m.key });
            setTool('monster');
            showToast(`Sampled ${MONSTER_CATALOG[m.type].label}`);
            return;
          }
          case 'furniture': {
            const f = q.furniture[hit.index];
            patchOpts({ furnitureType: f.type, furnitureW: f.w ?? 1, furnitureH: f.h ?? 1, furnitureRot: f.rot ?? 0 });
            setTool('furniture');
            showToast(`Sampled ${f.type}`);
            return;
          }
          case 'chest': {
            const c = q.chests[hit.index];
            patchOpts({ chestGold: c.gold, chestKind: c.kind, chestBounty: Boolean(c.bounty) });
            setTool('chest');
            showToast(`Sampled chest (${c.gold}g)`);
            return;
          }
          case 'trader': {
            const { trader } = q.traders![hit.index];
            patchOpts({ traderType: trader });
            setTool('trader');
            showToast(`Sampled ${TRADER_CATALOG[trader].label}`);
            return;
          }
          case 'trap': {
            const t = q.traps[hit.index];
            patchOpts({ trapType: t.type });
            setTool('trap');
            showToast(`Sampled ${t.type} trap`);
            return;
          }
          case 'prop': {
            const p = q.props![hit.index];
            patchOpts({ propType: p.type });
            setTool('prop');
            showToast(`Sampled ${p.type}`);
            return;
          }
          case 'piece': {
            const p = q.pieces![hit.index];
            patchOpts({ pieceType: p.type, pieceDoor: p.door ?? '', pieceHidden: Boolean(p.hidden) });
            setTool('piece');
            showToast(`Sampled ${p.type}`);
            return;
          }
          case 'key': {
            const k = q.keys![hit.index];
            patchOpts({ keyColor: k.key });
            setTool('key');
            showToast(`Sampled ${k.key} key`);
            return;
          }
          case 'exit':
            setTool('exit');
            showToast('Sampled Exit Stair');
            return;
          case 'companion':
            setTool('companion');
            showToast('Sampled Companion');
            return;
          case 'start':
            setTool('start');
            patchOpts({ startIndex: Math.min(3, hit.index) as 0 | 1 | 2 | 3 });
            showToast(`Sampled Start #${hit.index + 1}`);
            return;
        }
      }
      const tType = terrainMapFromQuest(q).get(`${x},${y}`);
      if (tType) {
        patchOpts({ terrainType: tType });
        setTool('terrain');
        showToast(`Sampled ${tType} terrain`);
        return;
      }
      const ch = q.map[y]?.[x] ?? '#';
      if (ch === '#' || ch === ' ') patchOpts({ paintTarget: 'rock' });
      else if (ch === '.') patchOpts({ paintTarget: 'corridor' });
      else if (isRoomChar(ch)) patchOpts({ paintTarget: 'room', roomLetter: ch, roomTheme: q.themes[ch] ?? 'hall' });
      setTool('paint');
      showToast(`Sampled tile "${ch}"`);
    },
    [chapter.quest, patchOpts, showToast]
  );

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
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.code === 'KeyY') {
        e.preventDefault();
        redo();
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
          if (selection.kind === 'furniture') mutateQuest((q) => rotateFurniture(q, selection.index));
          else patchOpts({ furnitureW: opts.furnitureH, furnitureH: opts.furnitureW, furnitureRot: ((opts.furnitureRot + 1) % 4) as 0 | 1 | 2 | 3 });
        },
        Delete: () => {
          if (selection.kind !== 'none' && selection.kind !== 'tile' && selection.kind !== 'room') {
            mutateQuest((q) => removeSelection(q, selection));
            setSelection({ kind: 'none' });
          }
        },
        Backspace: () => {
          if (selection.kind !== 'none' && selection.kind !== 'tile' && selection.kind !== 'room') {
            mutateQuest((q) => removeSelection(q, selection));
            setSelection({ kind: 'none' });
          }
        },
      };
      const fn = map[e.code];
      if (fn) {
        e.preventDefault();
        fn();
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [modal, pickMode, undo, redo, savePackToLibrary, handleDuplicateSelection, patchOpts, selection, opts.brushSize, opts.furnitureW, opts.furnitureH, opts.furnitureRot, mutateQuest, showToast]);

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

  // Chapter management
  const addChapter = () => {
    const id = ensureUniqueId(`chapter_${pack.chapters.length + 1}`, pack.chapters.map((c) => c.quest.id));
    const ch = createBlankChapter(id, pack.chapters.length);
    commitPack({ ...pack, chapters: [...pack.chapters, ch] });
    setChapterIndex(pack.chapters.length);
    showToast(`Added chapter "${id}"`);
  };

  const duplicateChapter = (idx: number) => {
    const src = pack.chapters[idx];
    const id = ensureUniqueId(`${src.quest.id}_copy`, pack.chapters.map((c) => c.quest.id));
    const copy: ScenarioChapter = structuredClone(src);
    copy.quest.id = id;
    copy.i18n.title.en = `${src.i18n.title.en} (Copy)`;
    const chapters = pack.chapters.slice();
    chapters.splice(idx + 1, 0, copy);
    const normalized = chapters.map((c, i) => ({ ...c, quest: { ...c.quest, order: i } }));
    commitPack({ ...pack, chapters: normalized });
    setChapterIndex(idx + 1);
  };

  const deleteChapter = (idx: number) => {
    if (pack.chapters.length <= 1) return;
    const chapters = pack.chapters.filter((_, i) => i !== idx).map((c, i) => ({ ...c, quest: { ...c.quest, order: i } }));
    commitPack({ ...pack, chapters });
    setChapterIndex(Math.max(0, Math.min(idx, chapters.length - 1)));
    setSelection({ kind: 'none' });
    showToast('Deleted chapter');
  };

  const moveChapter = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= pack.chapters.length) return;
    const chapters = pack.chapters.slice();
    const [item] = chapters.splice(idx, 1);
    chapters.splice(target, 0, item);
    const normalized = chapters.map((c, i) => ({ ...c, quest: { ...c.quest, order: i } }));
    commitPack({ ...pack, chapters: normalized });
    setChapterIndex(target);
  };

  const handleLoadTemplate = (ch: ScenarioChapter, mode: 'replace' | 'add') => {
    if (mode === 'add') {
      const id = ensureUniqueId(ch.quest.id, pack.chapters.map((c) => c.quest.id));
      const added: ScenarioChapter = { ...ch, quest: { ...ch.quest, id, order: pack.chapters.length } };
      commitPack({ ...pack, chapters: [...pack.chapters, added] });
      setChapterIndex(pack.chapters.length);
      showToast(`Added "${id}"`);
    } else {
      commitChapter(ch);
      showToast(`Loaded "${ch.quest.id}"`);
    }
    setSelection({ kind: 'none' });
  };

  const handleQuickFix = (fixId: QuickFixId) => {
    commitChapter(applyQuickFix(chapter, fixId));
    showToast('Applied quick fix');
  };

  const handleJump = (issue: EditorIssue) => {
    if (issue.selection) selectAndInspect(issue.selection);
    if (issue.tile) {
      blueprintRef.current?.focusTile(issue.tile[0], issue.tile[1]);
      viewport3dRef.current?.focusTile(issue.tile[0], issue.tile[1]);
    }
  };

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const { w: mapW, h: mapH } = mapSize(chapter.quest);
  const fitKey = `${pack.id}:${safeChapterIndex}:${mapW}x${mapH}`;

  const tryOpenPlaytest = (seed = 42, preset: PartyPreset = pack.partyPreset, finds = false) => {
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
    <div className="ed-shell">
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
          <button type="button" className="ed-btn ed-btn-sm" onClick={() => setModal('library')} title="Scenario Library">
            <EdIcon name="library" size={13} /> Library
          </button>
          <button type="button" className="ed-btn ed-btn-sm" onClick={() => setModal('templates')} title="Load campaign template or generate delve floor">
            <EdIcon name="template" size={13} /> Templates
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
          <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" disabled={!canUndo(hist)} onClick={undo} title={`Undo (${hist.past.length}) · Ctrl/Cmd+Z`}>
            <EdIcon name="undo" size={13} />
          </button>
          <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" disabled={!canRedo(hist)} onClick={redo} title={`Redo (${hist.future.length}) · Ctrl/Cmd+Shift+Z`}>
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
                  onStrokeEnd={() => setHist((h) => resetCoalesce(h))}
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
          chapter={chapter}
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
              onFocusTile={(x, y) => {
                blueprintRef.current?.focusTile(x, y);
                viewport3dRef.current?.focusTile(x, y);
              }}
            />
          }
          onTab={setInspectorTab}
          onUpdateQuest={(q, ck) => commitQuest(q, ck)}
          onUpdateChapter={(c, ck) => commitChapter(c, ck)}
          onUpdatePack={(p, ck) => commitPack(p, ck)}
          onSelectChapter={(idx) => {
            setChapterIndex(idx);
            setSelection({ kind: 'none' });
          }}
          onAddChapter={addChapter}
          onDuplicateChapter={duplicateChapter}
          onDeleteChapter={deleteChapter}
          onMoveChapter={moveChapter}
          onSelect={selectAndInspect}
          onDuplicateSelection={handleDuplicateSelection}
          onPickTriggerSpawn={(trId) => {
            patchOpts({ activeTriggerId: trId });
            setTool('triggerSpawn');
            showToast(`Click tiles to add spawns for "${trId}"`);
          }}
          onStartPickDoor={(cb) => {
            pickCbRef.current = (target) => {
              if (target.kind === 'door') cb(target.doorId);
            };
            setPickMode('door');
            showToast('Click any door on the 2D blueprint to link it');
          }}
          onStartPickTile={(cb) => {
            pickCbRef.current = (target) => {
              if (target.kind === 'tile') cb(target.x, target.y);
            };
            setPickMode('tile');
            showToast('Click a floor tile on the 2D blueprint');
          }}
          onFocusTile={(x, y) => {
            blueprintRef.current?.focusTile(x, y);
            viewport3dRef.current?.focusTile(x, y);
          }}
        />
      </div>

      {/* Modals */}
      {modal === 'io' && (
        <ImportExportModal
          pack={pack}
          chapter={chapter}
          onImportPack={(imported) => {
            commitPack(imported);
            setChapterIndex(0);
            setSelection({ kind: 'none' });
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
            commitPack(p);
            setChapterIndex(0);
            setSelection({ kind: 'none' });
            showToast(`Opened "${p.title.en}"`);
          }}
          onDelete={(id) => {
            setLibrary(deleteLibraryPack(id));
            showToast('Deleted pack');
          }}
          onNew={() => {
            commitPack(createBlankScenario());
            setChapterIndex(0);
            setSelection({ kind: 'none' });
            setModal(null);
            showToast('Created new scenario pack');
          }}
          onRestoreBundled={() => {
            const res = restoreBundledLibrary();
            setLibrary(res.packs);
            showToast(res.added > 0 ? `Restored ${res.added} starter pack(s)` : 'All starter packs are already in the library');
          }}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'balance' && (
        <BalanceModal
          chapter={chapter}
          defaultPreset={pack.partyPreset}
          onPlaytestSeed={tryOpenPlaytest}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'playtest' && (
        <PlaytestModal
          chapter={chapter}
          defaultPreset={playtestCfg?.preset ?? pack.partyPreset}
          initialSeed={playtestCfg?.seed ?? 42}
          initialFinds={playtestCfg?.finds ?? false}
          onClose={() => setModal(null)}
        />
      )}

      {toast && <div className="ed-toast" role="status">{toast}</div>}
    </div>
  );
}
