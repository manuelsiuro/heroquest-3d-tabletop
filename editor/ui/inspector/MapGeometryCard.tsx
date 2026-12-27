// The Quest tab's card for the map's size: resize, crop and shift, asking first when things would be lost.

import { useState } from 'react';
import type { QuestDef } from '../../../src/engine/types';
import { autoCropMap, mapSize, pruneUnusedThemes, resizeMap, shiftMap } from '../../core/grid';
import { countObjects } from '../../core/objects';
import { type ResizeAnchorOpt } from '../../core/types';
import { MAP_MAX } from '../../../src/scenario/pack';
import { NumberField, type EditQuest } from './fields';

type Anchor = ResizeAnchorOpt['anchor'];

export function MapGeometryCard({ q, edit }: { q: QuestDef; edit: EditQuest }) {
  const { w, h } = mapSize(q);
  const [width, setWidth] = useState(w);
  const [height, setHeight] = useState(h);
  const [anchor, setAnchor] = useState<Anchor>('nw');
  /** A change that loses things, waiting for a yes. It is worked out again then: the map may have been edited. */
  const [pending, setPending] = useState<{ label: string; change(q: QuestDef): QuestDef } | null>(null);

  const lostBy = (change: (q: QuestDef) => QuestDef) => countObjects(q) - countObjects(change(q));
  const request = (label: string, change: (q: QuestDef) => QuestDef) => {
    if (lostBy(change) > 0) setPending({ label, change });
    else edit(change);
  };
  const lost = pending ? lostBy(pending.change) : 0;

  return (
    <div className="ed-card">
      <div className="ed-card-title">Map Geometry ({w}×{h})</div>
      <div className="ed-field-row-3">
        <NumberField label="Width" min={8} max={MAP_MAX} value={width} onChange={setWidth} />
        <NumberField label="Height" min={6} max={MAP_MAX} value={height} onChange={setHeight} />
        <label className="ed-field">
          <span className="ed-label">Anchor</span>
          <select className="ed-select" value={anchor} onChange={(e) => setAnchor(e.target.value as Anchor)}>
            <option value="nw">NW</option>
            <option value="center">Center</option>
            <option value="se">SE</option>
          </select>
        </label>
      </div>
      {pending ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5, padding: 6, borderRadius: 5, background: 'rgba(240,96,80,0.12)', border: '1px solid var(--ed-fail)' }}>
          <span style={{ fontSize: '0.6875rem', color: 'var(--ed-warn)' }}>
            {pending.label} will remove {lost} object{lost === 1 ? '' : 's'} left off the map.
          </span>
          <div style={{ display: 'flex', gap: 4 }}>
            <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" onClick={() => { edit(pending.change); setPending(null); }}>
              Confirm Crop
            </button>
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => setPending(null)}>Cancel</button>
          </div>
        </div>
      ) : (
        <button type="button" className="ed-btn ed-btn-sm" onClick={() => request(`Resize to ${width}×${height}`, (q) => resizeMap(q, width, height, { anchor }))}>
          Apply Resize
        </button>
      )}
      <button type="button" className="ed-btn ed-btn-sm" onClick={() => edit((q) => autoCropMap(q, 1))}>
        Auto-Crop Rock Border
      </button>
      <div className="ed-section-label" style={{ marginTop: 4 }}>Shift Map</div>
      <div style={{ display: 'flex', gap: 4 }}>
        {([['←', 'west', -1, 0], ['↑', 'north', 0, -1], ['↓', 'south', 0, 1], ['→', 'east', 1, 0]] as const).map(([arrow, side, dx, dy]) => (
          <button key={side} type="button" className="ed-btn ed-btn-sm" style={{ flex: 1 }} aria-label={`Shift map ${side}`} onClick={() => request(`Shift ${side}`, (q) => shiftMap(q, dx, dy))}>{arrow}</button>
        ))}
      </div>
      <button type="button" className="ed-btn ed-btn-sm" onClick={() => edit(pruneUnusedThemes)}>
        Prune Unused Themes
      </button>
    </div>
  );
}
