// The state of the whole editor and what may be done with it, from which the bars, panes and dialogs are drawn.
// Each concern has its hook beside this file; here they meet.

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { FolkId } from '../../../src/content/world/folk';
import type { QuestDef } from '../../../src/engine/types';
import type { ScenarioChapter } from '../../../src/scenario/pack';
import { castOf } from '../../core/cast';
import { createBlankScenario } from '../../core/grid';
import { lastPlace, type InspectorTab } from '../../core/lastPlace';
import { selectionStands } from '../../core/objects';
import { loadActiveScenario, loadPrefs, savePrefs } from '../../core/storage';
import { folkLabel } from '../../core/talks';
import { INITIAL_OPTS } from '../../core/tools';
import type { EditorIssue, QuickFixId, Selection, ToolId, ToolOptions } from '../../core/types';
import { applyQuickFix, computeReachability, diagnoseChapter } from '../../core/validate';
import type { PlaytestRun } from '../../runtime/playtestRun';
import type { BlueprintHandle } from '../BlueprintCanvas';
import type { CommandId } from '../shortcuts';
import { useAutosave } from '../useAutosave';
import { useMapStudio } from '../useMapStudio';
import { usePackHistory } from '../usePackHistory';
import { useShortcuts } from '../useShortcuts';
import type { Viewport3DHandle } from '../Viewport3D';
import { chapterActions } from './chapterActions';
import { commandActions } from './commandActions';
import { useCacheEpoch } from './useCacheEpoch';
import { useDialogs } from './useDialogs';
import { useMapEdits } from './useMapEdits';
import { useMeasures } from './useMeasures';
import { usePicking } from './usePicking';
import { STORAGE_FULL, useScenarios } from './useScenarios';
import { useSteps } from './useSteps';
import { useToast } from './useToast';
import { useWorkspaceView } from './useWorkspaceView';

function useEditorState() {
  const [prefs] = useState(loadPrefs);
  const [loaded] = useState(loadActiveScenario);
  const history = usePackHistory(() => loaded.pack ?? createBlankScenario());
  const { editPack, editChapter } = history;
  const pack = history.hist.present;
  const [was] = useState(() => lastPlace(prefs, pack));
  const [shown, setShown] = useState(was.chapter);
  const chapterIndex = Math.min(Math.max(0, shown), pack.chapters.length - 1);
  const chapter = pack.chapters[chapterIndex];
  const { quest } = chapter;

  const [tool, setTool] = useState<ToolId>(was.tool);
  const [opts, setOpts] = useState<ToolOptions>(INITIAL_OPTS);
  const patchOpts = useCallback((p: Partial<ToolOptions>) => setOpts((was) => ({ ...was, ...p })), []);
  const [selection, setSelection] = useState<Selection>({ kind: 'none' });
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>(was.tab);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const blueprint = useRef<BlueprintHandle>(null);
  const viewport3d = useRef<Viewport3DHandle>(null);

  const { toast, showToast } = useToast();
  const view = useWorkspaceView(prefs);
  const dialogs = useDialogs();
  const picking = usePicking(() => showToast('Pick cancelled'));
  const measures = useMeasures(quest);
  const has3d = view.viewMode !== '2d' && dialogs.modal !== 'playtest';
  const cacheEpoch = useCacheEpoch(dialogs.modal === 'playtest' ? 'playtest' : has3d ? 'pane' : null);

  useEffect(() => {
    if (loaded.error) showToast(loaded.error);
  }, [loaded, showToast]);

  // What was selected may be gone after an undo, an erasure or a cut
  useEffect(() => {
    if (!selectionStands(quest, selection)) setSelection({ kind: 'none' });
  }, [quest, selection]);
  useEffect(() => {
    if (opts.activeTriggerId && !quest.triggers?.some((t) => t.id === opts.activeTriggerId)) patchOpts({ activeTriggerId: null });
  }, [quest.triggers, opts.activeTriggerId, patchOpts]);

  // the checks take their time on a big map: a brush does not wait for them
  const checked = useDeferredValue(pack);
  const issues = useMemo(() => diagnoseChapter(checked.chapters[chapterIndex] ?? chapter, checked), [checked, chapterIndex, chapter]);
  const errors = issues.filter((i) => i.severity === 'error').length;
  const [castSeed, setCastSeed] = useState(1);
  const [castShown, setCastShown] = useState(false);
  const cast = useMemo(() => (castShown || inspectorTab === 'cast' ? castOf(quest, castSeed) : null), [quest, castSeed, castShown, inspectorTab]);
  const reachability = useMemo(() => (view.layers.reachability ? computeReachability(quest) : null), [quest, view.layers.reachability]);
  const who = useCallback((folk: FolkId) => folkLabel(chapter, folk), [chapter]);

  const editThisChapter = useCallback(
    (change: (c: ScenarioChapter) => ScenarioChapter, coalesceKey?: string) => editChapter(chapterIndex, change, coalesceKey),
    [editChapter, chapterIndex]
  );
  const editQuest = useCallback(
    (change: (q: QuestDef) => QuestDef, coalesceKey?: string) =>
      editThisChapter((c) => {
        const next = change(c.quest);
        return next === c.quest ? c : { ...c, quest: next };
      }, coalesceKey),
    [editThisChapter]
  );
  /** Another chapter, or another scenario's, comes on screen. */
  const dropPick = picking.drop;
  const show = useCallback(
    (chapterToShow: number) => {
      setShown(chapterToShow);
      setSelection({ kind: 'none' });
      dropPick();
    },
    [dropPick]
  );
  /** Selects, and shows the card of an object. */
  const inspect = useCallback((sel: Selection) => {
    setSelection(sel);
    if (sel.kind !== 'none' && sel.kind !== 'tile') setInspectorTab('inspect');
  }, []);

  const studio = useMapStudio({ pack, chapter, selection, tool, opts, layers: view.layers, prefs, blueprint, editChapter: editThisChapter, editQuest, onSelect: inspect, onLaid: setSelection, onShowMap: view.showMap, onToast: showToast });
  const { viewMode, layers, quality, workLight, showFog, toolNames } = view;
  const { hidden, locked, minimap } = studio;
  useEffect(() => {
    savePrefs({ viewMode, layers, quality, workLight, showFog, toolNames, hidden: [...hidden], locked: [...locked], minimap, pack: pack.id, chapter: chapterIndex, tab: inspectorTab, tool });
  }, [viewMode, layers, quality, workLight, showFog, toolNames, hidden, locked, minimap, pack.id, chapterIndex, inspectorTab, tool]);

  const autosave = useAutosave(pack, useCallback(() => showToast(STORAGE_FULL), [showToast]));
  const steps = useSteps({ history, chapterIndex, selection, show, onSelect: setSelection, onToast: showToast });
  const shared = { pack, chapterIndex, history, show, keepVersion: studio.keepVersion, onToast: showToast };
  const chapters = chapterActions(shared);
  const scenarios = useScenarios({ ...shared, autosave, onAnother: measures.forget });
  const mapEdits = useMapEdits({ quest, tool, opts, selection, studio, editQuest, setTool, patchOpts, setSelection, onToast: showToast });

  // ---------------------------------------------------------------- from one part to another

  const focusTile = (x: number, y: number) => {
    view.showMap();
    blueprint.current?.focusTile(x, y);
    viewport3d.current?.focusTile(x, y);
  };
  /** Another tool in hand, and nothing else. */
  const pickTool = (t: ToolId) => {
    setTool(t);
    studio.dropHeld();
  };
  /** One of the inspector's tabs, in front on a narrow screen too. */
  const showTab = (t: InspectorTab) => {
    setInspectorTab(t);
    view.setPane('edit');
  };
  /** Out of a dialog, to a chapter's map and what is to be seen on it. */
  const openChapter = (i: number, issue?: EditorIssue) => {
    dialogs.close();
    if (i !== chapterIndex) show(i);
    view.showMap();
    if (!issue) return;
    // once the chapter's map is on screen
    setTimeout(() => {
      if (issue.selection) inspect(issue.selection);
      if (issue.tile) blueprint.current?.focusTile(...issue.tile);
    }, 0);
  };
  const jumpTo = (issue: EditorIssue) => {
    if (issue.story) dialogs.openStory(issue.story);
    if (issue.selection) inspect(issue.selection);
    if (issue.tile) focusTile(...issue.tile);
  };
  const quickFix = (id: QuickFixId) => {
    const done = editThisChapter((c) => applyQuickFix(c, id));
    showToast(done ? 'Applied quick fix' : 'Nothing here can be fixed automatically: please change it by hand.');
  };

  // ---------------------------------------------------------------- playing it

  /** Whether the chapter may be played; if not, its errors are shown. */
  const isSound = (before: string): boolean => {
    if (!errors) return true;
    setDrawerOpen(true);
    showToast(`Fix ${errors} validation error(s) before ${before}.`);
    return false;
  };
  const playtest = (seed = 42, preset = pack.partyPreset, finds = true) => {
    if (isSound('playtesting')) dialogs.openPlaytest({ seed, preset, finds });
  };
  const playSetup = (seed: number, run: PlaytestRun) => dialogs.openPlaytest({ seed, preset: pack.partyPreset, finds: true, run });
  const openBalance = () => {
    if (isSound('running balance simulation')) dialogs.open('balance');
  };
  /** Asks how to play from a chapter: that one, or `whole`, on to the end. */
  const openSetup = (from: number, whole: boolean) => {
    const faulty = pack.chapters.findIndex((c, i) => (i === from || (whole && i > from)) && diagnoseChapter(c, pack).some((x) => x.severity === 'error'));
    if (faulty >= 0) return showToast(`Chapter ${faulty + 1} has errors: mend them before playing.`);
    if (from !== chapterIndex) show(from);
    dialogs.openSetup({ company: from ? 'before' : 'fresh', chain: whole, seed: 42 });
  };

  return {
    history, pack, chapterIndex, chapter, quest, editPack, editChapter, editThisChapter, editQuest,
    tool, setTool, pickTool, opts, patchOpts, selection, setSelection, inspect, inspectorTab, setInspectorTab,
    drawerOpen, setDrawerOpen, blueprint, viewport3d, toast, showToast,
    view, has3d, cacheEpoch, dialogs, picking, measures, issues, errors, reachability, who,
    cast, castSeed, setCastSeed, castShown, setCastShown,
    studio, autosave, steps, chapters, scenarios, mapEdits,
    show, showTab, focusTile, openChapter, jumpTo, quickFix, playtest, playSetup, openBalance, openSetup,
  };
}
export type EditorState = ReturnType<typeof useEditorState>;

/** `window.__editor`, for a look from the browser's console and from scripts. */
function useDebugHandle({ pack, chapter, issues, view: { setViewMode }, dialogs: { open }, setTool, setInspectorTab, blueprint }: EditorState) {
  useEffect(() => {
    const api = {
      pack: () => pack,
      chapter: () => chapter,
      issues: () => issues,
      setViewMode,
      setModal: open,
      setTool,
      setTab: setInspectorTab,
      openTemplates: () => open('templates'),
      camera: () => blueprint.current?.camera(),
    };
    Object.assign(window, { __editor: api });
    return () => {
      delete (window as { __editor?: unknown }).__editor;
    };
  }, [pack, chapter, issues, setViewMode, open, setTool, setInspectorTab, blueprint]);
}

export function useEditor() {
  const state = useEditorState();
  const actions = commandActions(state);
  useShortcuts(actions, !state.dialogs.modal);
  useDebugHandle(state);
  return { ...state, run: (id: CommandId) => void actions[id]() };
}
export type Editor = ReturnType<typeof useEditor>;
