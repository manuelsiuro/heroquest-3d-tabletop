// The Outline tab: everything in the chapter by kind, to find, select, rename, hide and lock.

import { useMemo, useState } from 'react';
import type { FolkId } from '../../src/content/world/folk';
import type { QuestDef } from '../../src/engine/types';
import { isObject, KINDS, refKey, type LockId } from '../core/objects';
import { outline, type OutlineGroup, type OutlineRow } from '../core/outline';
import type { EditorIssue, ObjectKind, ObjectRef, Selection } from '../core/types';
import { EdIcon } from './icons';
import { WindowedList } from './Pickers';
import type { MapStudio } from './useMapStudio';

type Line = { id: string; group: OutlineGroup; row?: OutlineRow };

function Switch({ on, what, icon, off, onFlip }: { on: boolean; what: string; icon: 'eye' | 'unlock'; off: 'hidden' | 'lock'; onFlip(): void }) {
  const label = icon === 'eye' ? `Hide ${what}` : `Lock ${what}`;
  return (
    <button type="button" className={`ed-outline-switch ${on ? 'is-on' : ''}`} aria-pressed={on} aria-label={label} title={on ? label.replace(/^Hide/, 'Show').replace(/^Lock/, 'Unlock') : `${label}: ${icon === 'eye' ? 'not drawn, not picked' : 'not picked, not erased'}`} onClick={onFlip}>
      <EdIcon name={on ? off : icon} size={13} />
    </button>
  );
}

/** The new id of a thing, typed in its row. */
function RenameField({ id, onDone }: { id: string; onDone(next: string | null): void }) {
  const [text, setText] = useState(id);
  return (
    <input
      className="ed-input ed-mono"
      aria-label="New id"
      autoFocus
      value={text}
      onChange={(e) => setText(e.target.value)}
      onFocus={(e) => e.target.select()}
      onBlur={() => onDone(text === id ? null : text)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') onDone(null);
      }}
    />
  );
}

export function Outliner({ q, who, issues, selection, studio, onSelect, onFocusTile, onRename }: {
  q: QuestDef;
  /** What this chapter calls a villager. */
  who(folk: FolkId): string;
  issues: readonly EditorIssue[];
  selection: Selection;
  studio: MapStudio;
  onSelect(sel: Selection): void;
  onFocusTile(x: number, y: number): void;
  onRename(ref: ObjectRef, id: string): void;
}) {
  const [search, setSearch] = useState('');
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const [renaming, setRenaming] = useState<string | null>(null);
  const groups = useMemo(() => outline(q, issues, search, who), [q, issues, search, who]);
  const lines = useMemo(
    () => groups.flatMap((group): Line[] => [{ id: `head:${group.kind}`, group }, ...(closed.has(group.kind) && !search ? [] : group.rows.map((row) => ({ id: row.key, group, row })))]),
    [groups, closed, search]
  );
  const chosen = new Set(selection.kind === 'many' ? selection.items.map(refKey) : selection.kind === 'room' ? [`room:${selection.letter}`] : isObject(selection) ? [refKey(selection)] : []);
  const total = groups.reduce((n, g) => n + g.rows.length, 0);

  const head = ({ kind, label, rows }: OutlineGroup) => {
    const faults = rows.filter((r) => r.problem).length;
    return (
      <div className="ed-outline-head">
        <button type="button" aria-expanded={!closed.has(kind)} onClick={() => setClosed((was) => new Set(was.has(kind) ? [...was].filter((k) => k !== kind) : [...was, kind]))}>
          <EdIcon name={closed.has(kind) && !search ? 'down' : 'up'} size={11} />
          <b>{label}</b>
          <span className="ed-mono">{rows.length}</span>
          {faults > 0 && <i className="ed-outline-fault" title={`${faults} with a problem`} />}
        </button>
        {kind !== 'room' && (
          <>
            <button type="button" className="ed-outline-switch" aria-label={`Select all ${label}`} title={`Select all ${label}`} onClick={() => studio.selectKind(kind)}>
              <EdIcon name="area" size={13} />
            </button>
            <Switch on={studio.hidden.has(kind)} what={label} icon="eye" off="hidden" onFlip={() => studio.toggleHidden(kind)} />
            <Switch on={studio.locked.has(kind)} what={label} icon="unlock" off="lock" onFlip={() => studio.toggleLocked(kind)} />
          </>
        )}
      </div>
    );
  };

  const line = (group: OutlineGroup, row: OutlineRow) => {
    const id = row.id;
    const named = group.kind !== 'room' && Boolean(KINDS[group.kind as ObjectKind].id);
    return (
      <div className={`ed-outline-row ${chosen.has(row.key) ? 'is-on' : ''}`}>
        {renaming === row.key ? (
          <RenameField
            id={id ?? ''}
            onDone={(next) => {
              setRenaming(null);
              if (next && isObject(row.sel)) onRename(row.sel, next);
            }}
          />
        ) : (
          <button
            type="button"
            title={row.problem?.message ?? 'Select and show on the map'}
            onClick={() => {
              onSelect(row.sel);
              if (row.at) onFocusTile(...row.at);
            }}
          >
            {row.problem && <i className={`ed-outline-fault is-${row.problem.severity}`} />}
            <span className="ed-ellipsis">{row.name}</span>
            {id && <code>{id}</code>}
            {row.at && <span className="ed-mono">{row.at.join(',')}</span>}
          </button>
        )}
        {named && renaming !== row.key && (
          <button type="button" className="ed-outline-switch" aria-label={`Rename the id of ${row.name}`} title={id ? 'Rename its id, here and wherever it is named' : 'Give it an id'} onClick={() => setRenaming(row.key)}>
            <EdIcon name="edit" size={12} />
          </button>
        )}
      </div>
    );
  };

  const ground = (id: LockId, label: string) => (
    <button type="button" className={`ed-chip ${studio.locked.has(id) ? 'is-on' : ''}`} aria-pressed={studio.locked.has(id)} onClick={() => studio.toggleLocked(id)}>
      <EdIcon name={studio.locked.has(id) ? 'lock' : 'unlock'} size={12} /> {label}
    </button>
  );

  return (
    <div className="ed-outliner">
      <input type="search" className="ed-input" placeholder="Name, id, kind or x,y…" aria-label="Search the chapter" value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="ed-chip-grid">
        {ground('tiles', 'Lock floors')}
        {ground('terrain', 'Lock terrain')}
      </div>
      <div className="ed-hint" role="status">{total} thing{total === 1 ? '' : 's'}{search ? ' found' : ''}</div>
      <WindowedList items={lines} rowHeight={32} current={[...chosen][0]} filter={search} empty="Nothing here answers." style={{ flex: '1 1 0', minHeight: '10rem' }}>
        {({ group, row }) => (row ? line(group, row) : head(group))}
      </WindowedList>
    </div>
  );
}
