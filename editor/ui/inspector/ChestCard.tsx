// The Inspector's card for a chest.

import { useState } from 'react';
import type { ValuableId } from '../../../src/engine/types';
import { CHEST_KIND_LABELS, CHEST_KINDS, FIND_CATALOG, goodsLabel, VALUABLES } from '../../core/catalog';
import { moveChest, updateChest } from '../../core/ops';
import { FindPicker, FindRow } from '../Pickers';
import { EdIcon } from '../icons';
import { type CardProps, CheckField, CoordRow, ItemCounter, KeySelect, NumberField, ObjectHead, TextField } from './fields';

export function ChestCard({ q, index, edit, tools }: CardProps) {
  const [picking, setPicking] = useState(false);
  const c = q.chests[index];
  if (!c) return null;
  return (
    <div className="ed-card">
      <ObjectHead title={`Chest (${c.x}, ${c.y})`} onDuplicate={tools.onDuplicate} onDelete={tools.onDelete} />
      <CoordRow q={q} x={c.x} y={c.y} onMove={(nx, ny) => edit((q) => moveChest(q, index, nx, ny))} />
      <TextField label="Chest ID (optional)" value={c.id} placeholder="auto" onChange={(text) => edit((q) => updateChest(q, index, { id: text || undefined }), `chest:${index}:id`)} />
      <div className="ed-field-row">
        <NumberField label="Gold" min={0} value={c.gold} onChange={(n) => edit((q) => updateChest(q, index, { gold: n }), `chest:${index}:gold`)} />
        <NumberField label="Trap Dmg" min={0} value={c.trap ?? 0} onChange={(n) => edit((q) => updateChest(q, index, { trap: n || undefined }), `chest:${index}:trap`)} />
      </div>
      <div className="ed-field-row">
        <TextField label="Relic ID" value={c.relic} placeholder="e.g. ember_crown" options={q.objective.kind === 'retrieve' ? [q.objective.relic] : undefined} onChange={(text) => edit((q) => updateChest(q, index, { relic: text || undefined }), `chest:${index}:relic`)} />
        <KeySelect label="Contains Key" none="none" value={c.key} onChange={(key) => edit((q) => updateChest(q, index, { key }))} />
      </div>
      <label className="ed-field">
        <span className="ed-label">Kind</span>
        <select className="ed-select" value={c.kind ?? ''} onChange={(e) => edit((q) => updateChest(q, index, { kind: e.target.value ? (e.target.value as typeof CHEST_KINDS[number]) : undefined }))}>
          <option value="">Plain Chest</option>
          {CHEST_KINDS.map((k) => <option key={k} value={k}>{CHEST_KIND_LABELS[k]}</option>)}
        </select>
      </label>
      {c.kind === 'rack' && (
        <CheckField label="Contains gear" checked={Boolean(c.gear)} onChange={(on) => edit((q) => updateChest(q, index, { gear: on }))} />
      )}
      {c.kind && (
        <CheckField label="Offers a trinket to choose" checked={Boolean(c.trinket)} onChange={(on) => edit((q) => updateChest(q, index, { trinket: on || undefined }))} />
      )}
      <div className="ed-field">
        <span className="ed-label">Finds inside</span>
        {(c.finds ?? []).map((id, i) => (
          <div key={`${id}:${i}`} className="ed-cast-row" style={{ alignItems: 'flex-start' }}>
            <FindRow id={id} />
            <button
              type="button"
              className="ed-btn ed-btn-ghost ed-btn-sm ed-btn-icon"
              aria-label={`Remove ${FIND_CATALOG[id].label}`}
              onClick={() => edit((q) => updateChest(q, index, { finds: c.finds!.filter((_, j) => j !== i) }))}
            >
              <EdIcon name="close" size={11} />
            </button>
          </div>
        ))}
        {!c.finds?.length && (
          <CheckField label="Always holds a find" checked={Boolean(c.bounty)} onChange={(on) => edit((q) => updateChest(q, index, { bounty: on || undefined }))} />
        )}
        <div className="ed-hint">
          {c.finds?.length
            ? 'Always these, and nothing is drawn.'
            : c.bounty
              ? 'One is drawn anew each game, for the quest’s depth.'
              : c.relic || q.tutorial
                ? 'Nothing is drawn here (a relic chest, or the tutorial).'
                : 'May hold one, drawn anew each game: more often the richer the kind of chest.'}
        </div>
        <button type="button" className="ed-btn ed-btn-sm" aria-expanded={picking} onClick={() => setPicking((v) => !v)}>
          <EdIcon name="plus" size={11} /> Choose a find
        </button>
        {picking && (
          <FindPicker
            onPick={(id) => {
              edit((q) => updateChest(q, index, { finds: [...(c.finds ?? []), id] }));
              setPicking(false);
            }}
          />
        )}
      </div>
      <div className="ed-field">
        <span className="ed-label">Valuables</span>
        <div className="ed-chip-grid">
          {VALUABLES.map((v) => {
            const has = (c.valuables ?? []).includes(v);
            return (
              <button
                key={v}
                type="button"
                className={`ed-chip ${has ? 'is-on' : ''}`}
                onClick={() => {
                  const list = c.valuables ?? [];
                  const next: ValuableId[] = has ? list.filter((x) => x !== v) : [...list, v];
                  edit((q) => updateChest(q, index, { valuables: next }));
                }}
              >
                <img src={`/items/${v}.webp`} alt="" width={16} height={16} style={{ borderRadius: 2 }} />
                <span className="ed-ellipsis">{goodsLabel({ valuable: v })}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div>
        <div className="ed-section-label">Consumables (use +/− for multiples)</div>
        <ItemCounter items={c.items ?? []} onChange={(next) => edit((q) => updateChest(q, index, { items: next }))} />
      </div>
    </div>
  );
}
