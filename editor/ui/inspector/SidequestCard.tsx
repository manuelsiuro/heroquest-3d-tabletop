// The card for a side quest, in the Inspect tab and in the Events tab.


import { ELITE_TRAITS } from '../../../src/engine/types';
import { CAPTIVES, SIDE_RELICS } from '../../../src/content/sidequests';
import { moveSidequest, removeSidequest, updateSidequest } from '../../core/ops';
import { EdIcon } from '../icons';
import { type CardProps, CoordRow, ItemCounter, NumberField, OptionalSelectField, TextField } from './fields';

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
          <button type="button" className="ed-btn ed-btn-sm" onClick={() => tools.onPickTile((x, y) => edit((q) => moveSidequest(q, index, x, y)))}>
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
        <OptionalSelectField<string> label="Captive" none="(captive)" value={sq.captive} options={CAPTIVES.map((c) => [c, c])} onChange={(captive) => edit((q) => updateSidequest(q, index, { captive }))} />
      )}
      {sq.kind === 'relic' && (
        <OptionalSelectField<string> label="Side Relic" none="(relic)" value={sq.relic} options={SIDE_RELICS.map((r) => [r, r])} onChange={(relic) => edit((q) => updateSidequest(q, index, { relic }))} />
      )}
      {sq.kind === 'champion' && (
        <div className="ed-field-row">
          <TextField label="Target ID" options={monsterIds} value={sq.target} placeholder="target id" onChange={(text) => edit((q) => updateSidequest(q, index, { target: text || undefined }), `sq:${index}:target`)} />
          <OptionalSelectField label="Trait" none="(trait)" value={sq.trait} options={ELITE_TRAITS.map((t) => [t, t])} onChange={(trait) => edit((q) => updateSidequest(q, index, { trait }))} />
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
      <OptionalSelectField<string>
        label="Vault Door (optional)"
        none="(none)"
        value={sq.vault}
        options={q.doors.map((d, i) => [`d${i + 1}`, `d${i + 1} · (${d.x},${d.y} ${d.d})`])}
        onChange={(vault) => edit((q) => updateSidequest(q, index, { vault }))}
      />
      <div>
        <div className="ed-section-label">Bonus Items</div>
        <ItemCounter items={sq.items ?? []} onChange={(next) => edit((q) => updateSidequest(q, index, { items: next }))} />
      </div>
    </div>
  );
}
