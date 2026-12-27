// The Events tab: triggers and side quests.

import type { QuestDef, SidequestKind, TriggerWhen } from '../../../src/engine/types';
import { MONSTER_CATALOG, SIDEQUEST_KINDS, SIDEQUEST_LABELS } from '../../core/catalog';
import { addSidequest, addTrigger, moveTriggerSpawn, removeTrigger, removeTriggerSpawn, updateTrigger, updateTriggerSpawn } from '../../core/ops';
import { EdIcon } from '../icons';
import { SidequestCard } from './SidequestCard';
import { MonsterSelect } from '../Pickers';
import { CheckField, CoordRow, type EditQuest, type InspectorTools, NumberField, OptionalNumberField, TextField } from './fields';

export function EventsTab({ q, edit, tools }: { q: QuestDef; edit: EditQuest; tools: InspectorTools }) {
  return (
    <>
      <div className="ed-card">
        <div className="ed-card-head">
          <span className="ed-card-title">Triggers ({q.triggers?.length ?? 0})</span>
          <button type="button" className="ed-btn ed-btn-sm" onClick={() => edit((q) => addTrigger(q).quest)}>
            <EdIcon name="plus" size={12} /> Add
          </button>
        </div>
        {(q.triggers ?? []).map((tr, ti) => (
          // Stable key={ti} so editing tr.id never remounts the input or drops focus
          <div key={ti} style={{ padding: 8, borderRadius: 6, background: '#12100e', border: '1px solid var(--ed-line)', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input className="ed-input ed-mono" aria-label={`Trigger ${ti + 1} ID`} value={tr.id} onChange={(e) => edit((q) => updateTrigger(q, ti, { id: e.target.value }), `trig:${ti}:id`)} />
              <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" aria-label={`Delete trigger ${tr.id}`} onClick={() => edit((q) => removeTrigger(q, ti))}>
                <EdIcon name="trash" size={12} />
              </button>
            </div>
            <div className="ed-field-row">
              <select
                className="ed-select"
                aria-label={`Trigger ${tr.id} condition`}
                value={tr.when.kind}
                onChange={(e) => {
                  const k = e.target.value as 'round' | 'sealed' | 'every';
                  const when = k === 'round' ? { kind: 'round' as const, n: 4 } : k === 'sealed' ? { kind: 'sealed' as const, count: 1 } : { kind: 'every' as const, n: 3, from: 4 };
                  edit((q) => updateTrigger(q, ti, { when }));
                }}
              >
                <option value="round">At round</option>
                <option value="sealed">Altars sealed</option>
                <option value="every">Every N rounds</option>
              </select>
              {tr.when.kind === 'round' && (
                <NumberField bare label="Trigger round" min={2} value={tr.when.n} onChange={(n) => edit((q) => updateTrigger(q, ti, { when: { kind: 'round', n } }), `trig:${ti}:n`)} />
              )}
              {tr.when.kind === 'sealed' && (
                <NumberField bare label="Sealed altars count" min={1} value={tr.when.count} onChange={(n) => edit((q) => updateTrigger(q, ti, { when: { kind: 'sealed', count: n } }), `trig:${ti}:cnt`)} />
              )}
              {tr.when.kind === 'every' && (
                <NumberField bare label="Repeat interval rounds" min={1} value={tr.when.n} onChange={(n) => edit((q) => updateTrigger(q, ti, { when: { ...tr.when, kind: 'every', n } }), `trig:${ti}:ev`)} />
              )}
            </div>
            {tr.when.kind === 'every' && (
              <NumberField label="Start from round (≥ 2)" min={2} value={tr.when.from ?? tr.when.n} onChange={(n) => edit((q) => updateTrigger(q, ti, { when: { ...tr.when, kind: 'every', from: n } as TriggerWhen }), `trig:${ti}:from`)} />
            )}
            <TextField label="Message Key" value={tr.message} placeholder="msg.wave1" options={[`msg.${q.id}.${tr.id}`, ...new Set((q.triggers ?? []).flatMap((t) => t.message ?? []))]} onChange={(text) => edit((q) => updateTrigger(q, ti, { message: text || undefined }), `trig:${ti}:msg`)} />
            <CheckField label="Rising water flood" checked={Boolean(tr.flood)} onChange={(on) => edit((q) => updateTrigger(q, ti, { flood: on ? { spread: 4, chill: 1 } : undefined }))} />
            {tr.flood && (
              <div className="ed-field-row">
                <NumberField label="Spread" min={1} value={tr.flood.spread} onChange={(n) => edit((q) => updateTrigger(q, ti, { flood: { ...tr.flood!, spread: n } }), `trig:${ti}:spread`)} />
                <NumberField label="Chill Dmg" min={0} value={tr.flood.chill ?? 0} onChange={(n) => edit((q) => updateTrigger(q, ti, { flood: { ...tr.flood!, chill: n } }), `trig:${ti}:chill`)} />
              </div>
            )}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                <span className="ed-label">Spawns ({tr.spawn.length})</span>
                <button type="button" className="ed-btn ed-btn-sm" onClick={() => tools.onPickTriggerSpawn(tr.id)}>
                  + Pick on Map
                </button>
              </div>
              {tr.spawn.map((sp, si) => (
                <details key={si} className="ed-spawn">
                  <summary>
                    <span className="ed-ellipsis">{MONSTER_CATALOG[sp.type].label} ({sp.x},{sp.y})</span>
                    <button type="button" className="ed-btn ed-btn-ghost ed-btn-sm" aria-label={`Remove spawn ${si + 1}`} onClick={() => edit((q) => removeTriggerSpawn(q, ti, si))}>
                      <EdIcon name="close" size={11} />
                    </button>
                  </summary>
                  <MonsterSelect label={`Kind of spawn ${si + 1}`} value={sp.type} onChange={(type) => edit((q) => updateTriggerSpawn(q, ti, si, { type }))} />
                  <CoordRow q={q} x={sp.x} y={sp.y} onMove={(x, y) => edit((q) => moveTriggerSpawn(q, ti, si, x, y))} />
                  <div className="ed-field-row">
                    <OptionalNumberField label={`Body (${MONSTER_CATALOG[sp.type].stats.body})`} min={1} placeholder="def" value={sp.body} onChange={(body) => edit((q) => updateTriggerSpawn(q, ti, si, { body }), `trig:${ti}:${si}:body`)} />
                    <OptionalNumberField label={`Atk (${MONSTER_CATALOG[sp.type].stats.atk})`} min={0} placeholder="def" value={sp.atk} onChange={(atk) => edit((q) => updateTriggerSpawn(q, ti, si, { atk }), `trig:${ti}:${si}:atk`)} />
                  </div>
                  <button type="button" className="ed-btn ed-btn-sm" onClick={() => tools.onPickTile((x, y) => edit((q) => moveTriggerSpawn(q, ti, si, x, y)))}>
                    Move: pick a tile on the map
                  </button>
                </details>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="ed-card">
        <div className="ed-card-head">
          <span className="ed-card-title">Side Quests ({q.sidequests?.length ?? 0})</span>
          <select
            className="ed-select"
            aria-label="Add side quest"
            style={{ width: '7.5rem', minHeight: '1.5rem', fontSize: '0.6875rem' }}
            value=""
            onChange={(e) => {
              if (!e.target.value) return;
              edit((q) => addSidequest(q, e.target.value as SidequestKind).quest);
            }}
          >
            <option value="">+ Add…</option>
            {SIDEQUEST_KINDS.map((k) => <option key={k} value={k}>{SIDEQUEST_LABELS[k]}</option>)}
          </select>
        </div>
        {(q.sidequests ?? []).map((_, index) => <SidequestCard key={index} q={q} index={index} edit={edit} tools={tools} />)}
      </div>
    </>
  );
}
