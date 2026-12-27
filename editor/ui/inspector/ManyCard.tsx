// The Inspector's cards for many objects and for an area, and the tools a room shares with them.

import { useState } from 'react';
import type { QuestDef } from '../../../src/engine/types';
import { neighbours } from '../../core/digging';
import { isRoomChar } from '../../core/grid';
import { KINDS, OBJECT_KINDS } from '../../core/objects';
import { objectsOf, selectionOf } from '../../core/selecting';
import type { Selection } from '../../core/types';
import { EdIcon } from '../icons';
import { COMMANDS, titleOf, type CommandId } from '../shortcuts';

export type RunCommand = (id: CommandId) => void;

function Tools({ ids, run }: { ids: CommandId[]; run: RunCommand }) {
  return (
    <div className="ed-tool-grid">
      {ids.map((id) => (
        <button key={id} type="button" className={`ed-btn ed-btn-sm ${id === 'delete' ? 'ed-btn-danger' : ''}`} title={titleOf(id)} onClick={() => run(id)}>
          <EdIcon name={COMMANDS[id].icon ?? 'copy'} size={12} /> {SHORT[id] ?? COMMANDS[id].label}
        </button>
      ))}
    </div>
  );
}
const SHORT: Partial<Record<CommandId, string>> = {
  rotate: 'Rotate',
  mirror: 'Mirror',
  replace: 'Replace…',
  savePiece: 'Save as Piece…',
  wallOff: 'Make a Room',
  clearObjects: 'Clear Objects',
  selectRoom: 'Select Contents',
  doorsRound: 'Doors to Neighbours',
};

/** What the selection holds, kind by kind; a press keeps only that kind. */
function Kinds({ q, selection, onSelect }: { q: QuestDef; selection: Selection; onSelect(sel: Selection): void }) {
  const items = objectsOf(q, selection);
  return (
    <div className="ed-chip-row">
      {OBJECT_KINDS.map((kind) => {
        const own = items.filter((r) => r.kind === kind);
        return own.length ? (
          <button key={kind} type="button" className="ed-chip" title={`Keep only these selected`} onClick={() => onSelect(selectionOf(own))}>
            <b>{own.length}</b> {own.length === 1 ? KINDS[kind].label : KINDS[kind].plural}
          </button>
        ) : null;
      })}
      {!items.length && <span className="ed-hint">No objects in it.</span>}
    </div>
  );
}

export function ManyCard({ q, selection, run, onSelect }: { q: QuestDef; selection: Extract<Selection, { kind: 'many' }>; run: RunCommand; onSelect(sel: Selection): void }) {
  return (
    <div className="ed-card">
      <div className="ed-card-head">
        <span className="ed-card-title">{selection.items.length} Objects</span>
      </div>
      <Kinds q={q} selection={selection} onSelect={onSelect} />
      <Tools ids={['duplicate', 'copy', 'rotate', 'mirror', 'replace', 'savePiece', 'delete']} run={run} />
      <div className="ed-hint">Drag one of them, or use the arrow keys, to move all. Doors stay in their walls unless only doors are selected.</div>
    </div>
  );
}

export function AreaCard({ q, selection, run, onSelect }: { q: QuestDef; selection: Extract<Selection, { kind: 'area' }>; run: RunCommand; onSelect(sel: Selection): void }) {
  return (
    <div className="ed-card">
      <div className="ed-card-head">
        <span className="ed-card-title">Area {selection.w}×{selection.h}</span>
        <span className="ed-badge ed-badge-brass">({selection.x}, {selection.y})</span>
      </div>
      <Kinds q={q} selection={selection} onSelect={onSelect} />
      <Tools ids={['copy', 'cut', 'duplicate', 'rotate', 'mirror', 'wallOff', 'clearObjects', 'replace', 'savePiece', 'delete']} run={run} />
      <div className="ed-hint">With the Area tool, drag it to move it with its floors, walls and doors. It must land on rock.</div>
    </div>
  );
}

export function RoomTools({ q, letter, run, onJoin }: { q: QuestDef; letter: string; run: RunCommand; onJoin(into: string): void }) {
  const next = [...neighbours(q, letter).keys()].filter(isRoomChar);
  const [into, setInto] = useState('');
  const to = next.includes(into) ? into : (next[0] ?? '');
  return (
    <div className="ed-card">
      <div className="ed-card-title">This Room</div>
      <Tools ids={['selectRoom', 'doorsRound', 'copy', 'duplicate', 'rotate', 'mirror', 'savePiece', 'delete']} run={run} />
      {next.length > 0 && (
        <div className="ed-field-row" style={{ alignItems: 'end' }}>
          <label className="ed-field">
            <span className="ed-label">Join into</span>
            <select className="ed-select" value={to} onChange={(e) => setInto(e.target.value)}>
              {next.map((l) => <option key={l} value={l}>Room {l}</option>)}
            </select>
          </label>
          <button type="button" className="ed-btn" onClick={() => onJoin(to)}>Join</button>
        </div>
      )}
    </div>
  );
}
