// The card for a side quest, in the Inspect tab and in the Events tab.

import type { EliteTrait } from '../../../src/engine/types';
import { CAPTIVES, ELITE_TRAITS, SIDE_RELICS } from '../../core/catalog';
import { moveSidequest, removeSidequest, updateSidequest } from '../../core/ops';
import { EdIcon } from '../icons';
import { type CardProps, CoordRow, ItemCounter, NumberField, TextField } from './fields';

export function SidequestCard({ q, index, edit, tools }: CardProps) {
  const sq = q.sidequests?.[index];
  if (!sq) return null;
  const braziers = q.furniture
    .map((f, idx) => ({ f, idx }))
    .filter(({ f }) => f.type === 'brazier');
  const monsterIds = q.monsters.map((m) => m.id).filter((id): id is string => Boolean(id));
  return (
    <div className="ed-card" style={{ padding: 8, background: '#12100e', gap: 5 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
        <span className="ed-badge ed-badge-info">{sq.id} · {sq.kind}</span>
        <div style={{ display: 'flex', gap: 4 }}>
                    <button
            type="button"
            className="ed-btn ed-btn-sm"
            onClick={() =>
              tools.onPickTile((nx, ny) => edit((q) => moveSidequest(q, index, nx, ny)))
            }
          >
            Pick Tile
          </button>
          <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" aria-label={`Delete sidequest ${sq.id}`} onClick={() => edit((q) => removeSidequest(q, index))}>
            <EdIcon name="trash" size={12} />
          </button>
        </div>
      </div>
      <NumberField label="Gold" min={0} value={sq.gold} onChange={(n) => edit((q) => updateSidequest(q, index, { gold: n }), `sq:${index}:gold`)} />
      <CoordRow q={q} x={sq.x} y={sq.y} onMove={(x, y) => edit((q) => moveSidequest(q, index, x, y))} />
      {sq.kind === 'rescue' && (
        <label className="ed-field">
          <span className="ed-label">Captive</span>
          <select className="ed-select" value={sq.captive ?? ''} onChange={(e) => edit((q) => updateSidequest(q, index, { captive: e.target.value || undefined }))}>
            <option value="">(captive)</option>
            {CAPTIVES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
      )}
      {sq.kind === 'relic' && (
        <label className="ed-field">
          <span className="ed-label">Side Relic</span>
          <select className="ed-select" value={sq.relic ?? ''} onChange={(e) => edit((q) => updateSidequest(q, index, { relic: e.target.value || undefined }))}>
            <option value="">(relic)</option>
            {SIDE_RELICS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </label>
      )}
      {sq.kind === 'champion' && (
        <div className="ed-field-row">
          <TextField label="Target ID" options={monsterIds} value={sq.target} placeholder="target id" onChange={(text) => edit((q) => updateSidequest(q, index, { target: text || undefined }), `sq:${index}:target`)} />
          <label className="ed-field">
            <span className="ed-label">Trait</span>
            <select className="ed-select" value={sq.trait ?? ''} onChange={(e) => edit((q) => updateSidequest(q, index, { trait: e.target.value ? (e.target.value as EliteTrait) : undefined }))}>
              <option value="">(trait)</option>
              {ELITE_TRAITS.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
        </div>
      )}
      {sq.kind === 'braziers' && (
        <div>
          <div className="ed-section-label">Braziers to Kindle</div>
          {braziers.length === 0 ? (
            <div style={{ fontSize: '0.6875rem', color: 'var(--ed-warn)' }}>Place brazier furniture on the map first.</div>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {braziers.map(({ f, idx }) => {
                const ref = `f${idx}`;
                const on = (sq.braziers ?? []).includes(ref);
                return (
                  <button
                    key={ref}
                    type="button"
                    className={`ed-chip ${on ? 'is-on' : ''}`}
                    onClick={() => {
                      const list = sq.braziers ?? [];
                      const next = on ? list.filter((b) => b !== ref) : [...list, ref];
                      edit((q) => updateSidequest(q, index, { braziers: next }));
                    }}
                  >
                    {ref} ({f.x},{f.y})
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
      <label className="ed-field">
        <span className="ed-label">Vault Door (optional)</span>
        <select className="ed-select" value={sq.vault ?? ''} onChange={(e) => edit((q) => updateSidequest(q, index, { vault: e.target.value || undefined }))}>
          <option value="">(none)</option>
          {q.doors.map((d, i) => (
            <option key={i} value={`d${i + 1}`}>d{i + 1} · ({d.x},{d.y} {d.d})</option>
          ))}
        </select>
      </label>
      <div>
        <div className="ed-section-label">Bonus Items</div>
        <ItemCounter items={sq.items ?? []} onChange={(next) => edit((q) => updateSidequest(q, index, { items: next }))} />
      </div>
    </div>
  );
}
