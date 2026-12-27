// What the company must know, and must not, for something to be so: two lists of facts.

import { useId, useState } from 'react';
import type { Condition } from '../../../src/content/world/folk';
import { tidyCondition } from '../../core/places';
import { EdIcon } from '../icons';

function FactList({ label, facts, known, onChange }: { label: string; facts: string[]; known: readonly string[]; onChange(facts: string[]): void }) {
  const [draft, setDraft] = useState('');
  const listId = useId();
  const add = (fact: string) => {
    if (fact && !facts.includes(fact)) onChange([...facts, fact]);
    setDraft('');
  };
  return (
    <div className="ed-field">
      <span className="ed-label">{label}</span>
      {facts.map((fact) => (
        <div key={fact} className="ed-fact">
          <span className="ed-mono ed-ellipsis" title={fact}>{fact}</span>
          {!known.includes(fact) && <span className="ed-badge" title="No chapter before this one gives it">unknown</span>}
          <button type="button" className="ed-btn ed-btn-ghost ed-btn-sm ed-btn-icon" aria-label={`Remove ${fact}`} onClick={() => onChange(facts.filter((f) => f !== fact))}>
            <EdIcon name="close" size={11} />
          </button>
        </div>
      ))}
      <form
        className="ed-fact"
        onSubmit={(e) => {
          e.preventDefault();
          add(draft.trim());
        }}
      >
        <input className="ed-input ed-mono" aria-label={`${label}: add a fact`} placeholder="won:quest_id" value={draft} list={listId} onChange={(e) => setDraft(e.target.value)} />
        <datalist id={listId}>{known.filter((f) => !facts.includes(f)).map((f) => <option key={f} value={f} />)}</datalist>
        <button type="submit" className="ed-btn ed-btn-sm" disabled={!draft.trim()}>Add</button>
      </form>
    </div>
  );
}

/** `known`: the facts that may be given by then, offered while typing. */
export function ConditionField({ value, known, labels = ['Only if', 'Never if'], onChange }: { value: Condition | undefined; known: readonly string[]; labels?: [string, string]; onChange(when: Condition | undefined): void }) {
  return (
    <>
      <FactList label={labels[0]} facts={value?.has ?? []} known={known} onChange={(has) => onChange(tidyCondition({ ...value, has }))} />
      <FactList label={labels[1]} facts={value?.not ?? []} known={known} onChange={(not) => onChange(tidyCondition({ ...value, not }))} />
    </>
  );
}
