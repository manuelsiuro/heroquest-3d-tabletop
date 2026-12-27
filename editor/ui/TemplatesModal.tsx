// Something to begin a chapter from: a blank map, a place in the open air, a floor of the Deep Vaults, a quest of the game.

import { useState } from 'react';
import { DELVE_SIZE_IDS, type DelveSize } from '../../src/content/delve/spec';
import { QUESTS } from '../../src/content/quests';
import { WORLD_QUESTS } from '../../src/content/world/quests';
import type { QuestDef } from '../../src/engine/types';
import type { ScenarioChapter } from '../../src/scenario/pack';
import { BIOME_CATALOG } from '../core/catalog';
import { importCampaignQuest, importGeneratedDelve } from '../core/codec';
import { gameText } from '../core/gameText';
import { createBlankChapter } from '../core/grid';
import { PLACE_TEMPLATES } from '../core/placeTemplates';
import { Dialog } from './Dialog';
import { NumberField, SelectField } from './inspector/fields';

/** A quest in a few words. */
const sketch = (q: QuestDef): string => `${q.biome} · ${q.map[0].length}×${q.map.length} · ${q.peaceful ? `${q.folk?.length ?? 0} villagers` : `${q.monsters.length} foes · ${q.objective.kind}`}`;

function TemplateCard({ badge, title, meta, onClick }: { badge: string; title: string; meta: string; onClick(): void }) {
  return (
    <button type="button" className="ed-palette-card ed-template" onClick={onClick}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%' }}>
        <span className="ed-badge ed-badge-brass">{badge}</span>
        <b style={{ fontSize: '0.75rem' }}>{title}</b>
      </div>
      <div className="ed-palette-card-meta">{meta}</div>
    </button>
  );
}

export function TemplatesModal({
  onLoadChapter,
  onClose,
}: {
  onLoadChapter(ch: ScenarioChapter, mode: 'replace' | 'add'): void;
  onClose(): void;
}) {
  const [mode, setMode] = useState<'replace' | 'add'>('replace');
  const [delveSize, setDelveSize] = useState<DelveSize>('long');
  const [delveFloors, setDelveFloors] = useState(3);
  const [delveFloor, setDelveFloor] = useState(0);
  const [delveSeed, setDelveSeed] = useState(1);
  const load = (ch: ScenarioChapter | null) => {
    if (!ch) return;
    onLoadChapter(ch, mode);
    onClose();
  };

  return (
    <Dialog title="Templates & Procedural Generator" wide onClose={onClose}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <div style={{ fontSize: '0.75rem', color: 'var(--ed-text-2)' }}>
          Start from a blank dungeon or a place in the open air, clone a quest of the campaign or a place of the vale (with EN/FR texts), or generate a Deep Vaults floor.
        </div>
        <div className="ed-segmented">
          <button type="button" className={mode === 'replace' ? 'is-active' : ''} onClick={() => setMode('replace')}>
            Replace Chapter
          </button>
          <button type="button" className={mode === 'add' ? 'is-active' : ''} onClick={() => setMode('add')}>
            Add as New Chapter
          </button>
        </div>
      </div>

      <div className="ed-card">
        <div className="ed-card-head">
          <span className="ed-card-title">Starter & Procedural</span>
          <button
            type="button"
            className="ed-btn ed-btn-sm ed-btn-primary"
            onClick={() => load(createBlankChapter('new_vault', 0))}
          >
            Blank Dungeon (17×11)
          </button>
        </div>
        <div className="ed-field-row" style={{ gridTemplateColumns: '1fr 4.375rem 4.375rem 5.625rem auto', alignItems: 'end' }}>
          <SelectField<DelveSize> label="Delve Size" value={delveSize} options={DELVE_SIZE_IDS.filter((s) => s !== 'stress' && s !== 'colossal').map((s) => [s, s])} onChange={setDelveSize} />
          <NumberField
            label="Floors"
            min={1}
            max={3}
            value={delveFloors}
            onChange={(floors) => {
              setDelveFloors(floors);
              setDelveFloor((f) => Math.min(f, floors - 1));
            }}
          />
          <NumberField label="Floor #" min={0} max={delveFloors - 1} value={delveFloor} onChange={setDelveFloor} />
          <NumberField label="Seed" min={1} max={Number.MAX_SAFE_INTEGER} value={delveSeed} onChange={setDelveSeed} />
          <button
            type="button"
            className="ed-btn"
            onClick={() => load(importGeneratedDelve({ size: delveSize, floors: delveFloors, floor: delveFloor, seed: delveSeed }))}
          >
            Generate
          </button>
        </div>
      </div>

      <div className="ed-card">
        <div className="ed-card-title">Under the Open Sky</div>
        <div className="ed-template-grid">
          {PLACE_TEMPLATES.map((p) => (
            <TemplateCard key={p.label} badge={BIOME_CATALOG[p.chapter.quest.biome].label} title={p.label} meta={p.desc} onClick={() => load(structuredClone(p.chapter))} />
          ))}
        </div>
      </div>

      <div className="ed-card">
        <div className="ed-card-title">Official Campaign Quests (Read-Only Clones)</div>
        <div className="ed-template-grid">
          {QUESTS.map((q) => (
            <TemplateCard key={q.id} badge={`#${q.order}`} title={q.id} meta={sketch(q)} onClick={() => load(importCampaignQuest(q.id))} />
          ))}
        </div>
      </div>

      <div className="ed-card">
        <div className="ed-card-title">Places of Harrow Vale (Read-Only Clones)</div>
        <div className="ed-template-grid">
          {[...WORLD_QUESTS.values()].map((q) => (
            <TemplateCard key={q.id} badge={BIOME_CATALOG[q.biome].label} title={gameText(`quest.${q.id}.title`)?.en ?? q.id} meta={sketch(q)} onClick={() => load(importCampaignQuest(q.id))} />
          ))}
        </div>
      </div>
    </Dialog>
  );
}
