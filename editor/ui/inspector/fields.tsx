// What the Inspector's cards share: how they change the quest, and their small form controls.

import { useId, useState, type ReactNode } from 'react';
import { KEY_COLORS, type ConsumableId, type KeyColor, type QuestDef } from '../../../src/engine/types';
import { CONSUMABLE_IDS, consumableLabel, KEY_CATALOG } from '../../core/catalog';
import { mapSize } from '../../core/grid';
import type { Selection } from '../../core/types';
import { EdIcon } from '../icons';

/** Changes the quest as it is now (a card may be a moment behind). Edits with the same key make one undo step. */
export type EditQuest = (change: (q: QuestDef) => QuestDef, coalesceKey?: string) => void;

/** What a card may ask of the workspace around it. */
export interface InspectorTools {
  onSelect(sel: Selection): void;
  onDuplicate(): void;
  onDelete(): void;
  onShowEvents(): void;
  onFocusTile(x: number, y: number): void;
  onPickTriggerSpawn(triggerId: string): void;
  onPickDoor(onPicked: (doorId: string) => void): void;
  onPickTile(onPicked: (x: number, y: number) => void): void;
}

/** What a card about one object gets: the quest and the object's place in its list. */
export interface CardProps {
  q: QuestDef;
  index: number;
  edit: EditQuest;
  tools: InspectorTools;
}

export function ObjectHead({ title, onDuplicate, onDelete, children }: { title: string; onDuplicate?(): void; onDelete(): void; children?: ReactNode }) {
  return (
    <div className="ed-card-head">
      <span className="ed-card-title">{title}</span>
      <div style={{ display: 'flex', gap: 4 }}>
        {onDuplicate && (
          <button type="button" className="ed-btn ed-btn-sm" title="Duplicate (Cmd/Ctrl+D)" aria-label="Duplicate" onClick={onDuplicate}>
            <EdIcon name="copy" size={12} />
          </button>
        )}
        {children}
        <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" onClick={onDelete}>
          <EdIcon name="trash" size={12} /> Delete
        </button>
      </div>
    </div>
  );
}

const NUMBER_MAX = 1e6;

interface NumberProps {
  label: string;
  /** Without a label of its own on screen: read out only. */
  bare?: boolean;
  min: number;
  max?: number;
  step?: number;
}

/**
 * What is typed stays in the field until it is a number in range ("1" on the way to "12"); on leaving
 * the field a number out of range is brought into it, and an empty field shows its value again.
 */
export function OptionalNumberField(p: NumberProps & { value: number | undefined; placeholder?: string; onChange(n: number | undefined): void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const max = p.max ?? NUMBER_MAX;
  const inRange = (text: string) => text !== '' && Number.isInteger(Number(text)) && Number(text) >= p.min && Number(text) <= max;
  const input = (
    <input
      className="ed-input ed-mono"
      type="number"
      aria-label={p.bare ? p.label : undefined}
      min={p.min}
      max={max}
      step={p.step}
      value={draft ?? p.value ?? ''}
      placeholder={p.placeholder}
      onChange={(e) => {
        const text = e.target.value;
        setDraft(text);
        if (text === '') p.onChange(undefined);
        else if (inRange(text)) p.onChange(Number(text));
      }}
      onBlur={() => {
        if (draft && !inRange(draft)) p.onChange(Math.max(p.min, Math.min(max, Math.round(Number(draft)))));
        setDraft(null);
      }}
    />
  );
  if (p.bare) return input;
  return (
    <label className="ed-field">
      <span className="ed-label">{p.label}</span>
      {input}
    </label>
  );
}

/** A number that must be there: an emptied field changes nothing. */
export const NumberField = ({ onChange, ...p }: NumberProps & { value: number; onChange(n: number): void }) => <OptionalNumberField {...p} onChange={(n) => n !== undefined && onChange(n)} />;

export function CoordRow({ q, x, y, onMove }: { q: QuestDef; x: number; y: number; onMove(x: number, y: number): void }) {
  const { w, h } = mapSize(q);
  return (
    <div className="ed-field-row">
      <NumberField label="X" min={0} max={Math.max(0, w - 1)} value={x} onChange={(n) => onMove(n, y)} />
      <NumberField label="Y" min={0} max={Math.max(0, h - 1)} value={y} onChange={(n) => onMove(x, n)} />
    </div>
  );
}

interface OptionalSelectProps<T extends string> {
  label: string;
  value: T | undefined;
  /** What the choice of nothing is called. */
  none: string;
  /** Values, with their names. */
  options: ReadonlyArray<readonly [T, string]>;
  onChange(value: T | undefined): void;
}

/** One of a list, or nothing. */
export function OptionalSelectField<T extends string>({ label, value, none, options, onChange }: OptionalSelectProps<T>) {
  return (
    <label className="ed-field">
      <span className="ed-label">{label}</span>
      <select className="ed-select" value={value ?? ''} onChange={(e) => onChange((e.target.value || undefined) as T | undefined)}>
        <option value="">{none}</option>
        {options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
  );
}

export function SelectField<T extends string>({ label, value, disabled, options, onChange }: { label: string; value: T; disabled?: boolean; options: ReadonlyArray<readonly [T, string]>; onChange(value: T): void }) {
  return (
    <label className="ed-field">
      <span className="ed-label">{label}</span>
      <select className="ed-select" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as T)}>
        {options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
  );
}

export const KeySelect = (p: Omit<OptionalSelectProps<KeyColor>, 'options'>) => <OptionalSelectField {...p} options={KEY_COLORS.map((k) => [k, KEY_CATALOG[k].label])} />;

/** The modelled look of a door, a trap or a piece of furniture; nothing where there is none to choose. */
export const LookSelect = ({ looks, value, onChange }: { looks: ReadonlyArray<readonly [string, string]>; value: string | undefined; onChange(look: string | undefined): void }) =>
  looks.length > 0 && <OptionalSelectField label="Look" none="Plain" value={value || undefined} options={looks} onChange={onChange} />;

/** A door of the quest by its id. */
export const DoorSelect = ({ doors, ...p }: Omit<OptionalSelectProps<string>, 'options'> & { doors: QuestDef['doors'] }) => (
  <OptionalSelectField {...p} options={doors.map((d, i) => [`d${i + 1}`, `d${i + 1} · (${d.x},${d.y} ${d.d})${d.portcullis ? ' [portcullis]' : d.rune ? ' [rune]' : ''}`])} />
);

export function ItemCounter({ items, onChange }: { items: ConsumableId[]; onChange(next: ConsumableId[]): void }) {
  return (
    <div className="ed-chip-grid">
      {CONSUMABLE_IDS.map((id) => {
        const cnt = items.filter((i) => i === id).length;
        return (
          <div key={id} className={`ed-chip ${cnt > 0 ? 'is-on' : ''}`} style={{ justifyContent: 'space-between', padding: '2px 0.3125rem', gap: 4 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 4, minWidth: 0, overflow: 'hidden' }}>
              <img src={`/items/${id}.webp`} alt="" width={14} height={14} style={{ borderRadius: 2, flexShrink: 0 }} />
              <span className="ed-ellipsis" style={{ fontSize: '0.65625rem' }}>{consumableLabel(id)}</span>
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 2, flexShrink: 0 }}>
              {cnt > 0 && (
                <>
                  <button
                    type="button"
                    className="ed-btn ed-btn-ghost ed-btn-sm ed-count"
                    aria-label={`Remove one ${consumableLabel(id)}`}
                    onClick={() => onChange(items.filter((_, i) => i !== items.lastIndexOf(id)))}
                  >
                    −
                  </button>
                  <b className="ed-mono" style={{ fontSize: '0.625rem', minWidth: '0.625rem', textAlign: 'center' }}>{cnt}</b>
                </>
              )}
              <button type="button" className="ed-btn ed-btn-ghost ed-btn-sm ed-count" aria-label={`Add one ${consumableLabel(id)}`} onClick={() => onChange([...items, id])}>
                +
              </button>
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function CheckField({ label, title, checked, disabled, onChange }: { label: string; title?: string; checked: boolean; disabled?: boolean; onChange(on: boolean): void }) {
  return (
    <label className="ed-check" title={title}>
      <span>{label}</span>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

/** One line of text; `options` are offered while typing. */
export function TextField({ label, value, placeholder, options, onChange }: { label: string; value: string | undefined; placeholder?: string; options?: string[]; onChange(text: string): void }) {
  const listId = useId();
  return (
    <label className="ed-field">
      <span className="ed-label">{label}</span>
      <input className="ed-input ed-mono" value={value ?? ''} placeholder={placeholder} list={options && listId} onChange={(e) => onChange(e.target.value)} />
      {options && <datalist id={listId}>{options.map((o) => <option key={o} value={o} />)}</datalist>}
    </label>
  );
}

/** A name that takes effect when the field is left: other things go by it, and half a name must not be one. */
export function NameField({ label, value, error, onRename }: { label: string; value: string; error(name: string): string | null; onRename(name: string): void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const bad = draft !== null && draft !== value ? error(draft.trim()) : null;
  const commit = () => {
    if (draft !== null && !bad && draft.trim() !== value) onRename(draft.trim());
    setDraft(null);
  };
  return (
    <label className="ed-field" style={{ flex: 1, minWidth: 0 }}>
      <span className="ed-label">{label}</span>
      <input
        className="ed-input ed-mono"
        value={draft ?? value}
        aria-invalid={bad !== null}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
          if (e.key === 'Escape' && draft !== null) {
            e.stopPropagation();
            setDraft(null);
          }
        }}
      />
      {bad && <span className="ed-hint" style={{ color: 'var(--ed-fail)' }}>{bad}</span>}
    </label>
  );
}
