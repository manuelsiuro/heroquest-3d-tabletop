// Ready talks to start one from: the templates, and what the vale's own people say.

import { useState } from 'react';
import { FOLK_IDS, type FolkId } from '../../../src/content/world/folk';
import type { ScenarioChapter } from '../../../src/scenario/pack';
import { gameText } from '../../core/gameText';
import { nodesOf, valeDraft, withoutUnmet, type TalkDraft } from '../../core/talks';
import { TALK_TEMPLATES } from '../../core/talkTemplates';
import { CheckField } from '../inspector/fields';

export function StartFrom({ chapter, folk, known, onStart }: { chapter: ScenarioChapter; folk: FolkId; known: string[]; onStart(draft: TalkDraft, mode: 'replace' | 'add'): void }) {
  const [source, setSource] = useState<FolkId>(folk);
  const [trim, setTrim] = useState(true);
  const written = nodesOf(chapter, folk).length > 0;
  const buttons = (make: () => TalkDraft, what: string) => (
    <div style={{ display: 'flex', gap: 4, flex: 'none' }}>
      {written && <button type="button" className="ed-btn ed-btn-sm" aria-label={`Add: ${what}`} onClick={() => onStart(make(), 'add')}>Add</button>}
      <button type="button" className="ed-btn ed-btn-sm" aria-label={`${written ? 'Replace the talk with' : 'Use'}: ${what}`} onClick={() => onStart(make(), 'replace')}>{written ? 'Replace' : 'Use'}</button>
    </div>
  );
  return (
    <div className="ed-card">
      <div className="ed-card-title">Start from a template</div>
      {TALK_TEMPLATES.map((x) => (
        <div key={x.id} className="ed-talk-template">
          <span>
            <b>{x.label}</b>
            <i>{x.hint}</i>
          </span>
          {buttons(() => x.make(folk), x.label)}
        </div>
      ))}
      <div className="ed-card-title">Or from the vale</div>
      <div className="ed-hint">What someone of Alderwick or Lastlight says in the game, in both languages, for you to adapt.</div>
      <div className="ed-talk-template">
        <select className="ed-select" aria-label="Whose talk" value={source} onChange={(e) => setSource(e.target.value as FolkId)}>
          {FOLK_IDS.map((f) => <option key={f} value={f}>{gameText(`folk.${f}.name`)!.en}</option>)}
        </select>
        {buttons(() => (trim ? withoutUnmet(valeDraft(source), known) : valeDraft(source)), `the talk of ${gameText(`folk.${source}.name`)!.en}`)}
      </div>
      <CheckField label="Leave out what hangs on the vale’s own story" checked={trim} onChange={setTrim} />
    </div>
  );
}
