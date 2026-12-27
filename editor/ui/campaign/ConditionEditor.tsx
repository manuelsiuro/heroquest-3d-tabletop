// When a chapter is played: the facts its company must know, and those it must not.

import { useState } from 'react';
import type { Condition } from '../../../src/content/world/folk';
import { factLabel, knownFacts, type ConditionCheck } from '../../core/conditions';
import type { ScenarioPack } from '../../core/types';
import { EdIcon } from '../icons';

const SIDES = [
  ['has', 'Played if'],
  ['not', 'and not if'],
] as const;

export function ConditionEditor({ pack, chapter, check, onChange }: { pack: ScenarioPack; chapter: number; check: ConditionCheck; onChange(when: Condition): void }) {
  const when = pack.chapters[chapter].when ?? {};
  const facts = knownFacts(pack);
  const [own, setOwn] = useState('');
  const add = (side: 'has' | 'not', fact: string) => fact && !when[side]?.includes(fact) && onChange({ ...when, [side]: [...(when[side] ?? []), fact] });
  // those already known when its turn comes, first
  const before = facts.filter((f) => f.from.some((i) => i < chapter));
  const after = facts.filter((f) => !before.includes(f));
  return (
    <div className="ed-condition">
      {SIDES.map(([side, label]) => (
        <div key={side} className="ed-condition-side">
          <span className="ed-label">{label}</span>
          {when[side]?.map((f) => (
            <span key={f} className={`ed-badge ${side === 'has' ? 'ed-badge-ok' : 'ed-badge-fail'}`}>
              {factLabel(pack, f)}
              <button type="button" aria-label={`Remove ${factLabel(pack, f)}`} onClick={() => onChange({ ...when, [side]: when[side]!.filter((x) => x !== f) })}>
                <EdIcon name="close" size={10} />
              </button>
            </span>
          ))}
          <select className="ed-select" aria-label={`${label}: add a fact`} value="" onChange={(e) => add(side, e.target.value)}>
            <option value="">Add a fact…</option>
            <optgroup label="Known by then">
              {before.map((f) => (
                <option key={f.fact} value={f.fact}>{factLabel(pack, f.fact)}</option>
              ))}
            </optgroup>
            <optgroup label="Not known yet">
              {after.map((f) => (
                <option key={f.fact} value={f.fact}>{factLabel(pack, f.fact)}</option>
              ))}
            </optgroup>
          </select>
        </div>
      ))}
      <form
        className="ed-condition-side"
        onSubmit={(e) => {
          e.preventDefault();
          add('has', own.trim());
          setOwn('');
        }}
      >
        <input className="ed-input ed-mono" aria-label="A fact written by hand" placeholder="A fact not written yet, e.g. oath:kept" value={own} onChange={(e) => setOwn(e.target.value)} />
        <button type="submit" className="ed-btn ed-btn-sm" disabled={!own.trim()}>Add</button>
      </form>
      {check.problems.map((p) => (
        <p key={p.message} className={`ed-note is-${p.severity}`}>
          <EdIcon name={p.severity === 'error' ? 'error' : 'warn'} size={12} /> {p.message}
        </p>
      ))}
    </div>
  );
}
