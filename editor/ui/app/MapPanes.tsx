// The plan and the 3D view side by side, and what lies under them: the heat's bar and the list of issues.

import { useRef, useState, type PointerEvent } from 'react';
import { mapSize } from '../../core/grid';
import { entitiesAtTile } from '../../core/ops';
import { BlueprintCanvas } from '../BlueprintCanvas';
import { HeatBar } from '../HeatBar';
import { HeldBar } from '../HeldBar';
import { EdIcon } from '../icons';
import { ValidationDrawer } from '../ValidationDrawer';
import { Viewport3D } from '../Viewport3D';
import type { Editor } from './useEditor';

/** The plan's share of the width, dragged by the bar between the two views. */
function useSplit() {
  const [ratio, setRatio] = useState(0.52);
  const box = useRef<HTMLDivElement>(null);
  const startDrag = (e: PointerEvent) => {
    e.preventDefault();
    if (!box.current) return;
    const { left, width } = box.current.getBoundingClientRect();
    const onMove = (ev: globalThis.PointerEvent) => setRatio(Math.max(0.22, Math.min(0.78, (ev.clientX - left) / Math.max(1, width))));
    const onUp = () => {
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerup', onUp);
    };
    addEventListener('pointermove', onMove);
    addEventListener('pointerup', onUp);
  };
  return { ratio, box, startDrag };
}

export function MapPanes({ ed }: { ed: Editor }) {
  const { view, measures, castShown } = ed;
  const { measured } = measures;
  const { ratio, box, startDrag } = useSplit();
  const split = view.viewMode === 'split';
  return (
    <main className="ed-center">
      <div ref={box} className="ed-viewports">
        {view.viewMode !== '3d' && (
          <div className="ed-pane-slot" style={{ flex: split ? `${ratio} 1 0` : '1 1 0' }}>
            <Plan ed={ed} />
            <HeldBar studio={ed.studio} />
          </div>
        )}
        {split && <div className="ed-splitter" role="separator" aria-orientation="vertical" aria-label="Resize 2D and 3D panes" onPointerDown={startDrag} />}
        {ed.has3d && (
          <div className="ed-pane-slot" style={{ flex: split ? `${1 - ratio} 1 0` : '1 1 0' }}>
            <View3D ed={ed} />
          </div>
        )}
        {castShown && ed.cast && (
          <button type="button" className="ed-cast-banner" title="Back to the foes as you placed them (L)" onClick={() => ed.setCastShown(false)}>
            <EdIcon name="cast" size={12} /> Cast of seed {ed.castSeed} <EdIcon name="close" size={10} />
          </button>
        )}
      </div>

      {measured && view.viewMode !== '3d' && <HeatBar trace={measured.trace} games={measured.games} stale={measured.quest !== ed.quest} kind={measures.kind} onKind={measures.setKind} />}

      <ValidationDrawer issues={ed.issues} open={ed.drawerOpen} onToggle={() => ed.setDrawerOpen((o) => !o)} onJump={ed.jumpTo} onFix={ed.quickFix} />
    </main>
  );
}

function Plan({ ed }: { ed: Editor }) {
  const { quest, view, picking } = ed;
  const { w, h } = mapSize(quest);
  return (
    <BlueprintCanvas
      ref={ed.blueprint}
      quest={quest}
      who={ed.who}
      fitKey={`${ed.pack.id}:${ed.chapterIndex}:${w}x${h}`}
      tool={ed.tool}
      opts={ed.opts}
      selection={ed.selection}
      layers={view.layers}
      reachability={ed.reachability}
      cast={ed.castShown ? ed.cast : null}
      heat={ed.measures.heat}
      pickMode={picking.mode}
      work={ed.studio.work}
      onToggleLayer={view.toggleLayer}
      onSelect={ed.inspect}
      onPick={picking.answer}
      onCancelPick={picking.cancel}
      onStrokeEnd={ed.history.endStroke}
      {...ed.mapEdits}
    />
  );
}

function View3D({ ed }: { ed: Editor }) {
  const { view } = ed;
  return (
    <Viewport3D
      ref={ed.viewport3d}
      chapter={ed.chapter}
      castSeed={ed.castShown && ed.cast ? ed.castSeed : null}
      selection={ed.selection}
      quality={view.quality}
      workLight={view.workLight}
      showFog={view.showFog}
      onQuality={view.setQuality}
      onWorkLight={view.setWorkLight}
      onShowFog={view.setShowFog}
      onPickTile={(sel, [x, y]) => {
        ed.inspect(sel.kind === 'tile' ? (entitiesAtTile(ed.quest, x, y)[0] ?? sel) : sel);
        ed.blueprint.current?.focusTile(x, y);
      }}
    />
  );
}
