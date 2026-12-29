// The Quest tab: what the quest is, what each game draws for it, its goal and its map's size.

import { useState } from 'react';
import { MAX_DEPTH, questDepth } from '../../../src/content/depth';
import type { Objective, QuestDef } from '../../../src/engine/types';
import { BIOME_CATALOG, HABITAT_MIN_KINDS, habitatFits, OBJECTIVE_CATALOG } from '../../core/catalog';
import { questIdError, renameQuest, TOP_LEVEL } from '../../core/chapters';
import { mapSize } from '../../core/grid';
import { toggleHabitat, updateQuestSettings } from '../../core/ops';
import { setPeaceful } from '../../core/places';
import { byLand, landOfBiome } from '../../core/lands';
import { ALL_BIOMES } from '../../core/types';
import { isOpenAir } from '../../runtime/previewCatalog';
import { FindPicker, FindRow, MonsterSelect } from '../Pickers';
import { MapGeometryCard } from './MapGeometryCard';
import { CheckField, type EditQuest, NameField, NumberField, OptionalSelectField, SelectField, TextField } from './fields';
import type { ScenarioTabProps } from './ScenarioTab';

type QuestTabProps = Pick<ScenarioTabProps, 'pack' | 'chapterIndex' | 'editPack'> & { edit: EditQuest };

interface QuestCardProps {
  q: QuestDef;
  edit: EditQuest;
}

function IdentityCard({ pack, chapterIndex, editPack, edit }: QuestTabProps) {
  const q = pack.chapters[chapterIndex].quest;
  return (
    <div className="ed-card">
      <div className="ed-card-title">Quest Identity</div>
      <div className="ed-field-row">
        <NameField label="Quest ID" value={q.id} error={(id) => questIdError(pack, chapterIndex, id)} onRename={(id) => editPack((p) => renameQuest(p, chapterIndex, id))} />
        <NumberField label={`Level (0-${TOP_LEVEL})`} min={0} max={Math.max(TOP_LEVEL, q.order)} value={q.order} onChange={(n) => edit((q) => ({ ...q, order: n }), 'quest:order')} />
      </div>
      <div className="ed-field-row">
        <NumberField label="Reward Gold" min={0} step={25} value={q.reward} onChange={(n) => edit((q) => ({ ...q, reward: n }), 'quest:reward')} />
        <OptionalSelectField
          label="Depth"
          none={`Automatic (${questDepth({ id: q.id, order: q.order })})`}
          value={q.depth?.toString()}
          options={Array.from({ length: MAX_DEPTH + 1 }, (_, d) => [`${d}`, `${d}: ${['weak', 'middling', 'strong'][d]}`])}
          onChange={(d) => edit((q) => updateQuestSettings(q, { depth: d === undefined ? undefined : Number(d) }))}
        />
      </div>
      <div className="ed-hint">Depth says how strong the drawn creatures, finds and traders’ goods are. Automatic takes it from the level.</div>
      <CheckField label="Tutorial Coach Hints" checked={Boolean(q.tutorial)} onChange={(on) => edit((q) => ({ ...q, tutorial: on || undefined }))} />
    </div>
  );
}

function HabitatsCard({ q, edit }: QuestCardProps) {
  return (
    <div className="ed-card">
      <div className="ed-card-title">Habitats ({q.habitats?.length ?? 0})</div>
      <div className="ed-hint">
        Each game draws one or two of these, and their creatures hold most {isOpenAir(q.biome) ? 'bands (see a monster’s card)' : 'rooms'}. A foe alone in a corridor may become one of them too. Story foes, bosses and key carriers stay. None: every foe stays as placed.
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 3, maxHeight: '16.25rem', overflowY: 'auto' }}>
        {habitatFits(q).map((f) => {
          const few = f.kinds < HABITAT_MIN_KINDS;
          return (
            <label key={f.id} className="ed-check" style={{ fontSize: '0.71875rem', opacity: f.biome && !few ? 1 : 0.62 }}>
              <span style={{ minWidth: 0 }}>
                {f.biome && !few && <b style={{ color: 'var(--ed-ok)' }} title="Suits this setting and depth">✓ </b>}
                {f.label}
                <span className="ed-palette-card-meta"> {f.kinds}/{f.total} kinds{few ? ', too few at this depth' : f.biome ? '' : ', of another setting'}</span>
              </span>
              <input type="checkbox" checked={q.habitats?.includes(f.id) ?? false} onChange={() => edit((q) => toggleHabitat(q, f.id))} />
            </label>
          );
        })}
      </div>
      <span className="ed-label">Wanderer</span>
      <MonsterSelect label="Wanderer" value={q.wanderer} onChange={(wanderer) => edit((q) => updateQuestSettings(q, { wanderer }))} />
      <div className="ed-hint">Comes when the heroes linger. With habitats, a creature met in the rooms may take its place if it is no harder.</div>
    </div>
  );
}

function PrizeCard({ q, edit }: QuestCardProps) {
  const [picking, setPicking] = useState(false);
  return (
    <div className="ed-card">
      <div className="ed-card-title">Prize</div>
      <div className="ed-segmented" role="group" aria-label="Prize" style={{ width: '100%' }}>
        <button type="button" style={{ flex: 1 }} className={!q.prize ? 'is-active' : ''} onClick={() => edit((q) => updateQuestSettings(q, { prize: undefined }))}>None</button>
        <button type="button" style={{ flex: 1 }} className={q.prize === 'random' ? 'is-active' : ''} onClick={() => edit((q) => updateQuestSettings(q, { prize: 'random' }))}>Random</button>
        <button type="button" style={{ flex: 1 }} className={q.prize && q.prize !== 'random' ? 'is-active' : ''} aria-expanded={picking} onClick={() => setPicking((v) => !v)}>Choose…</button>
      </div>
      {q.prize && q.prize !== 'random' && <div className="ed-cast-row"><FindRow id={q.prize} /></div>}
      <div className="ed-hint">
        {!q.prize ? 'Winning the quest gives its gold only.' : q.prize === 'random' ? 'A find of the quest’s depth, drawn anew each game.' : 'Won with the quest. If it is a rune the whole company already knows, another find takes its place.'}
      </div>
      {picking && (
        <FindPicker
          onPick={(prize) => {
            edit((q) => updateQuestSettings(q, { prize }));
            setPicking(false);
          }}
        />
      )}
    </div>
  );
}

/** Every setting: those under ground, then each land's own ground under the open sky. */
const SETTINGS = [
  { label: 'Underground', items: ALL_BIOMES.filter((b) => !isOpenAir(b)) },
  ...byLand(ALL_BIOMES, landOfBiome).map((g) => ({ label: `Open air · ${g.label}`, items: g.items })),
];

function BiomeCard({ q, edit }: QuestCardProps) {
  return (
    <div className="ed-card">
      <div className="ed-card-title">Biome Setting</div>
      {SETTINGS.map(({ label, items }) => (
        <div key={label} role="group" aria-label={label}>
          <div className="ed-section-label">{label}</div>
          <div className="ed-chip-grid">
            {items.map((bid) => {
              const b = BIOME_CATALOG[bid];
              return (
                <button
                  key={bid}
                  type="button"
                  className={`ed-chip ${q.biome === bid ? 'is-on' : ''}`}
                  aria-pressed={q.biome === bid}
                  title={b.summary}
                  onClick={() => edit((q) => ({ ...q, biome: bid }))}
                >
                  <span className="ed-swatch" style={{ background: b.stone, borderColor: b.accent }} />
                  {b.label}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      {isOpenAir(q.biome) && <div className="ed-hint">Under the open sky, rock is trees, cliffs, dunes or broken houses, and corridors are open ground. Paint paths, group foes in bands, and stand houses on the rock.</div>}
      <CheckField label="Peaceful place" checked={Boolean(q.peaceful)} onChange={(on) => edit((q) => setPeaceful(q, on))} />
      <div className="ed-hint">
        {q.peaceful
          ? 'No foes, triggers, events or wanderer, and all of it is in sight. The company talks, trades and leaves: by the way out, or from anywhere with “Take your leave”. Either way the chapter is done.'
          : 'Tick for a village to walk through: people to meet, nobody to fight.'}
      </div>
    </div>
  );
}

function ObjectiveCard({ q, edit }: QuestCardProps) {
  const obj = q.objective;
  const monsterIds = q.monsters.map((m) => m.id).filter((id): id is string => Boolean(id));
  const chestRelics = [...new Set(q.chests.map((c) => c.relic).filter((r): r is string => Boolean(r)))];

  const setObjectiveKind = (kind: Objective['kind']) =>
    edit((q) => ({
      ...q,
      objective:
        kind === 'retrieve'
          ? { kind, relic: chestRelics[0] ?? 'custom_relic' }
          : kind === 'slay' || kind === 'slayEscape'
            ? { kind, target: monsterIds[0] ?? 'boss' }
            : kind === 'hold'
              ? { kind, rounds: 8 }
              : { kind },
    }));

  return (
    <div className="ed-card">
      <div className="ed-card-title">Objective</div>
      <SelectField
        label="Goal Type"
        value={obj.kind}
        disabled={q.peaceful && obj.kind === 'escape'}
        options={(Object.keys(OBJECTIVE_CATALOG) as Array<Objective['kind']>).map((k) => [k, OBJECTIVE_CATALOG[k].label])}
        onChange={setObjectiveKind}
      />
      <div style={{ fontSize: '0.6875rem', color: 'var(--ed-text-3)' }}>{q.peaceful ? 'A peaceful place is over when the company leaves it.' : OBJECTIVE_CATALOG[obj.kind].desc}</div>
      {(obj.kind === 'slay' || obj.kind === 'slayEscape') && (
        <TextField label="Target Monster ID" options={monsterIds} value={obj.target} onChange={(text) => edit((q) => ({ ...q, objective: { kind: obj.kind, target: text } }), 'quest:objTarget')} />
      )}
      {obj.kind === 'retrieve' && (
        <TextField label="Relic ID" options={chestRelics} value={obj.relic} onChange={(text) => edit((q) => ({ ...q, objective: { kind: 'retrieve', relic: text } }), 'quest:objRelic')} />
      )}
      {obj.kind === 'hold' && (
        <NumberField label="Rounds" min={1} max={99} value={obj.rounds} onChange={(n) => edit((q) => ({ ...q, objective: { kind: 'hold', rounds: n } }), 'quest:objRounds')} />
      )}
    </div>
  );
}

export function QuestTab(p: QuestTabProps) {
  const { edit } = p;
  const q = p.pack.chapters[p.chapterIndex].quest;
  const { w, h } = mapSize(q);
  return (
    <>
      <IdentityCard {...p} />
      <HabitatsCard q={q} edit={edit} />
      <PrizeCard q={q} edit={edit} />
      <BiomeCard q={q} edit={edit} />
      <ObjectiveCard q={q} edit={edit} />
      <MapGeometryCard key={`${w}x${h}`} q={q} edit={edit} />
    </>
  );
}
