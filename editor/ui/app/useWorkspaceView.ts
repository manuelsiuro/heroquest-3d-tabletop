// How the workspace is laid out and drawn: the panes, the layers, the 3D view's light.

import { useCallback, useState } from 'react';
import type { EditorPrefs } from '../../core/storage';
import { DEFAULT_LAYERS, type LayerFlags, type ViewMode } from '../../core/types';

export type Pane = 'map' | '3d' | 'tools' | 'edit';

/** Room for one panel only (the same width as in editor.css). */
const isNarrow = () => matchMedia('(max-width: 760px)').matches;

export function useWorkspaceView(prefs: Partial<EditorPrefs>) {
  const [viewMode, setViewMode] = useState<ViewMode>(isNarrow() ? '2d' : (prefs.viewMode ?? 'split'));
  /** A narrow screen shows one panel at a time over the map (the bar at the foot, editor.css). */
  const [pane, setPane] = useState<Pane>('map');
  const [layers, setLayers] = useState<LayerFlags>({ ...DEFAULT_LAYERS, ...prefs.layers });
  const [quality, setQuality] = useState(prefs.quality ?? 'medium');
  const [workLight, setWorkLight] = useState(prefs.workLight ?? true);
  const [showFog, setShowFog] = useState(prefs.showFog ?? false);
  /** As the author chose; until then, a wide window has room for them. */
  const [toolNames, setToolNames] = useState(prefs.toolNames);
  const namesShown = toolNames ?? innerWidth >= 1400;
  return {
    viewMode,
    setViewMode,
    pane,
    setPane,
    layers,
    toggleLayer: useCallback((k: keyof LayerFlags) => setLayers((was) => ({ ...was, [k]: !was[k] })), []),
    quality,
    setQuality,
    workLight,
    setWorkLight,
    showFog,
    setShowFog,
    toolNames,
    namesShown,
    toggleToolNames: () => setToolNames(!namesShown),
    /** On a narrow screen: back to the plan, to see or pick something on it. */
    showMap: () => {
      if (!isNarrow()) return;
      setPane('map');
      setViewMode('2d');
    },
    /** One of the views, brought in front. */
    look: (vm: ViewMode) => {
      setViewMode(vm);
      if (vm !== 'split') setPane(vm === '2d' ? 'map' : '3d');
    },
  };
}
