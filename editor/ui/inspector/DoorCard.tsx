// The Inspector's card for a door, and what opens it.

import { MONSTER_CATALOG, PIECE_CATALOG } from '../../core/catalog';
import { moveDoor, updateDoor } from '../../core/ops';
import type { DoorSide } from '../../core/types';
import { type CardProps, CheckField, CoordRow, KeySelect, ObjectHead, OptionalNumberField } from './fields';

export function DoorCard({ q, index, edit, tools }: CardProps) {
  const d = q.doors[index];
  if (!d) return null;
  const doorId = `d${index + 1}`;
  const linkedPieces = (q.pieces ?? [])
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => p.door === doorId);
  const keyHolders = d.lock
    ? [
        ...(q.keys ?? []).map((k, i) => ({ label: `Floor ${k.key} key (${k.x},${k.y})`, sel: { kind: 'key' as const, index: i }, tile: [k.x, k.y] as [number, number] })).filter((_, i) => (q.keys ?? [])[i].key === d.lock),
        ...q.chests.map((c, i) => ({ c, i })).filter(({ c }) => c.key === d.lock).map(({ c, i }) => ({ label: `Chest (${c.x},${c.y})`, sel: { kind: 'chest' as const, index: i }, tile: [c.x, c.y] as [number, number] })),
        ...q.monsters.map((m, i) => ({ m, i })).filter(({ m }) => m.key === d.lock).map(({ m, i }) => ({ label: `${MONSTER_CATALOG[m.type].label} (${m.x},${m.y})`, sel: { kind: 'monster' as const, index: i }, tile: [m.x, m.y] as [number, number] })),
      ]
    : [];
  return (
    <div className="ed-card">
      <ObjectHead title={`Door ${doorId}`} onDelete={tools.onDelete} />
      <CoordRow q={q} x={d.x} y={d.y} onMove={(x, y) => edit((q) => moveDoor(q, index, x, y, d.d))} />
      <label className="ed-field">
        <span className="ed-label">Side of the tile</span>
        <select className="ed-select" value={d.d} onChange={(e) => edit((q) => moveDoor(q, index, d.x, d.y, e.target.value as DoorSide))}>
          <option value="N">North</option>
          <option value="E">East</option>
          <option value="S">South</option>
          <option value="W">West</option>
        </select>
      </label>
      <CheckField label="Secret door" checked={Boolean(d.secret)} onChange={(on) => edit((q) => updateDoor(q, index, { secret: on || undefined }))} />
      <CheckField label="Illusory wall" checked={Boolean(d.illusory)} onChange={(on) => edit((q) => updateDoor(q, index, { illusory: on, ...(on ? { secret: true } : {}) }))} />
      <CheckField label="Portcullis (lever-driven)" checked={Boolean(d.portcullis)} onChange={(on) => edit((q) => updateDoor(q, index, { portcullis: on || undefined }))} />
      <CheckField label="Stuck (bash to open)" checked={Boolean(d.stuck)} onChange={(on) => edit((q) => updateDoor(q, index, { stuck: on || undefined }))} />
      <CheckField label="Rune-sealed (switch)" checked={Boolean(d.rune)} onChange={(on) => edit((q) => updateDoor(q, index, { rune: on || undefined }))} />
      <KeySelect label="Lock Key Color" none="unlocked" value={d.lock} onChange={(lock) => edit((q) => updateDoor(q, index, { lock }))} />
      <div className="ed-field-row">
        <OptionalNumberField label="Toughness" min={1} placeholder="default" value={d.toughness} onChange={(n) => edit((q) => updateDoor(q, index, { toughness: n }), `door:${index}:tough`)} />
        <label className="ed-field">
          <span className="ed-label">Secret Hint</span>
          <select
            className="ed-select"
            value={d.hint ?? ''}
            onChange={(e) => edit((q) => updateDoor(q, index, { hint: e.target.value ? (e.target.value as 'draught' | 'cracks') : undefined }))}
          >
            <option value="">(none)</option>
            <option value="draught">Draught</option>
            <option value="cracks">Cracks</option>
          </select>
        </label>
      </div>
      {(linkedPieces.length > 0 || keyHolders.length > 0) && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, borderTop: '1px solid var(--ed-line)', paddingTop: 6 }}>
          <span className="ed-section-label" style={{ margin: 0 }}>Unlocked By</span>
          {linkedPieces.map(({ p, i }) => (
            <button
              key={`p-${i}`}
              type="button"
              className="ed-btn ed-btn-sm"
              style={{ justifyContent: 'space-between' }}
              onClick={() => {
                tools.onSelect({ kind: 'piece', index: i });
                tools.onFocusTile(p.x, p.y);
              }}
            >
              <span>{PIECE_CATALOG[p.type].label} (s{i + 1})</span>
              <span className="ed-mono" style={{ fontSize: '0.625rem' }}>({p.x},{p.y})</span>
            </button>
          ))}
          {keyHolders.map((kh, idx) => (
            <button
              key={`k-${idx}`}
              type="button"
              className="ed-btn ed-btn-sm"
              style={{ justifyContent: 'space-between' }}
              onClick={() => {
                tools.onSelect(kh.sel);
                tools.onFocusTile(kh.tile[0], kh.tile[1]);
              }}
            >
              <span>{kh.label}</span>
              <span style={{ fontSize: '0.625rem' }}>Jump</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
