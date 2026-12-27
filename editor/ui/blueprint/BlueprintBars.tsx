// What floats over the blueprint: the zoom and layers at the top, the status line at the foot.

import { useEffect, useRef, useState } from 'react';
import { isOpenAir } from '../../runtime/previewCatalog';
import type { Tile } from '../../core/objects';
import type { LayerFlags, ToolId } from '../../core/types';
import { EdIcon } from '../icons';
import { titleOf } from '../shortcuts';
import type { BlueprintScene } from './scene';
import { tileInfo } from './tileInfo';

const LAYERS: ReadonlyArray<readonly [keyof LayerFlags, string]> = [
  ['rooms', 'Rooms'],
  ['terrain', 'Terrain'],
  ['furniture', 'Furniture & Scenery'],
  ['doors', 'Doors'],
  ['links', 'Wiring Links'],
  ['entities', 'Entities'],
  ['traps', 'Traps'],
  ['triggers', 'Trigger Spawns'],
  ['reachability', 'Reachability Heatmap'],
  ['grid', 'Grid'],
  ['coords', 'Coords'],
];

interface LayersProps {
  layers: LayerFlags;
  onToggleLayer(k: keyof LayerFlags): void;
}

export function MapBar({ zoomPct, onZoom, onFit, layers, onToggleLayer }: LayersProps & { zoomPct: number; onZoom(factor: number): void; onFit(): void }) {
  return (
    <div className={`ed-float-bar ${layers.coords ? 'is-ruled' : ''}`}>
      <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" title={titleOf('zoomOut')} aria-label="Zoom out" onClick={() => onZoom(0.82)}>
        <EdIcon name="zoomOut" size={13} />
      </button>
      <span className="ed-mono" style={{ padding: '0 0.25rem', color: 'var(--ed-text-2)', minWidth: '2.5rem', textAlign: 'center' }}>
        {zoomPct}%
      </span>
      <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" title={titleOf('zoomIn')} aria-label="Zoom in" onClick={() => onZoom(1.22)}>
        <EdIcon name="zoomIn" size={13} />
      </button>
      <button type="button" className="ed-btn ed-btn-sm" title={titleOf('fit')} onClick={onFit}>
        <EdIcon name="fit" size={13} /> Fit
      </button>
      <button type="button" className={`ed-btn ed-btn-sm ${layers.reachability ? 'is-on' : ''}`} title="Toggle reachability heatmap" onClick={() => onToggleLayer('reachability')}>
        Reach
      </button>
      <LayersMenu layers={layers} onToggleLayer={onToggleLayer} />
    </div>
  );
}

function LayersMenu({ layers, onToggleLayer }: LayersProps) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const onDown = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    addEventListener('keydown', onKey);
    addEventListener('mousedown', onDown);
    return () => {
      removeEventListener('keydown', onKey);
      removeEventListener('mousedown', onDown);
    };
  }, [open]);
  return (
    <div ref={wrap} style={{ position: 'relative' }}>
      <button type="button" aria-haspopup="true" aria-expanded={open} className={`ed-btn ed-btn-sm ${open ? 'is-on' : ''}`} onClick={() => setOpen((o) => !o)}>
        <EdIcon name="layers" size={13} /> Layers
      </button>
      {open && (
        <div className="ed-card" style={{ position: 'absolute', top: '1.875rem', left: 0, width: '12.25rem', zIndex: 40, boxShadow: '0 12px 32px rgba(0,0,0,0.6)' }}>
          {LAYERS.map(([k, label]) => (
            <label key={k} className="ed-check" style={{ fontSize: '0.71875rem' }}>
              <span>{label}</span>
              <input type="checkbox" checked={layers[k]} onChange={() => onToggleLayer(k)} />
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

export function PickBanner({ mode, onCancel }: { mode: 'door' | 'tile'; onCancel(): void }) {
  return (
    <div className="ed-pick-banner">
      <span>{mode === 'door' ? 'Click a door on the map to link it' : 'Click a floor tile on the map'}</span>
      <button type="button" className="ed-btn ed-btn-sm" style={{ height: '1.25rem', fontSize: '0.625rem' }} onClick={onCancel}>
        Cancel (Esc)
      </button>
    </div>
  );
}

export const ReachLegend = () => (
  <div className="ed-reach-legend">
    <span><i style={{ background: '#48c472' }} /> Direct</span>
    <span><i style={{ background: '#82c4ee' }} /> Secret</span>
    <span><i style={{ background: '#e3b552' }} /> Locked</span>
    <span><i style={{ background: '#f06050' }} /> Blocked</span>
  </div>
);

const SHOWS_BRUSH: ReadonlySet<ToolId> = new Set(['paint', 'rect', 'fill']);

function brushLabel({ quest, opts }: BlueprintScene): string {
  if (opts.paintTarget === 'room') return `Room ${opts.roomLetter}`;
  return { rock: 'Rock', corridor: isOpenAir(quest.biome) ? 'Ground' : 'Hall', path: 'Path' }[opts.paintTarget];
}

export function StatusBar({ scene, hoverTile }: { scene: BlueprintScene; hoverTile: Tile | null }) {
  const { quest, cast, who, tool, size } = scene;
  const says = SHOWS_BRUSH.has(tool)
    ? `Brush: ${brushLabel(scene)}`
    : hoverTile
      ? tileInfo(quest, cast, who, hoverTile)
      : matchMedia('(pointer: coarse)').matches
        ? 'Two fingers: pan and zoom'
        : 'Space: pan · Alt: pick';
  return (
    <div className="ed-status-bar">
      <div className="ed-status-pill">
        <span>{says}</span>
      </div>
      <div className="ed-status-pill">
        <span>{size.w}×{size.h}</span>
        <span>·</span>
        <span>{(cast ?? quest).monsters.length} foes</span>
        <span>·</span>
        <span>{quest.doors.length} doors</span>
      </div>
    </div>
  );
}
