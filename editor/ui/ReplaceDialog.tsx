// Turns everything of one type into another, in the selection or on the whole map.

import { useMemo, useState } from 'react';
import type { MonsterType, QuestDef } from '../../src/engine/types';
import { choicesFor, presentIn, REPLACE_LABELS, REPLACEABLE, type Replaceable } from '../core/replace';
import type { Selection } from '../core/types';
import { Dialog } from './Modals';
import { MonsterPicker } from './Pickers';

export function ReplaceDialog({ q, selection, onReplace, onClose }: {
  q: QuestDef;
  selection: Selection;
  onReplace(what: Replaceable, from: string, to: string, sel: Selection | null, said: string): void;
  onClose(): void;
}) {
  const some = selection.kind !== 'none' && selection.kind !== 'tile';
  const [inside, setInside] = useState(selection.kind === 'many' || selection.kind === 'area' || selection.kind === 'room');
  const [what, setWhat] = useState<Replaceable>('monster');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const sel = inside && some ? selection : null;
  const present = useMemo(() => presentIn(q, what, sel), [q, what, sel]);
  const source = present.find((c) => c.id === from) ?? present[0];
  const target = choicesFor(what).find((c) => c.id === to);
  const ready = source && target && source.id !== target.id;
  return (
    <Dialog
      title="Replace"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="ed-btn" onClick={onClose}>Close</button>
          <button type="button" className="ed-btn ed-btn-primary" disabled={!ready} onClick={() => ready && onReplace(what, source.id, target.id, sel, `${source.count} × ${source.label} became ${target.label}`)}>
            {ready ? `Replace ${source.count}` : 'Replace'}
          </button>
        </>
      }
    >
      <div className="ed-segmented" role="group" aria-label="Where" style={{ width: '100%' }}>
        <button type="button" style={{ flex: 1 }} className={sel ? '' : 'is-active'} aria-pressed={!sel} onClick={() => setInside(false)}>Whole map</button>
        <button type="button" style={{ flex: 1 }} className={sel ? 'is-active' : ''} aria-pressed={Boolean(sel)} disabled={!some} onClick={() => setInside(true)}>In the selection</button>
      </div>
      <label className="ed-field">
        <span className="ed-label">What</span>
        <select className="ed-select" value={what} onChange={(e) => { setWhat(e.target.value as Replaceable); setFrom(''); setTo(''); }}>
          {REPLACEABLE.map((r) => <option key={r} value={r}>{REPLACE_LABELS[r]}</option>)}
        </select>
      </label>
      {source ? (
        <>
          <label className="ed-field">
            <span className="ed-label">Every</span>
            <select className="ed-select" value={source.id} onChange={(e) => setFrom(e.target.value)}>
              {present.map((c) => <option key={c.id} value={c.id}>{c.label} ({c.count})</option>)}
            </select>
          </label>
          {what === 'monster' ? (
            <div>
              <span className="ed-label">Becomes{target ? ` ${target.label}` : '…'}</span>
              <MonsterPicker value={to as MonsterType} onChange={setTo} style={{ height: '20rem' }} />
            </div>
          ) : (
            <label className="ed-field">
              <span className="ed-label">Becomes</span>
              <select className="ed-select" value={to} onChange={(e) => setTo(e.target.value)}>
                <option value="">(choose)</option>
                {choicesFor(what).filter((c) => c.id !== source.id).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </label>
          )}
        </>
      ) : (
        <div className="ed-hint">There are none {sel ? 'in the selection' : 'on this map'}.</div>
      )}
    </Dialog>
  );
}
