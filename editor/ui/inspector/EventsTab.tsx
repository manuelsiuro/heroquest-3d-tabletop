// The Events tab: triggers and side quests.

import { SIDEQUEST_KINDS, type QuestDef, type SidequestKind, type TriggerDef, type TriggerWhen } from '../../../src/engine/types';
import { MONSTER_CATALOG, SIDEQUEST_LABELS } from '../../core/catalog';
import { addSidequest, addTrigger, moveTriggerSpawn, removeTrigger, removeTriggerSpawn, updateTrigger, updateTriggerSpawn } from '../../core/ops';
import { EdIcon } from '../icons';
import { SidequestCard } from './SidequestCard';
import { MonsterSelect } from '../Pickers';
import { CheckField, CoordRow, type EditQuest, type InspectorTools, NumberField, OptionalNumberField, TextField } from './fields';

interface TriggerProps {
  q: QuestDef;
  tr: TriggerDef;
  /** Its place in the quest's list. */
  ti: number;
  edit: EditQuest;
  tools: InspectorTools;
}

function SpawnEditor({ q, tr, ti, si, edit, tools }: TriggerProps & { si: number }) {
  const sp = tr.spawn[si];
  const { label, stats } = MONSTER_CATALOG[sp.type];
  return (
    <details className="ed-spawn">
      <summary>
        <span className="ed-ellipsis">{label} ({sp.x},{sp.y})</span>
        <button type="button" className="ed-btn ed-btn-ghost ed-btn-sm" aria-label={`Remove spawn ${si + 1}`} onClick={() => edit((q) => removeTriggerSpawn(q, ti, si))}>
          <EdIcon name="close" size={11} />
        </button>
      </summary>
      <MonsterSelect label={`Kind of spawn ${si + 1}`} value={sp.type} onChange={(type) => edit((q) => updateTriggerSpawn(q, ti, si, { type }))} />
      <CoordRow q={q} x={sp.x} y={sp.y} onMove={(x, y) => edit((q) => moveTriggerSpawn(q, ti, si, x, y))} />
      <div className="ed-field-row">
        <OptionalNumberField label={`Body (${stats.body})`} min={1} placeholder="def" value={sp.body} onChange={(body) => edit((q) => updateTriggerSpawn(q, ti, si, { body }), `trig:${ti}:${si}:body`)} />
        <OptionalNumberField label={`Atk (${stats.atk})`} min={0} placeholder="def" value={sp.atk} onChange={(atk) => edit((q) => updateTriggerSpawn(q, ti, si, { atk }), `trig:${ti}:${si}:atk`)} />
      </div>
      <button type="button" className="ed-btn ed-btn-sm" onClick={() => tools.onPickTile((x, y) => edit((q) => moveTriggerSpawn(q, ti, si, x, y)))}>
        Move: pick a tile on the map
      </button>
    </details>
  );
}

/** What a trigger waits for, as it is when its kind is chosen. */
const FIRST_WHEN: Record<TriggerWhen['kind'], TriggerWhen> = {
  round: { kind: 'round', n: 4 },
  sealed: { kind: 'sealed', count: 1 },
  every: { kind: 'every', n: 3, from: 4 },
};

function TriggerEditor({ q, tr, ti, edit, tools }: TriggerProps) {
  const { when, flood } = tr;
  const update = (patch: Partial<TriggerDef>, key?: string) => edit((q) => updateTrigger(q, ti, patch), key && `trig:${ti}:${key}`);
  return (
    <div style={{ padding: 8, borderRadius: 6, background: '#12100e', border: '1px solid var(--ed-line)', display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <input className="ed-input ed-mono" aria-label={`Trigger ${ti + 1} ID`} value={tr.id} onChange={(e) => update({ id: e.target.value }, 'id')} />
        <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" aria-label={`Delete trigger ${tr.id}`} onClick={() => edit((q) => removeTrigger(q, ti))}>
          <EdIcon name="trash" size={12} />
        </button>
      </div>
      <div className="ed-field-row">
        <select
          className="ed-select"
          aria-label={`Trigger ${tr.id} condition`}
          value={when.kind}
          onChange={(e) => update({ when: FIRST_WHEN[e.target.value as TriggerWhen['kind']] })}
        >
          <option value="round">At round</option>
          <option value="sealed">Altars sealed</option>
          <option value="every">Every N rounds</option>
        </select>
        {when.kind === 'round' && (
          <NumberField bare label="Trigger round" min={2} value={when.n} onChange={(n) => update({ when: { kind: 'round', n } }, 'n')} />
        )}
        {when.kind === 'sealed' && (
          <NumberField bare label="Sealed altars count" min={1} value={when.count} onChange={(n) => update({ when: { kind: 'sealed', count: n } }, 'cnt')} />
        )}
        {when.kind === 'every' && (
          <NumberField bare label="Repeat interval rounds" min={1} value={when.n} onChange={(n) => update({ when: { ...when, n } }, 'ev')} />
        )}
      </div>
      {when.kind === 'every' && (
        <NumberField label="Start from round (≥ 2)" min={2} value={when.from ?? when.n} onChange={(n) => update({ when: { ...when, from: n } }, 'from')} />
      )}
      <TextField label="Message Key" value={tr.message} placeholder="msg.wave1" options={[`msg.${q.id}.${tr.id}`, ...new Set((q.triggers ?? []).flatMap((t) => t.message ?? []))]} onChange={(text) => update({ message: text || undefined }, 'msg')} />
      <CheckField label="Rising water flood" checked={Boolean(flood)} onChange={(on) => update({ flood: on ? { spread: 4, chill: 1 } : undefined })} />
      {flood && (
        <div className="ed-field-row">
          <NumberField label="Spread" min={1} value={flood.spread} onChange={(n) => update({ flood: { ...flood, spread: n } }, 'spread')} />
          <NumberField label="Chill Dmg" min={0} value={flood.chill ?? 0} onChange={(n) => update({ flood: { ...flood, chill: n } }, 'chill')} />
        </div>
      )}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
          <span className="ed-label">Spawns ({tr.spawn.length})</span>
          <button type="button" className="ed-btn ed-btn-sm" onClick={() => tools.onPickTriggerSpawn(tr.id)}>
            + Pick on Map
          </button>
        </div>
        {tr.spawn.map((_, si) => <SpawnEditor key={si} q={q} tr={tr} ti={ti} si={si} edit={edit} tools={tools} />)}
      </div>
    </div>
  );
}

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
          // By place, so that writing another id never takes the focus away
          <TriggerEditor key={ti} q={q} tr={tr} ti={ti} edit={edit} tools={tools} />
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
              const kind = e.target.value as SidequestKind | '';
              if (kind) edit((q) => addSidequest(q, kind).quest);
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
