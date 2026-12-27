// The Inspector's cards for the other things on the map.

import { questDepth } from '../../../src/content/depth';
import { TRADERS } from '../../../src/content/traders';
import type { KeyColor, PieceType, QuestDef, TrapType } from '../../../src/engine/types';
import { FURNITURE_CATALOG, goodsLabel, KEY_CATALOG, KEY_COLORS, PIECE_CATALOG, PIECE_TYPES, PROP_CATALOG, TRADER_CATALOG, TRADER_IDS, traderDeals, TRAP_CATALOG } from '../../core/catalog';
import { moveFurniture, moveKey, movePiece, moveProp, moveTrader, moveTrap, rotateFurniture, updateFurniture, updateKey, updatePiece, updateProp, updateTrader, updateTrap } from '../../core/ops';
import { ALL_FURNITURE, ALL_TRAPS } from '../../../src/scenario/pack';
import { EdIcon } from '../icons';
import { type CardProps, CheckField, CoordRow, NumberField, ObjectHead, TextField } from './fields';

export function TraderCard({ q, index, edit, tools }: CardProps) {
  const t = q.traders?.[index];
  if (!t) return null;
  return (
    <div className="ed-card">
      <ObjectHead title={TRADER_CATALOG[t.trader].label} onDuplicate={tools.onDuplicate} onDelete={tools.onDelete} />
      <CoordRow q={q} x={t.x} y={t.y} onMove={(nx, ny) => edit((q) => moveTrader(q, index, nx, ny))} />
      <label className="ed-field">
        <span className="ed-label">Trader</span>
        <select className="ed-select" value={t.trader} onChange={(e) => edit((q) => updateTrader(q, index, { trader: e.target.value as typeof t.trader }))}>
          {TRADER_IDS.map((id) => <option key={id} value={id}>{TRADER_CATALOG[id].label}</option>)}
        </select>
      </label>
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
      <ObjectHead title={`${FURNITURE_CATALOG[f.type].label} (f${index})`} onDuplicate={tools.onDuplicate} onDelete={tools.onDelete}>
        <button type="button" className="ed-btn ed-btn-sm" aria-label="Rotate furniture" onClick={() => edit((q) => rotateFurniture(q, index))}>
          <EdIcon name="rotate" size={12} />
        </button>
      </ObjectHead>
      <CoordRow q={q} x={f.x} y={f.y} onMove={(nx, ny) => edit((q) => moveFurniture(q, index, nx, ny))} />
      <label className="ed-field">
        <span className="ed-label">Furniture Type</span>
        <select className="ed-select" value={f.type} onChange={(e) => edit((q) => updateFurniture(q, index, { type: e.target.value as typeof ALL_FURNITURE[number] }))}>
          {ALL_FURNITURE.map((id) => <option key={id} value={id}>{FURNITURE_CATALOG[id].label}</option>)}
        </select>
      </label>
      <div className="ed-field-row-3">
        <NumberField label="W" min={1} max={6} value={f.w ?? 1} onChange={(n) => edit((q) => updateFurniture(q, index, { w: n }))} />
        <NumberField label="H" min={1} max={6} value={f.h ?? 1} onChange={(n) => edit((q) => updateFurniture(q, index, { h: n }))} />
        <label className="ed-field">
          <span className="ed-label">Rot</span>
          <select className="ed-select" value={f.rot ?? 0} onChange={(e) => edit((q) => updateFurniture(q, index, { rot: Number(e.target.value) as 0 | 1 | 2 | 3 }))}>
            <option value={0}>0°</option>
            <option value={1}>90°</option>
            <option value={2}>180°</option>
            <option value={3}>270°</option>
          </select>
        </label>
      </div>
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
      <label className="ed-field">
        <span className="ed-label">Type</span>
        <select className="ed-select" value={t.type} onChange={(e) => edit((q) => updateTrap(q, index, { type: e.target.value as TrapType }))}>
          {ALL_TRAPS.map((id) => <option key={id} value={id}>{TRAP_CATALOG[id].label}</option>)}
        </select>
      </label>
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
      <label className="ed-field">
        <span className="ed-label">Type</span>
        <select className="ed-select" value={p.type} onChange={(e) => edit((q) => updateProp(q, index, { type: e.target.value as typeof p.type }))}>
          <option value="ward_altar">Ward Altar</option>
          <option value="shrine">Shrine</option>
        </select>
      </label>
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
        <label className="ed-field">
          <span className="ed-label">Type</span>
          <select className="ed-select" value={p.type} onChange={(e) => edit((q) => updatePiece(q, index, { type: e.target.value as PieceType, door: undefined, hidden: undefined }))}>
            {PIECE_TYPES.filter((t) => t !== 'bridge').map((t) => <option key={t} value={t}>{PIECE_CATALOG[t].label}</option>)}
          </select>
        </label>
      )}
      {(p.type === 'lever' || p.type === 'runestone' || p.type === 'sconce') && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <label className="ed-field">
            <span className="ed-label">Linked Door</span>
            <select className="ed-select" value={p.door ?? ''} onChange={(e) => edit((q) => updatePiece(q, index, { door: e.target.value || undefined }))}>
              <option value="">(none)</option>
              {q.doors.map((d, i) => (
                <option key={i} value={`d${i + 1}`}>
                  d{i + 1} · ({d.x},{d.y} {d.d}){d.portcullis ? ' [portcullis]' : d.rune ? ' [rune]' : ''}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="ed-btn ed-btn-sm"
            onClick={() =>
              tools.onPickDoor((doorId) =>
                edit((q) => updatePiece(q, index, { door: doorId }))
              )
            }
          >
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
      <label className="ed-field">
        <span className="ed-label">Key Color</span>
        <select className="ed-select" value={k.key} onChange={(e) => edit((q) => updateKey(q, index, { key: e.target.value as KeyColor }))}>
          {KEY_COLORS.map((kc) => (
            <option key={kc} value={kc}>{KEY_CATALOG[kc].label}</option>
          ))}
        </select>
      </label>
    </div>
  );
}

/** The start tiles, the exit and the companion: a place on the map, and nothing more. */
export function MarkerCard({ title, q, at, onMove, onDelete }: { title: string; q: QuestDef; at: readonly [number, number] | undefined; onMove(x: number, y: number): void; onDelete?(): void }) {
  if (!at) return null;
  return (
    <div className="ed-card">
      {onDelete ? <ObjectHead title={title} onDelete={onDelete} /> : <div className="ed-card-title">{title}</div>}
      <CoordRow q={q} x={at[0]} y={at[1]} onMove={onMove} />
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
