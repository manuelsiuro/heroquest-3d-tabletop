// Ready talks to start one from: the templates, in the voice of a land, and what the lands' own people say.

import { useState } from 'react';
import type { FolkId } from '../../../src/content/world/folk';
import type { RegionId } from '../../../src/content/world/region';
import type { ScenarioChapter } from '../../../src/scenario/pack';
import { FOLK_CATALOG } from '../../core/catalog';
import { LAND_LABELS } from '../../core/lands';
import { nodesOf, ownDraft, withoutUnmet, type TalkDraft } from '../../core/talks';
import { TALK_TEMPLATES } from '../../core/talkTemplates';
import { CheckField, SelectField } from '../inspector/fields';
import { FolkOptions } from '../PlacePalettes';

export function StartFrom({ chapter, folk, known, onStart }: { chapter: ScenarioChapter; folk: FolkId; known: string[]; onStart(draft: TalkDraft, mode: 'replace' | 'add'): void }) {
  const [source, setSource] = useState<FolkId>(folk);
  const [trim, setTrim] = useState(true);
  const [voice, setVoice] = useState<RegionId>(FOLK_CATALOG[folk].land);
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
      <SelectField<RegionId> label="In the voice of" value={voice} options={(Object.keys(LAND_LABELS) as RegionId[]).map((id) => [id, LAND_LABELS[id]])} onChange={setVoice} />
      {TALK_TEMPLATES.map((x) => (
        <div key={x.id} className="ed-talk-template">
          <span>
            <b>{x.label}</b>
            <i>{x.hint}</i>
          </span>
          {buttons(() => x.make(folk, voice), x.label)}
        </div>
      ))}
      <div className="ed-card-title">Or from one of the lands</div>
      <div className="ed-hint">What one of the villagers says in the game, in both languages, for you to adapt.</div>
      <div className="ed-talk-template">
        <select className="ed-select" aria-label="Whose talk" value={source} onChange={(e) => setSource(e.target.value as FolkId)}>
          <FolkOptions />
        </select>
        {buttons(() => (trim ? withoutUnmet(ownDraft(source), known) : ownDraft(source)), `the talk of ${FOLK_CATALOG[source].label}`)}
      </div>
      <CheckField label="Leave out what hangs on their land’s own story" checked={trim} onChange={setTrim} />
    </div>
  );
}
