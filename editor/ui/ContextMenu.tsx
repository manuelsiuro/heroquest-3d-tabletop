// The menu of a right click, or of a finger held on the map.

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { QuestDef } from '../../src/engine/types';
import { KINDS, nameOf, refKey, isObject } from '../core/objects';
import { entitiesAtTile } from '../core/ops';
import type { ObjectRef, Selection } from '../core/types';
import { EdIcon } from './icons';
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
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: at.x, top: at.y });
  useLayoutEffect(() => {
    const { width, height } = box.current!.getBoundingClientRect();
    setPos({ left: Math.max(4, Math.min(innerWidth - width - 4, at.x)), top: Math.max(4, Math.min(innerHeight - height - 4, at.y)) });
    box.current!.querySelector('button')?.focus({ preventScroll: true });
  }, [at]);
  useEffect(() => {
    const onDown = (e: PointerEvent) => !box.current?.contains(e.target as Node) && onClose();
    addEventListener('pointerdown', onDown, true);
    addEventListener('blur', onClose);
    return () => {
      removeEventListener('pointerdown', onDown, true);
      removeEventListener('blur', onClose);
    };
  }, [onClose]);

  const onKey = (e: KeyboardEvent) => {
    const items = [...box.current!.querySelectorAll('button')];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 }[e.key];
    if (to !== undefined) items[(to + items.length) % items.length].focus();
    else if (e.key === 'Escape' || e.key === 'Tab') onClose();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  const [x, y] = at.tile;
  const letter = q.map[y]?.[x] ?? '#';
  const others = entitiesAtTile(q, x, y).filter((r): r is ObjectRef => isObject(r) && canPick(r) && !(isObject(selection) && refKey(r) === refKey(selection)));
  const item = (key: string, label: string, onClick: () => void, icon?: Parameters<typeof EdIcon>[0]['name'], hint?: string) => (
    <button key={key} type="button" role="menuitem" onClick={() => { onClose(); onClick(); }}>
      {icon ? <EdIcon name={icon} size={13} /> : <span />}
      <span>{label}</span>
      {hint && <kbd>{hint}</kbd>}
    </button>
  );
  return (
    <div ref={box} className="ed-menu" role="menu" aria-label={`At (${x}, ${y})`} style={pos} onKeyDown={onKey} onContextMenu={(e) => e.preventDefault()}>
      <div className="ed-menu-head">{isObject(selection) ? nameOf(q, selection) : selection.kind === 'many' ? `${selection.items.length} objects` : selection.kind === 'area' ? `Area ${selection.w}×${selection.h}` : `(${x}, ${y})`}</div>
      {commandsFor(selection).map((id) => item(id, COMMANDS[id].label.replace(/ \(.*\)/, ''), () => run(id), COMMANDS[id].icon, keyOf(id)))}
      {(others.length > 0 || (/[^#., ]/.test(letter) && selection.kind !== 'room')) && <hr />}
      {others.map((r) => item(refKey(r), `Select ${KINDS[r.kind].label}: ${nameOf(q, r)}`, () => onSelect(r)))}
      {/[^#., ]/.test(letter) && selection.kind !== 'room' && item('room', `Select Room ${letter}`, () => onSelect({ kind: 'room', letter }))}
    </div>
  );
}
