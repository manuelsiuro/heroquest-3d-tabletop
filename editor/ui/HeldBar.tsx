// The bar over the map while a piece is in hand: turn it, say how it lands, put it down. A finger has no
// other way to do these.

import { pieceSummary } from '../core/fragment';
import { mapSize } from '../core/grid';
import { EdIcon } from './icons';
import { titleOf } from './shortcuts';
import type { MapStudio } from './useMapStudio';

export function HeldBar({ studio }: { studio: MapStudio }) {
  const { held } = studio;
  if (!held) return null;
  const { w, h } = mapSize(held.fragment.quest);
  const hasFloor = held.fragment.quest.map.some((r) => /[^ #]/.test(r));
  return (
    <div className="ed-held" role="toolbar" aria-label="The piece in hand">
      <span className={held.misfit ? 'is-bad' : ''} role="status" title={pieceSummary(held.fragment)}>
        {held.misfit ?? `${w}×${h} at (${held.x}, ${held.y})`}
      </span>
      <div>
        <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" title={titleOf('rotate')} aria-label="Rotate the piece" onClick={() => studio.turn('right')}>
          <EdIcon name="rotate" size={14} />
        </button>
        <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" title={titleOf('mirror')} aria-label="Mirror the piece" onClick={() => studio.turn('mirror')}>
          <EdIcon name="mirror" size={14} />
        </button>
        <button type="button" className={`ed-btn ed-btn-sm ${held.over ? 'is-on' : ''}`} aria-pressed={held.over} title="What is under it gives way" onClick={() => studio.setHeldOption({ over: !held.over })}>
          Overwrite
        </button>
        {hasFloor && <button type="button" className={`ed-btn ed-btn-sm ${held.join ? 'is-on' : ''}`} aria-pressed={held.join} title="Dig a corridor to the rest of the map when nothing leads to it" onClick={() => studio.setHeldOption({ join: !held.join })}>
          Dig a Way
        </button>}
        <button type="button" className="ed-btn ed-btn-sm ed-btn-primary" disabled={Boolean(held.misfit)} title={titleOf('place')} onClick={() => studio.putDown()}>
          Place
        </button>
        <button type="button" className="ed-btn ed-btn-sm" title="Let it go (Esc)" onClick={() => studio.dropHeld()}>
          Cancel
        </button>
      </div>
    </div>
  );
}
