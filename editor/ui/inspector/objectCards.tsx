// The Inspector's cards for the other things on the map.

import type { ReactNode } from 'react';
import { questDepth } from '../../../src/content/depth';
import { TRADER_IDS, TRADERS } from '../../../src/content/traders';
import { KEY_COLORS, PIECE_TYPES, type QuestDef } from '../../../src/engine/types';
import { FURNITURE_CATALOG, goodsLabel, KEY_CATALOG, PIECE_CATALOG, PROP_CATALOG, TRADER_CATALOG, traderDeals, TRAP_CATALOG } from '../../core/catalog';
import { moveEntity, moveFurniture, moveKey, movePiece, moveProp, moveTrader, moveTrap, rotateFurniture, updateFurniture, updateKey, updatePiece, updateProp, updateTrader, updateTrap } from '../../core/ops';
import { ALL_FURNITURE, ALL_TRAPS } from '../../../src/scenario/pack';
import { badDecor, findLooks, furnitureLooks, lookName, PLACE_CATALOG, placeOf, rotateDecor, trapLooks, updateDecor } from '../../core/looks';
import { EdIcon } from '../icons';
import { SIDES } from '../LookPalette';
import { type CardProps, CheckField, CoordRow, DoorSelect, LookSelect, NumberField, ObjectHead, SelectField, TextField } from './fields';

export function TraderCard({ q, index, edit, tools }: CardProps) {
  const t = q.traders?.[index];
  if (!t) return null;
  return (
    <div className="ed-card">
      <ObjectHead title={TRADER_CATALOG[t.trader].label} onDuplicate={tools.onDuplicate} onDelete={tools.onDelete} />
      <CoordRow q={q} x={t.x} y={t.y} onMove={(nx, ny) => edit((q) => moveTrader(q, index, nx, ny))} />
      <SelectField label="Trader" value={t.trader} options={TRADER_IDS.map((id) => [id, TRADER_CATALOG[id].label])} onChange={(trader) => edit((q) => updateTrader(q, index, { trader }))} />
      <div className="ed-hint">{traderDeals(t.trader)}</div>
      {TRADERS[t.trader].items.length > 0 && (
        <div className="ed-hint">Always sells: {TRADERS[t.trader].items.map((item) => goodsLabel({ item })).join(', ')}.</div>
      )}
      <div className="ed-hint">
        And {TRADERS[t.trader].finds} finds drawn anew each game for the quest’s depth ({questDepth(q)}): see the Cast tab. Buys anything the heroes can sell, and pays more for what they deal in.
      </div>
    </div>
  );
}

export function FurnitureCard({ q, index, edit, tools }: CardProps) {
  const f = q.furniture[index];
  if (!f) return null;
  return (
    <div className="ed-card">
      <ObjectHead title={`${lookName(f.look) ?? FURNITURE_CATALOG[f.type].label} (f${index})`} onDuplicate={tools.onDuplicate} onDelete={tools.onDelete}>
        <button type="button" className="ed-btn ed-btn-sm" aria-label="Rotate furniture" onClick={() => edit((q) => rotateFurniture(q, index))}>
          <EdIcon name="rotate" size={12} />
        </button>
      </ObjectHead>
      <CoordRow q={q} x={f.x} y={f.y} onMove={(nx, ny) => edit((q) => moveFurniture(q, index, nx, ny))} />
      <SelectField label="Furniture Type" value={f.type} options={ALL_FURNITURE.map((id) => [id, FURNITURE_CATALOG[id].label])} onChange={(type) => edit((q) => updateFurniture(q, index, { type, look: undefined }))} />
      <LookSelect looks={furnitureLooks(f)} value={f.look} onChange={(look) => edit((q) => updateFurniture(q, index, { look }))} />
      <div className="ed-field-row-3">
        <NumberField label="W" min={1} max={6} value={f.w ?? 1} onChange={(n) => edit((q) => updateFurniture(q, index, { w: n }))} />
        <NumberField label="H" min={1} max={6} value={f.h ?? 1} onChange={(n) => edit((q) => updateFurniture(q, index, { h: n }))} />
        <label className="ed-field">
          <span className="ed-label">Back to</span>
          <select className="ed-select" value={f.rot ?? 0} onChange={(e) => edit((q) => updateFurniture(q, index, { rot: Number(e.target.value) as 0 | 1 | 2 | 3 }))}>
            {SIDES.map((side, i) => <option key={side} value={i}>{side}</option>)}
          </select>
        </label>
      </div>
    </div>
  );
}

export function DecorCard({ q, index, edit, tools }: CardProps) {
  const o = q.decor?.[index];
  if (!o) return null;
  const place = placeOf(o.look);
  return (
    <div className="ed-card">
      <ObjectHead title={lookName(o.look) ?? o.look} onDuplicate={tools.onDuplicate} onDelete={tools.onDelete}>
        <button type="button" className="ed-btn ed-btn-sm" title="Rotate (Q)" aria-label="Rotate decor" onClick={() => edit((q) => rotateDecor(q, index))}>
          <EdIcon name="rotate" size={12} />
        </button>
      </ObjectHead>
      <CoordRow q={q} x={o.x} y={o.y} onMove={(x, y) => edit((q) => moveEntity(q, { kind: 'decor', index }, x, y))} />
      <SelectField label="Piece" value={o.look} options={findLooks('', place, '').map((m) => [m.id, m.name])} onChange={(look) => edit((q) => updateDecor(q, index, { look }))} />
      <SelectField label={place === 'wall' ? 'On the wall to the' : 'Back to the'} value={SIDES[o.rot ?? 0]} options={SIDES.map((s) => [s, s])} onChange={(s) => edit((q) => updateDecor(q, index, { rot: SIDES.indexOf(s) as 0 | 1 | 2 | 3 }))} />
      {badDecor(q).includes(index) && <div className="ed-hint ed-hint-warn">It will not show here: it needs a floor under it, and a wall piece a wall without a door behind it.</div>}
      <div className="ed-hint">{PLACE_CATALOG[place].note}</div>
    </div>
  );
}

export function TrapCard({ q, index, edit, tools }: CardProps) {
  const t = q.traps[index];
  if (!t) return null;
  return (
    <div className="ed-card">
      <ObjectHead title={TRAP_CATALOG[t.type].label} onDuplicate={tools.onDuplicate} onDelete={tools.onDelete} />
      <CoordRow q={q} x={t.x} y={t.y} onMove={(nx, ny) => edit((q) => moveTrap(q, index, nx, ny))} />
      <SelectField label="Type" value={t.type} options={ALL_TRAPS.map((id) => [id, TRAP_CATALOG[id].label])} onChange={(type) => edit((q) => updateTrap(q, index, { type, look: undefined }))} />
      <LookSelect looks={trapLooks(t.type)} value={t.look} onChange={(look) => edit((q) => updateTrap(q, index, { look }))} />
    </div>
  );
}

export function PropCard({ q, index, edit, tools }: CardProps) {
  const p = q.props?.[index];
  if (!p) return null;
  return (
    <div className="ed-card">
      <ObjectHead title={PROP_CATALOG[p.type].label} onDuplicate={tools.onDuplicate} onDelete={tools.onDelete} />
      <CoordRow q={q} x={p.x} y={p.y} onMove={(nx, ny) => edit((q) => moveProp(q, index, nx, ny))} />
      <TextField label="ID" value={p.id} onChange={(text) => edit((q) => updateProp(q, index, { id: text }), `prop:${index}:id`)} />
      <SelectField label="Type" value={p.type} options={[['ward_altar', 'Ward Altar'], ['shrine', 'Shrine']]} onChange={(type) => edit((q) => updateProp(q, index, { type }))} />
    </div>
  );
}

export function PieceCard({ q, index, edit, tools }: CardProps) {
  const p = q.pieces?.[index];
  if (!p) return null;
  return (
    <div className="ed-card">
      <ObjectHead title={`${PIECE_CATALOG[p.type].label} (s${index + 1})`} onDuplicate={tools.onDuplicate} onDelete={tools.onDelete} />
      <CoordRow q={q} x={p.x} y={p.y} onMove={(nx, ny) => edit((q) => movePiece(q, index, nx, ny))} />
      {p.type !== 'bridge' && (
        <SelectField
          label="Type"
          value={p.type}
          options={PIECE_TYPES.filter((t) => t !== 'bridge').map((t) => [t, PIECE_CATALOG[t].label])}
          onChange={(type) => edit((q) => updatePiece(q, index, { type, door: undefined, hidden: undefined }))}
        />
      )}
      {(p.type === 'lever' || p.type === 'runestone' || p.type === 'sconce') && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <DoorSelect label="Linked Door" none="(none)" doors={q.doors} value={p.door} onChange={(door) => edit((q) => updatePiece(q, index, { door }))} />
          <button type="button" className="ed-btn ed-btn-sm" onClick={() => tools.onPickDoor((door) => edit((q) => updatePiece(q, index, { door })))}>
            Pick Door on Map
          </button>
        </div>
      )}
      {p.type === 'sconce' && (
        <CheckField label="Hidden switch" checked={Boolean(p.hidden)} onChange={(on) => edit((q) => updatePiece(q, index, { hidden: on || undefined }))} />
      )}
      {p.type === 'bridge' && (
        <div style={{ fontSize: '0.71875rem', color: 'var(--ed-text-2)' }}>
          Spanning {(p.tiles ?? [[p.x, p.y]]).length} tile(s): {(p.tiles ?? [[p.x, p.y]]).map(([x, y]) => `(${x},${y})`).join(', ')}
        </div>
      )}
    </div>
  );
}

export function KeyCard({ q, index, edit, tools }: CardProps) {
  const k = q.keys?.[index];
  if (!k) return null;
  return (
    <div className="ed-card">
      <ObjectHead title={KEY_CATALOG[k.key].label} onDuplicate={tools.onDuplicate} onDelete={tools.onDelete} />
      <CoordRow q={q} x={k.x} y={k.y} onMove={(nx, ny) => edit((q) => moveKey(q, index, nx, ny))} />
      <SelectField label="Key Color" value={k.key} options={KEY_COLORS.map((kc) => [kc, KEY_CATALOG[kc].label])} onChange={(key) => edit((q) => updateKey(q, index, { key }))} />
    </div>
  );
}

/** The start tiles, the exit and the companion: a place on the map, and nothing more. */
export function MarkerCard({ title, q, at, onMove, onDelete, children }: { title: string; q: QuestDef; at: readonly [number, number] | undefined; onMove(x: number, y: number): void; onDelete?(): void; children?: ReactNode }) {
  if (!at) return null;
  return (
    <div className="ed-card">
      {onDelete ? <ObjectHead title={title} onDelete={onDelete} /> : <div className="ed-card-title">{title}</div>}
      <CoordRow q={q} x={at[0]} y={at[1]} onMove={onMove} />
      {children}
    </div>
  );
}

export function TriggerCard({ q, index, tools }: Omit<CardProps, 'edit'>) {
  const tr = q.triggers?.[index];
  if (!tr) return null;
  return (
    <div className="ed-card">
      <ObjectHead title={`Trigger: ${tr.id}`} onDelete={tools.onDelete} />
      <div style={{ fontSize: '0.71875rem', color: 'var(--ed-text-2)' }}>
        {tr.spawn.length} spawn(s). Open the <b>Events</b> tab for full trigger settings.
      </div>
      <button type="button" className="ed-btn ed-btn-sm" onClick={() => tools.onShowEvents()}>
        Edit in Events Tab
      </button>
    </div>
  );
}
