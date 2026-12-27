// The side panel of the tools that work on the map as a whole: select, area, line, corridor, measure, sight.

import type { ToolId } from '../core/types';
import { EdIcon } from './icons';
import { CheckField } from './inspector/fields';
import type { RunCommand } from './inspector/ManyCard';
import { COMMANDS, keyOf, titleOf, type CommandId } from './shortcuts';

const HELP: Partial<Record<ToolId, string[]>> = {
  select: [
    'Click a thing to inspect it; click again for what lies below.',
    'Drag it to move it. Shift+Drag selects all in a rectangle, Shift+Click adds one or takes it out.',
    'Right-click (or hold a finger still) for a menu.',
    'Drag the map’s edge to make it larger or smaller.',
  ],
  area: ['Drag a rectangle over floors, walls and objects. Then drag it, turn it, copy it, save it as a piece, or make a room of it.', 'It must land on rock.'],
  line: ['Drag from one end to the other, or click both.'],
  corridor: ['Drag from room to room, or click both: a corridor is dug through the rock with a door at each end.', 'It goes round other rooms and uses corridors on its way.'],
  measure: ['Drag, or click two tiles: the straight distance, and the steps of a walk round walls and furniture.', 'Locked, secret and barred doors on the way are named.'],
  sight: ['Press on a tile, or drag over the map, to see what is seen from there.', 'Gold: in the line of sight. Blue: seen because its room is lit.'],
};
const WHOLE: CommandId[] = ['turnMap', 'mirrorMap', 'crop'];
const WHOLE_LABELS = ['Rotate', 'Mirror', 'Crop'];

export function MapToolPanel({ tool, doorsOpen, onDoorsOpen, run }: { tool: ToolId; doorsOpen: boolean; onDoorsOpen(on: boolean): void; run: RunCommand }) {
  const lines = HELP[tool];
  if (!lines) return null;
  return (
    <>
      {tool === 'sight' && <CheckField label="Doors open" checked={doorsOpen} onChange={onDoorsOpen} />}
      <ul className="ed-tool-help">
        {lines.map((l) => <li key={l}>{l}</li>)}
      </ul>
      {(tool === 'select' || tool === 'area') && (
        <>
          <button type="button" className="ed-btn" title={titleOf('pieces')} onClick={() => run('pieces')}>
            <EdIcon name="pieces" size={13} /> Ready Pieces…
          </button>
          <div>
            <div className="ed-section-label">Whole Map</div>
            <div className="ed-segmented" style={{ width: '100%' }}>
              {WHOLE.map((id, i) => (
                <button key={id} type="button" style={{ flex: 1 }} title={COMMANDS[id].label} onClick={() => run(id)}>{WHOLE_LABELS[i]}</button>
              ))}
            </div>
          </div>
          <div className="ed-hint">All keys: {keyOf('help')}. Find anything: {keyOf('palette')}.</div>
        </>
      )}
    </>
  );
}
