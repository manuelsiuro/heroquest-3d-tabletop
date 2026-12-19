// Main Ashen Vaults Level Editor & Scenario Studio workspace.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { QuestDef } from '../../src/engine/types';
import { isRoomChar } from '../core/grid';
import {
  createBlankChapter,
  createBlankScenario,
  ensureUniqueId,
  floodFillTile,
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
  entityAtTile,
  eraseAtTile,
  moveChest,
  moveFurniture,
  moveMonster,
  placeChest,
  placeFurniture,
  placeKey,
  placeMonster,
  placePiece,
  placeProp,
  placeTrap,
  removeSelection,
  rotateFurniture,
  setCompanionTile,
  setExitTile,
  setStartTile,
  toggleBridgeTile,
  toggleOrPlaceDoor,
  updateProp,
  updateTrap,
} from '../core/ops';
import {
  deleteLibraryPack,
  loadActiveScenario,
  loadLibrary,
  loadPrefs,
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
import { EdIcon } from './icons';
import { InspectorPanel, type InspectorTab } from './InspectorPanel';
import { BalanceModal, ImportExportModal, LibraryModal, TemplatesModal } from './Modals';
import { PlaytestModal } from './PlaytestModal';
import { ToolPalette } from './ToolPalette';
import { ValidationDrawer } from './ValidationDrawer';
import { Viewport3D } from './Viewport3D';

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
  chestGold: 50,
  furnitureType: 'table',
  furnitureW: 2,
  furnitureH: 1,
  furnitureRot: 0,
  trapType: 'spear',
  propType: 'ward_altar',
  terrainType: 'water',
  pieceType: 'barrel',
  pieceDoor: '',
  keyColor: 'iron',
  startIndex: 0,
  activeTriggerId: null,
};

type ActiveModal = null | 'io' | 'templates' | 'library' | 'balance' | 'playtest';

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
  const [quality, setQuality] = useState<'low' | 'medium' | 'high'>(initialPrefs.quality ?? 'medium');
  const [workLight, setWorkLight] = useState<boolean>(initialPrefs.workLight ?? true);
  const [showFog, setShowFog] = useState<boolean>(initialPrefs.showFog ?? false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [modal, setModal] = useState<ActiveModal>(null);
  const [cacheEpoch, setCacheEpoch] = useState(0);
  const prev3dActiveRef = useRef<boolean>(false);
  const [library, setLibrary] = useState<ScenarioPack[]>(() => loadLibrary());

  // Bump cacheEpoch whenever Viewport3D or PlaytestModal unmounts so ModelPreview3D
  // cleanly rebuilds after World.dispose() clears shared Three.js caches.
  const is3dActive = (viewMode === '3d' || viewMode === 'split') && modal !== 'playtest';
  useEffect(() => {
    if (prev3dActiveRef.current && !is3dActive) {
      setCacheEpoch((n) => n + 1);
    }
    prev3dActiveRef.current = is3dActive;
  }, [is3dActive]);
  const prevQualityRef = useRef(quality);
  useEffect(() => {
    if (prevQualityRef.current !== quality) {
      prevQualityRef.current = quality;
      setCacheEpoch((n) => n + 1);
    }
  }, [quality]);
  const prevModalRef = useRef<ActiveModal>(modal);
  useEffect(() => {
    if (prevModalRef.current === 'playtest' && modal !== 'playtest') {
      setCacheEpoch((n) => n + 1);
    }
    prevModalRef.current = modal;
  }, [modal]);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const blueprintRef = useRef<BlueprintHandle>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  // Derived diagnostics & reachability
  const issues = useMemo(() => diagnoseChapter(chapter), [chapter]);
  const reachability = useMemo(
    () => (layers.reachability ? computeReachability(chapter.quest) : null),
    [chapter.quest, layers.reachability]
  );

  // Autosave active scenario pack
  useEffect(() => {
    const t = setTimeout(() => {
      saveActiveScenario(pack);
    }, 350);
    return () => clearTimeout(t);
  }, [pack]);

  // Save editor preferences
  useEffect(() => {
    savePrefs({ viewMode, layers, quality, workLight, showFog });
  }, [viewMode, layers, quality, workLight, showFog]);

  // State commit helpers
  const commitPack = useCallback((next: ScenarioPack, coalesceKey?: string) => {
    setHist((h) => pushHistory(h, { ...next, updatedAt: Date.now() }, { coalesceKey }));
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

  const patchOpts = useCallback((p: Partial<ToolOptions>) => {
    setOpts((prev) => ({ ...prev, ...p }));
  }, []);

  const undo = useCallback(() => {
    setHist((h) => undoHistory(h));
    showToast('Undo');
  }, [showToast]);

  const redo = useCallback(() => {
    setHist((h) => redoHistory(h));
    showToast('Redo');
  }, [showToast]);

  const selectAndInspect = useCallback((sel: Selection) => {
    setSelection(sel);
    if (sel.kind !== 'none' && sel.kind !== 'tile') setInspectorTab('inspect');
  }, []);

  // Tile & Edge interactions
  const handlePickEdge = useCallback(
    (x: number, y: number, d: DoorSide) => {
      const res = toggleOrPlaceDoor(chapter.quest, x, y, d, opts.doorPreset, opts.doorLock);
      commitQuest(res.quest);
      if (res.index !== null) selectAndInspect({ kind: 'door', index: res.index });
      else setSelection({ kind: 'none' });
    },
    [chapter.quest, opts.doorPreset, opts.doorLock, commitQuest, selectAndInspect]
  );

  const applyToolAt = useCallback(
    (x: number, y: number, coalesceKey?: string, rightClick = false) => {
      const q = chapter.quest;
      if (rightClick || tool === 'erase') {
        if (tool === 'terrain' && rightClick) {
          commitQuest(paintTerrainTile(q, x, y, null, opts.brushSize), coalesceKey);
          return;
        }
        commitQuest(eraseAtTile(q, x, y), coalesceKey);
        return;
      }
      switch (tool) {
        case 'paint': {
          const ch = resolveChar(opts.paintTarget, opts.roomLetter);
          commitQuest(paintTile(q, x, y, ch, opts.brushSize, opts.paintTarget === 'room' ? opts.roomTheme : undefined), coalesceKey);
          break;
        }
        case 'shape': {
          commitQuest(stampRoomShape(q, x, y, opts.shape, opts.shapeW, opts.shapeH, opts.shapeVariant, opts.roomLetter, opts.roomTheme));
          break;
        }
        case 'fill': {
          const ch = resolveChar(opts.paintTarget, opts.roomLetter);
          commitQuest(floodFillTile(q, x, y, ch, opts.paintTarget === 'room' ? opts.roomTheme : undefined));
          break;
        }
        case 'monster': {
          const r = placeMonster(q, x, y, opts.monsterType, { boss: opts.monsterBoss, key: opts.monsterKey });
          commitQuest(r.quest);
          selectAndInspect({ kind: 'monster', index: r.index });
          break;
        }
        case 'chest': {
          const r = placeChest(q, x, y, { gold: opts.chestGold, kind: opts.chestKind });
          commitQuest(r.quest);
          selectAndInspect({ kind: 'chest', index: r.index });
          break;
        }
        case 'furniture': {
          const r = placeFurniture(q, x, y, opts.furnitureType, {
            w: opts.furnitureW,
            h: opts.furnitureH,
            rot: opts.furnitureRot,
          });
          commitQuest(r.quest);
          selectAndInspect({ kind: 'furniture', index: r.index });
          break;
        }
        case 'trap': {
          const r = placeTrap(q, x, y, opts.trapType);
          commitQuest(r.quest);
          selectAndInspect({ kind: 'trap', index: r.index });
          break;
        }
        case 'prop': {
          const r = placeProp(q, x, y, opts.propType);
          commitQuest(r.quest);
          selectAndInspect({ kind: 'prop', index: r.index });
          break;
        }
        case 'terrain': {
          commitQuest(paintTerrainTile(q, x, y, opts.terrainType, opts.brushSize), coalesceKey);
          break;
        }
        case 'piece': {
          if (opts.pieceType === 'bridge' && selection.kind === 'piece' && q.pieces?.[selection.index]?.type === 'bridge') {
            commitQuest(toggleBridgeTile(q, selection.index, x, y));
            break;
          }
          const r = placePiece(q, x, y, opts.pieceType, { door: opts.pieceDoor || undefined });
          commitQuest(r.quest);
          selectAndInspect({ kind: 'piece', index: r.index });
          break;
        }
        case 'key': {
          const r = placeKey(q, x, y, opts.keyColor);
          commitQuest(r.quest);
          selectAndInspect({ kind: 'key', index: r.index });
          break;
        }
        case 'start': {
          commitQuest(setStartTile(q, opts.startIndex, x, y));
          selectAndInspect({ kind: 'start', index: opts.startIndex });
          patchOpts({ startIndex: ((opts.startIndex + 1) % 4) as 0 | 1 | 2 | 3 });
          break;
        }
        case 'exit': {
          commitQuest(setExitTile(q, x, y));
          setSelection({ kind: 'exit' });
          break;
        }
        case 'companion': {
          commitQuest(setCompanionTile(q, x, y));
          setSelection({ kind: 'companion' });
          break;
        }
        case 'triggerSpawn': {
          const trId = opts.activeTriggerId ?? q.triggers?.[0]?.id;
          if (!trId) {
            showToast('Add a trigger in the Events tab first.');
            return;
          }
          commitQuest(addTriggerSpawn(q, trId, opts.monsterType, x, y));
          showToast(`Added ${opts.monsterType} spawn to "${trId}"`);
          break;
        }
      }
    },
    [chapter.quest, tool, opts, selection, commitQuest, selectAndInspect, patchOpts, showToast]
  );

  const handleRectCommit = useCallback(
    (x0: number, y0: number, x1: number, y1: number) => {
      const ch = resolveChar(opts.paintTarget, opts.roomLetter);
      commitQuest(paintRect(chapter.quest, x0, y0, x1, y1, ch, opts.paintTarget === 'room' ? opts.roomTheme : undefined));
    },
    [chapter.quest, opts, commitQuest]
  );

  const handleMoveEntity = useCallback(
    (sel: Selection, x: number, y: number) => {
      const q = chapter.quest;
      const ck = `move:${sel.kind}`;
      switch (sel.kind) {
        case 'monster':
          commitQuest(moveMonster(q, sel.index, x, y), ck);
          break;
        case 'chest':
          commitQuest(moveChest(q, sel.index, x, y), ck);
          break;
        case 'furniture':
          commitQuest(moveFurniture(q, sel.index, x, y), ck);
          break;
        case 'trap':
          commitQuest(updateTrap(q, sel.index, { x, y }), ck);
          break;
        case 'prop':
          commitQuest(updateProp(q, sel.index, { x, y }), ck);
          break;
        case 'start':
          commitQuest(setStartTile(q, sel.index as 0 | 1 | 2 | 3, x, y), ck);
          break;
        case 'exit':
          commitQuest({ ...q, exit: [x, y] }, ck);
          break;
        case 'companion':
          commitQuest({ ...q, companion: { x, y } }, ck);
          break;
        case 'key': {
          const keys = (q.keys ?? []).slice();
          if (keys[sel.index]) {
            keys[sel.index] = { ...keys[sel.index], x, y };
            commitQuest({ ...q, keys }, ck);
          }
          break;
        }
      }
    },
    [chapter.quest, commitQuest]
  );

  const handleEyedrop = useCallback(
    (x: number, y: number) => {
      const q = chapter.quest;
      const hit = entityAtTile(q, x, y);
      if (hit.kind === 'monster') {
        const m = q.monsters[hit.index];
        patchOpts({ monsterType: m.type, monsterBoss: Boolean(m.boss) });
        setTool('monster');
        showToast(`Sampled ${m.type}`);
        return;
      }
      if (hit.kind === 'furniture') {
        const f = q.furniture[hit.index];
        patchOpts({ furnitureType: f.type, furnitureW: f.w ?? 1, furnitureH: f.h ?? 1, furnitureRot: f.rot ?? 0 });
        setTool('furniture');
        showToast(`Sampled ${f.type}`);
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
        KeyF: () => setTool('furniture'),
        KeyT: () => setTool('trap'),
        KeyP: () => setTool('prop'),
        KeyO: () => setTool('terrain'),
        KeyW: () => setTool('piece'),
        KeyK: () => setTool('key'),
        KeyX: () => setTool('exit'),
        KeyN: () => setTool('companion'),
        KeyU: () => setTool('triggerSpawn'),
        Digit0: () => blueprintRef.current?.fit(),
        Digit1: () => { setTool('start'); patchOpts({ startIndex: 0 }); },
        Digit2: () => { setTool('start'); patchOpts({ startIndex: 1 }); },
        Digit3: () => { setTool('start'); patchOpts({ startIndex: 2 }); },
        Digit4: () => { setTool('start'); patchOpts({ startIndex: 3 }); },
        KeyQ: () => {
          if (selection.kind === 'furniture') commitQuest(rotateFurniture(chapter.quest, selection.index));
          else patchOpts({ furnitureW: opts.furnitureH, furnitureH: opts.furnitureW, furnitureRot: ((opts.furnitureRot + 1) % 4) as 0 | 1 | 2 | 3 });
        },
        Delete: () => {
          if (selection.kind !== 'none' && selection.kind !== 'tile' && selection.kind !== 'room') {
            commitQuest(removeSelection(chapter.quest, selection));
            setSelection({ kind: 'none' });
          }
        },
        Backspace: () => {
          if (selection.kind !== 'none' && selection.kind !== 'tile' && selection.kind !== 'room') {
            commitQuest(removeSelection(chapter.quest, selection));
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
  }, [modal, undo, redo, patchOpts, selection, chapter.quest, opts.furnitureW, opts.furnitureH, opts.furnitureRot, commitQuest]);

  // Expose debug handle on window (matches dev/ convention)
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
    copy.quest.order = pack.chapters.length;
    copy.i18n.title.en = `${src.i18n.title.en} (Copy)`;
    const chapters = pack.chapters.slice();
    chapters.splice(idx + 1, 0, copy);
    commitPack({ ...pack, chapters });
    setChapterIndex(idx + 1);
  };

  const deleteChapter = (idx: number) => {
    if (pack.chapters.length <= 1) return;
    const chapters = pack.chapters.filter((_, i) => i !== idx);
    commitPack({ ...pack, chapters });
    setChapterIndex(Math.max(0, Math.min(idx, chapters.length - 1)));
    setSelection({ kind: 'none' });
  };

  const moveChapter = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= pack.chapters.length) return;
    const chapters = pack.chapters.slice();
    const [item] = chapters.splice(idx, 1);
    chapters.splice(target, 0, item);
    commitPack({ ...pack, chapters });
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
    if (issue.tile && blueprintRef.current) blueprintRef.current.focusTile(issue.tile[0], issue.tile[1]);
  };

  const errorCount = issues.filter((i) => i.severity === 'error').length;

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
          <button type="button" className="ed-btn ed-btn-sm" onClick={() => setModal('balance')} title="Run AI balance simulation">
            <EdIcon name="bot" size={13} /> Balance
          </button>
        </div>

        <div className="ed-divider" />

        <div className="ed-topbar-group">
          <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" disabled={!canUndo(hist)} onClick={undo} title="Undo (Ctrl/Cmd+Z)">
            <EdIcon name="undo" size={13} />
          </button>
          <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" disabled={!canRedo(hist)} onClick={redo} title="Redo (Ctrl/Cmd+Shift+Z)">
            <EdIcon name="redo" size={13} />
          </button>
        </div>

        <div className="ed-chapter-pill" title={`${pack.title.en} · ${chapter.quest.id}`}>
          <b>#{safeChapterIndex + 1}</b>
          <span>{chapter.i18n.title.en || chapter.quest.id}</span>
        </div>

        <div className="ed-topbar-spacer" />

        {/* View Mode Switcher */}
        <div className="ed-segmented" role="group" aria-label="View mode">
          {(['2d', 'split', '3d'] as ViewMode[]).map((vm) => (
            <button key={vm} type="button" className={viewMode === vm ? 'is-active' : ''} onClick={() => setViewMode(vm)}>
              {vm.toUpperCase()}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="ed-btn ed-btn-primary"
          disabled={errorCount > 0}
          title={errorCount > 0 ? `Fix ${errorCount} validation error(s) before playtesting` : 'Playtest live in sandbox mode'}
          onClick={() => setModal('playtest')}
        >
          <EdIcon name="play" size={12} /> Playtest
        </button>
      </header>

      {/* Main Workspace */}
      <div className="ed-workspace">
        <ToolPalette
          quest={chapter.quest}
          tool={tool}
          opts={opts}
          quality={quality}
          cacheEpoch={cacheEpoch}
          hidePreview={modal === 'playtest'}
          onTool={setTool}
          onOpts={patchOpts}
        />

        <main className="ed-center">
          <div className="ed-viewports">
            {(viewMode === '2d' || viewMode === 'split') && (
              <BlueprintCanvas
                ref={blueprintRef}
                quest={chapter.quest}
                tool={tool}
                toolOpts={opts}
                selection={selection}
                layers={layers}
                reachability={reachability}
                onToggleLayer={(k) => setLayers((prev) => ({ ...prev, [k]: !prev[k] }))}
                onSelect={selectAndInspect}
                onPickEdge={handlePickEdge}
                onTileDown={(x, y, o) => applyToolAt(x, y, o.coalesceKey, o.rightClick)}
                onTileDrag={(x, y, o) => applyToolAt(x, y, o.coalesceKey, false)}
                onRectCommit={handleRectCommit}
                onMoveEntity={handleMoveEntity}
                onStrokeEnd={() => setHist((h) => resetCoalesce(h))}
                onEyedrop={handleEyedrop}
              />
            )}

            {/* Unmount 3D Viewport while fullscreen Playtest runs to keep a single WebGL context */}
            {(viewMode === '3d' || viewMode === 'split') && modal !== 'playtest' && (
              <Viewport3D
                chapter={chapter}
                quality={quality}
                workLight={workLight}
                showFog={showFog}
                onQuality={setQuality}
                onWorkLight={setWorkLight}
                onShowFog={setShowFog}
                onPickTile={(sel, [x, y]) => {
                  const hit = entityAtTile(chapter.quest, x, y);
                  selectAndInspect(hit.kind === 'none' ? sel : hit);
                  blueprintRef.current?.focusTile(x, y);
                }}
              />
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
          onTab={setInspectorTab}
          onUpdateQuest={(q) => commitQuest(q)}
          onUpdateChapter={(c) => commitChapter(c)}
          onUpdatePack={(p) => commitPack(p)}
          onSelectChapter={(idx) => {
            setChapterIndex(idx);
            setSelection({ kind: 'none' });
          }}
          onAddChapter={addChapter}
          onDuplicateChapter={duplicateChapter}
          onDeleteChapter={deleteChapter}
          onMoveChapter={moveChapter}
          onSelect={selectAndInspect}
          onPickTriggerSpawn={(trId) => {
            patchOpts({ activeTriggerId: trId });
            setTool('triggerSpawn');
            showToast(`Click tiles to add spawns for "${trId}"`);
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
          onSaveCurrent={() => {
            setLibrary(upsertLibraryPack(pack));
            showToast(`Saved "${pack.title.en}"`);
          }}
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
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'balance' && (
        <BalanceModal chapter={chapter} defaultPreset={pack.partyPreset} onClose={() => setModal(null)} />
      )}
      {modal === 'playtest' && (
        <PlaytestModal chapter={chapter} defaultPreset={pack.partyPreset} onClose={() => setModal(null)} />
      )}

      {toast && <div className="ed-toast" role="status">{toast}</div>}
    </div>
  );
}
