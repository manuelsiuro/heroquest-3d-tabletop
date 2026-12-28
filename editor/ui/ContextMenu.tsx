// The menu of a right click, or of a finger held on the map.

import type { QuestDef } from '../../src/engine/types';
import { KINDS, nameOf, refKey, isObject } from '../core/objects';
import { entitiesAtTile } from '../core/ops';
import type { ObjectRef, Selection } from '../core/types';
import { Menu, MenuItem } from './Menu';
import { COMMANDS, keyOf, type CommandId } from './shortcuts';
import type { MenuAt } from './useMapStudio';

const OBJECT: CommandId[] = ['cut', 'copy', 'paste', 'duplicate', 'rotate', 'delete', 'selectAlike', 'zoomSelection'];
const MANY: CommandId[] = ['cut', 'copy', 'paste', 'duplicate', 'rotate', 'mirror', 'replace', 'savePiece', 'delete', 'zoomSelection'];
const AREA: CommandId[] = ['cut', 'copy', 'paste', 'duplicate', 'rotate', 'mirror', 'wallOff', 'clearObjects', 'replace', 'savePiece', 'delete', 'zoomSelection'];
const ROOM: CommandId[] = ['cut', 'copy', 'paste', 'duplicate', 'selectRoom', 'doorsRound', 'savePiece', 'delete', 'zoomSelection'];
const BARE: CommandId[] = ['paste', 'selectRoom', 'selectAll', 'pieces', 'fit'];

const commandsFor = (sel: Selection): CommandId[] => (sel.kind === 'many' ? MANY : sel.kind === 'area' ? AREA : sel.kind === 'room' ? ROOM : isObject(sel) ? OBJECT : BARE);

export function ContextMenu({ q, at, selection, canPick, onSelect, run, onClose }: {
  q: QuestDef;
  at: MenuAt;
  selection: Selection;
  canPick(ref: ObjectRef): boolean;
  onSelect(sel: Selection): void;
  run(id: CommandId): void;
  onClose(): void;
}) {
  const [x, y] = at.tile;
  const letter = q.map[y]?.[x] ?? '#';
  const others = entitiesAtTile(q, x, y).filter((r): r is ObjectRef => isObject(r) && canPick(r) && !(isObject(selection) && refKey(r) === refKey(selection)));
  const pick = (act: () => void) => () => {
    onClose();
    act();
  };
  return (
    <Menu label={`At (${x}, ${y})`} at={at} onClose={onClose}>
      <div className="ed-menu-head">{isObject(selection) ? nameOf(q, selection) : selection.kind === 'many' ? `${selection.items.length} objects` : selection.kind === 'area' ? `Area ${selection.w}×${selection.h}` : `(${x}, ${y})`}</div>
      {commandsFor(selection).map((id) => <MenuItem key={id} label={COMMANDS[id].label.replace(/ \(.*\)/, '')} icon={COMMANDS[id].icon} hint={keyOf(id)} onClick={pick(() => run(id))} />)}
      {(others.length > 0 || (/[^#., ]/.test(letter) && selection.kind !== 'room')) && <hr />}
      {others.map((r) => <MenuItem key={refKey(r)} label={`Select ${KINDS[r.kind].label}: ${nameOf(q, r)}`} onClick={pick(() => onSelect(r))} />)}
      {/[^#., ]/.test(letter) && selection.kind !== 'room' && <MenuItem label={`Select Room ${letter}`} onClick={pick(() => onSelect({ kind: 'room', letter }))} />}
    </Menu>
  );
}
