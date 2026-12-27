// Facts: what the scenario remembers. Chosen among those it knows of, or named anew.

import { useId, useState } from 'react';
import type { Condition } from '../../../src/content/world/folk';
import type { FactChoice } from '../../core/conditions';
import { factName } from '../../core/facts';
import { EdIcon } from '../icons';

/** Facts as chips, and a field that offers the known ones while typing. */
export function FactList({ label, facts = [], known, onChange }: { label: string; facts: string[] | undefined; known: FactChoice[]; onChange(next: string[]): void }) {
  const [draft, setDraft] = useState('');
  const listId = useId();
  const add = (text: string) => {
    const fact = factName(text);
    if (fact && !facts.includes(fact)) onChange([...facts, fact]);
    setDraft('');
  };
  return (
    <div className="ed-field">
      <span className="ed-label">{label}</span>
      <div className="ed-facts">
        {facts.map((f) => {
          const from = known.find((k) => k.fact === f);
          return (
            <span key={f} className={`ed-fact ${!from || from.later ? 'is-unknown' : ''}`} title={!from ? 'Nobody gives this fact' : from.later ? `Not known yet: ${from.label}` : from.label}>
              {f}
              <button type="button" aria-label={`Remove ${f} from: ${label}`} onClick={() => onChange(facts.filter((x) => x !== f))}>
                <EdIcon name="close" size={9} />
              </button>
            </span>
          );
        })}
        <input
          className="ed-input ed-mono"
          aria-label={`${label}: add a fact`}
          placeholder="+ fact"
          list={listId}
          value={draft}
          onChange={(e) => {
            // one picked in the list is added at once; one being typed waits for Enter
            const picked = !(e.nativeEvent instanceof InputEvent) || e.nativeEvent.inputType === 'insertReplacementText';
            if (picked) add(e.target.value);
            else setDraft(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && draft) {
              e.stopPropagation();
              setDraft('');
            }
            if (e.key !== 'Enter' && e.key !== ',') return;
            e.preventDefault();
            add(draft);
          }}
          onBlur={() => add(draft)}
        />
        <datalist id={listId}>
          {known.filter((k) => !facts.includes(k.fact)).map((k) => <option key={k.fact} value={k.fact}>{k.label}{k.later ? ' (later)' : ''}</option>)}
        </datalist>
      </div>
    </div>
  );
}

export function ConditionFields({ when, known, onChange }: { when: Condition | undefined; known: FactChoice[]; onChange(next: Condition): void }) {
  return (
    <div className="ed-field-row">
      <FactList label="Only if" facts={when?.has} known={known} onChange={(has) => onChange({ ...when, has })} />
      <FactList label="Not if" facts={when?.not} known={known} onChange={(not) => onChange({ ...when, not })} />
    </div>
  );
}

/** A condition in a few words. */
export const conditionText = (when: Condition | undefined): string => [...(when?.has ?? []), ...(when?.not ?? []).map((f) => `not ${f}`)].join(', ');
