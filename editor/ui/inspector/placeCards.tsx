// The Inspector's cards for what the open air has: a villager, a piece of scenery.

import type { FolkId } from '../../../src/content/world/folk';
import { SCENERY, type SceneryDef, type SceneryKind } from '../../../src/engine/types';
import { FOLK_CATALOG, FOLK_IDS, SCENERY_CATALOG } from '../../core/catalog';
import { factsBefore } from '../../core/facts';
import { badScenery, moveFolk, moveScenery, rotateScenery, updateFolk, updateScenery } from '../../core/places';
import { SCENERY_MAX, type LocaleText, type ScenarioChapter, type ScenarioPack } from '../../core/types';
import { isOpenAir } from '../../runtime/previewCatalog';
import { EdIcon } from '../icons';
import { FACE_LABELS, FolkPortrait } from '../PlacePalettes';
import { ConditionField } from './ConditionField';
import { type CardProps, CoordRow, NumberField, ObjectHead, TextField } from './fields';

interface FolkCardProps extends CardProps {
  pack: ScenarioPack;
  chapterIndex: number;
  editChapter(change: (c: ScenarioChapter) => ScenarioChapter, coalesceKey?: string): boolean;
}

/** Gives a villager a name of their own in both languages, under a text key of theirs; an empty one takes it away. */
function rename(c: ScenarioChapter, index: number, patch: Partial<LocaleText>): ScenarioChapter {
  const f = c.quest.folk?.[index];
  if (!f) return c;
  const key = f.name ?? `folk.${f.id}.own`;
  const text = { en: '', fr: '', ...c.i18n.talks?.[key], ...patch };
  const { [key]: _, ...others } = c.i18n.talks ?? {};
  const none = !text.en && !text.fr;
  return { ...c, quest: updateFolk(c.quest, index, { name: none ? undefined : key }), i18n: { ...c.i18n, talks: none ? others : { ...others, [key]: text } } };
}

export function FolkCard({ q, index, edit, tools, pack, chapterIndex, editChapter }: FolkCardProps) {
  const f = q.folk?.[index];
  if (!f) return null;
  const meta = FOLK_CATALOG[f.id];
  const own = f.name ? pack.chapters[chapterIndex].i18n.talks?.[f.name] : undefined;
  const steps = q.talks?.[f.id]?.length ?? 0;
  return (
    <div className="ed-card">
      <ObjectHead title={own?.en || meta.label} onDuplicate={tools.onDuplicate} onDelete={tools.onDelete} />
      <div className="ed-who">
        <FolkPortrait id={f.id} size={48} />
        <label className="ed-field" style={{ flex: 1 }}>
          <span className="ed-label">Who</span>
          <select className="ed-select" value={f.id} onChange={(e) => edit((q) => updateFolk(q, index, { id: e.target.value as FolkId }))}>
            {FOLK_IDS.map((id) => (
              <option key={id} value={id} disabled={id !== f.id && q.folk!.some((o) => o.id === id)}>
                {FOLK_CATALOG[id].label}, {FOLK_CATALOG[id].title.toLowerCase()}
              </option>
            ))}
          </select>
        </label>
      </div>
      <CoordRow q={q} x={f.x} y={f.y} onMove={(x, y) => edit((q) => moveFolk(q, index, x, y))} />
      <div className="ed-field-row">
        <TextField label="Own name (EN)" value={own?.en} placeholder={meta.label} onChange={(en) => editChapter((c) => rename(c, index, { en }), `folk:${index}:en`)} />
        <TextField label="Own name (FR)" value={own?.fr} placeholder={meta.label} onChange={(fr) => editChapter((c) => rename(c, index, { fr }), `folk:${index}:fr`)} />
      </div>

      <div className="ed-section-label" style={{ margin: 0 }}>Conversation</div>
      <div className="ed-hint">{steps ? `Their own, in ${steps} step${steps > 1 ? 's' : ''}.` : 'None of their own: they say what they say in the vale.'}</div>

      <div className="ed-section-label" style={{ margin: 0 }}>Is here</div>
      <ConditionField value={f.when} known={factsBefore(pack.chapters, chapterIndex)} onChange={(when) => edit((q) => updateFolk(q, index, { when }))} />
      <div className="ed-hint">
        {f.when ? 'Decided as the chapter begins, by what the company won and said in the chapters before it.' : 'Always here. Give a fact and they only come once it is so: “won:” and a quest ID, or a fact from a conversation.'}
      </div>
    </div>
  );
}

export function SceneryCard({ q, index, edit, tools }: CardProps) {
  const s = q.scenery?.[index];
  if (!s) return null;
  const meta = SCENERY_CATALOG[s.kind];
  const face = s.face ?? 'S';
  const [front, deep] = face === 'E' || face === 'W' ? [s.h ?? 1, s.w ?? 1] : [s.w ?? 1, s.h ?? 1];
  const small = front < meta.min[0] || deep < meta.min[1];
  return (
    <div className="ed-card">
      <ObjectHead title={meta.label} onDuplicate={tools.onDuplicate} onDelete={tools.onDelete}>
        <button type="button" className="ed-btn ed-btn-sm" title="Rotate (Q)" aria-label="Rotate scenery" onClick={() => edit((q) => rotateScenery(q, index))}>
          <EdIcon name="rotate" size={12} />
        </button>
      </ObjectHead>
      <div className="ed-hint">{meta.desc}.</div>
      <CoordRow q={q} x={s.x} y={s.y} onMove={(x, y) => edit((q) => moveScenery(q, index, x, y))} />
      <label className="ed-field">
        <span className="ed-label">Kind</span>
        <select
          className="ed-select"
          value={s.kind}
          onChange={(e) => {
            const kind = e.target.value as SceneryKind;
            edit((q) => updateScenery(q, index, { kind }));
          }}
        >
          {SCENERY.map((id) => <option key={id} value={id}>{SCENERY_CATALOG[id].label}</option>)}
        </select>
      </label>
      <div className="ed-field-row-3">
        <NumberField label="W" min={1} max={SCENERY_MAX} value={s.w ?? 1} onChange={(w) => edit((q) => updateScenery(q, index, { w }))} />
        <NumberField label="H" min={1} max={SCENERY_MAX} value={s.h ?? 1} onChange={(h) => edit((q) => updateScenery(q, index, { h }))} />
        <label className="ed-field">
          <span className="ed-label">Front</span>
          <select className="ed-select" value={face} onChange={(e) => edit((q) => updateScenery(q, index, { face: e.target.value as SceneryDef['face'] }))}>
            {(Object.keys(FACE_LABELS) as Array<keyof typeof FACE_LABELS>).map((d) => <option key={d} value={d}>{FACE_LABELS[d]}</option>)}
          </select>
        </label>
      </div>
      {small && <div className="ed-hint ed-hint-warn">Made for {meta.min[0]}×{meta.min[1]} tiles or more: smaller, its parts stick out.</div>}
      {badScenery(q).includes(index) && <div className="ed-hint ed-hint-warn">It must stand on rock of its own. Move it, or use the fix in the list of problems.</div>}
      {!isOpenAir(q.biome) && <div className="ed-hint ed-hint-warn">It only shows in an open-air setting (Quest tab).</div>}
      <div className="ed-hint">For the eye only: nobody walks there anyway. It takes the free ground it is moved or widened over; where something stands, it stays put.</div>
    </div>
  );
}
