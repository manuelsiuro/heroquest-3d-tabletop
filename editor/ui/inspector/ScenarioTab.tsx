// The Scenario tab: the pack, its chapters, and the texts of the chapter in both languages.

import { useState } from 'react';
import { gameText } from '../../core/gameText';
import { BLANK } from '../../core/talks';
import { hasBoss, usedKeys } from '../../core/textTable';
import type { StoryPlace } from '../../core/types';
import type { LocaleText, ScenarioChapter, ScenarioPack } from '../../../src/scenario/pack';
import { EdIcon, type EdIconName } from '../icons';
import { LocalePair } from '../story/LocalePair';
import { SelectField, TextField } from './fields';

export interface ChapterActions {
  onSelect(idx: number): void;
  onAdd(): void;
  onDuplicate(idx: number): void;
  onDelete(idx: number): void;
  onMoveTo(from: number, to: number): void;
}

export interface ScenarioTabProps {
  pack: ScenarioPack;
  chapterIndex: number;
  editPack(change: (p: ScenarioPack) => ScenarioPack, coalesceKey?: string): boolean;
  editChapter(change: (c: ScenarioChapter) => ScenarioChapter, coalesceKey?: string): boolean;
  chapters: ChapterActions;
  onStory(at: StoryPlace): void;
}

type Records = Record<string, LocaleText>;

/** The texts of one kind (bosses, relics, messages…), by key: first those the quest uses, written or not; and a field to add a key. */
function KeySection({ title, placeholder, prefix, used, records = {}, onChange }: { title: string; placeholder: string; prefix: string; used: string[]; records: Records | undefined; onChange(change: (r: Records) => Records, coalesceKey?: string): void }) {
  const [input, setInput] = useState('');
  const key = input.trim();
  const rows = [...used, ...Object.keys(records).filter((k) => !used.includes(k))];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, borderTop: '1px solid var(--ed-line)', paddingTop: 6 }}>
      <div className="ed-field-row" style={{ alignItems: 'end' }}>
        <input className="ed-input ed-mono" aria-label={title} placeholder={placeholder} value={input} onChange={(e) => setInput(e.target.value)} />
        <button
          type="button"
          className="ed-btn ed-btn-sm"
          disabled={!key || rows.includes(key)}
          onClick={() => {
            onChange((r) => ({ ...r, [key]: { en: '', fr: '' } }));
            setInput('');
          }}
        >
          + {title}
        </button>
      </div>
      {rows.map((k) => {
        // (a boss's second wind has words of its own beside its name)
        const spare = !used.some((u) => k === u || k.startsWith(`${u}.`));
        return (
          <LocalePair
            key={k}
            label={k}
            note={spare ? 'not used' : undefined}
            value={records[k] ?? BLANK}
            hints={gameText(prefix + k)}
            onChange={(next) => onChange((r) => ({ ...r, [k]: next }), k)}
            onDelete={spare ? () => onChange(({ [k]: _, ...rest }) => rest) : undefined}
          />
        );
      })}
    </div>
  );
}

const KEY_SECTIONS = [
  ['bosses', 'boss', 'Boss Key', 'boss.warden', ''],
  ['relics', 'relic', 'Relic ID', 'ember_crown', 'relic.'],
  ['messages', 'message', 'Msg Key', 'msg.ambush', ''],
  ['captives', 'captive', 'Captive ID', 'corwen', 'captive.'],
  ['champions', 'champion', 'Champion ID', 'red_captain', 'champion.'],
] as const;

function PackCard({ pack, editPack }: Pick<ScenarioTabProps, 'pack' | 'editPack'>) {
  return (
    <div className="ed-card">
      <div className="ed-card-title">Scenario Pack</div>
      <TextField label="Pack ID" value={pack.id} onChange={(id) => editPack((p) => ({ ...p, id: id.replace(/[^a-zA-Z0-9_-]/g, '_') }), 'pack:id')} />
      <LocalePair label="Pack Title" value={pack.title} onChange={(title) => editPack((p) => ({ ...p, title }), 'pack:title')} />
      <LocalePair label="Description" multiline value={pack.description} onChange={(description) => editPack((p) => ({ ...p, description }), 'pack:desc')} />
      <div className="ed-field-row">
        <label className="ed-field">
          <span className="ed-label">Author</span>
          <input className="ed-input" value={pack.author} placeholder="Your name" onChange={(e) => editPack((p) => ({ ...p, author: e.target.value }), 'pack:author')} />
        </label>
        <SelectField
          label="Default Party"
          value={pack.partyPreset}
          options={[['fresh', 'Fresh (Level 0)'], ['chapter', 'By Chapter'], ['mid', 'Mid-Campaign'], ['veteran', 'Veteran']]}
          onChange={(partyPreset) => editPack((p) => ({ ...p, partyPreset }))}
        />
      </div>
    </div>
  );
}

const RowButton = ({ label, icon, disabled, onClick }: { label: string; icon: EdIconName; disabled?: boolean; onClick(): void }) => (
  <button type="button" className="ed-btn ed-btn-ghost ed-btn-sm ed-btn-icon" aria-label={label} title={label} disabled={disabled} onClick={onClick}>
    <EdIcon name={icon} size={11} />
  </button>
);

function ChapterList({ pack, chapterIndex, chapters }: Pick<ScenarioTabProps, 'pack' | 'chapterIndex' | 'chapters'>) {
  return (
    <div className="ed-card">
      <div className="ed-card-head">
        <span className="ed-card-title">Chapters ({pack.chapters.length})</span>
        <button type="button" className="ed-btn ed-btn-sm" onClick={chapters.onAdd}>
          <EdIcon name="plus" size={12} /> Add
        </button>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {pack.chapters.map((ch, idx) => (
          <div
            key={idx}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              padding: '0.25rem 0.375rem',
              borderRadius: 6,
              border: `1px solid ${idx === chapterIndex ? 'var(--ed-accent)' : 'var(--ed-line)'}`,
              background: idx === chapterIndex ? 'var(--ed-accent-soft)' : '#12100e',
            }}
          >
            <button
              type="button"
              className="ed-btn ed-btn-ghost ed-btn-sm"
              style={{ flex: 1, minWidth: 0, justifyContent: 'flex-start', padding: '2px 0.25rem', gap: 6 }}
              onClick={() => chapters.onSelect(idx)}
            >
              <span className="ed-mono" style={{ color: 'var(--ed-brass)', fontSize: '0.65625rem' }}>#{idx + 1}</span>
              <span className="ed-ellipsis" style={{ fontSize: '0.71875rem' }}>
                {ch.i18n.title.en || ch.quest.id}
              </span>
            </button>
            <RowButton label="Move chapter up" icon="up" disabled={idx === 0} onClick={() => chapters.onMoveTo(idx, idx - 1)} />
            <RowButton label="Move chapter down" icon="down" disabled={idx === pack.chapters.length - 1} onClick={() => chapters.onMoveTo(idx, idx + 1)} />
            <RowButton label="Duplicate chapter" icon="copy" onClick={() => chapters.onDuplicate(idx)} />
            <RowButton label="Delete chapter" icon="trash" disabled={pack.chapters.length <= 1} onClick={() => chapters.onDelete(idx)} />
          </div>
        ))}
      </div>
    </div>
  );
}

interface ChapterTextsProps extends Pick<ScenarioTabProps, 'editChapter'> {
  chapter: ScenarioChapter;
  editTexts(change: (i: ScenarioChapter['i18n']) => ScenarioChapter['i18n'], key?: string): void;
}

function StoryCard({ chapter, editTexts, editChapter, onStory }: ChapterTextsProps & Pick<ScenarioTabProps, 'onStory'>) {
  const { i18n } = chapter;
  return (
    <div className="ed-card">
      <div className="ed-card-title">Chapter Story (EN / FR)</div>
      <LocalePair label="Title" value={i18n.title} onChange={(title) => editTexts((i) => ({ ...i, title }), 'title')} />
      <LocalePair label="Briefing" multiline value={i18n.brief} onChange={(brief) => editTexts((i) => ({ ...i, brief }), 'brief')} />
      <LocalePair label="Objective Goal" value={i18n.goal} onChange={(goal) => editTexts((i) => ({ ...i, goal }), 'goal')} />
      <LocalePair label="Boss’s Line" multiline value={i18n.line ?? BLANK} onChange={(line) => editTexts((i) => ({ ...i, line }), 'line')} />
      <div className="ed-hint">{hasBoss(chapter.quest) ? 'Said once, when the company first sees the boss.' : 'Only said when a monster is marked as a boss (Inspect tab): this chapter has none.'}</div>
      <LocalePair label="Words of Victory" multiline value={i18n.spoken ?? BLANK} onChange={(spoken) => editTexts((i) => ({ ...i, spoken }), 'spoken')} />
      <div className="ed-hint">Told on the results screen when the quest is won.</div>
      <div className="ed-field-row">
        <button type="button" className="ed-btn" onClick={() => onStory({ tab: 'talks' })}>
          <EdIcon name="speech" size={13} /> Conversations
        </button>
        <button type="button" className="ed-btn" onClick={() => onStory({ tab: 'texts' })}>
          <EdIcon name="layers" size={13} /> All texts
        </button>
      </div>
      <label className="ed-field">
        <span className="ed-label">Author Notes</span>
        <textarea className="ed-textarea" placeholder="Design notes, pacing reminders…" value={chapter.notes ?? ''} onChange={(e) => editChapter((c) => ({ ...c, notes: e.target.value }), 'notes')} />
      </label>
    </div>
  );
}

function KeysCard({ chapter, editTexts }: Omit<ChapterTextsProps, 'editChapter'>) {
  const used = usedKeys(chapter.quest);
  return (
    <div className="ed-card">
      <div className="ed-card-title">Localization Keys (EN / FR)</div>
      <div className="ed-hint">What the quest names is listed here by itself; empty, the game’s own text is shown, if it has one.</div>
      {KEY_SECTIONS.map(([kind, uses, title, placeholder, prefix]) => (
        <KeySection
          key={kind}
          title={title}
          placeholder={placeholder}
          prefix={prefix}
          used={used[uses]}
          records={chapter.i18n[kind]}
          onChange={(change, key) => editTexts((i) => ({ ...i, [kind]: change(i[kind] ?? {}) }), key && `${kind}:${key}`)}
        />
      ))}
    </div>
  );
}

export function ScenarioTab({ pack, chapterIndex, editPack, editChapter, chapters, onStory }: ScenarioTabProps) {
  const chapter = pack.chapters[chapterIndex];
  const editTexts: ChapterTextsProps['editTexts'] = (change, key) => editChapter((c) => ({ ...c, i18n: change(c.i18n) }), key && `i18n:${key}`);
  return (
    <>
      <PackCard pack={pack} editPack={editPack} />
      <ChapterList pack={pack} chapterIndex={chapterIndex} chapters={chapters} />
      <StoryCard chapter={chapter} editTexts={editTexts} editChapter={editChapter} onStory={onStory} />
      <KeysCard chapter={chapter} editTexts={editTexts} />
    </>
  );
}
