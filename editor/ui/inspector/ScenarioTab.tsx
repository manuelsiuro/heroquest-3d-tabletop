// The Scenario tab: the pack, its chapters, and the texts of the chapter in both languages.

import { useState } from 'react';
import type { LocaleText, PartyPreset, ScenarioChapter, ScenarioPack } from '../../core/types';
import { fixFrenchTypography, hasFrenchTypographyIssue } from '../../core/validate';
import { EdIcon } from '../icons';
import { TextField } from './fields';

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
}

function LocalePair({ label, value, multiline, onChange, onDelete }: { label: string; value: LocaleText; multiline?: boolean; onChange(v: LocaleText): void; onDelete?(): void }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
        <span className="ed-label">{label}</span>
        <div style={{ display: 'flex', gap: 4 }}>
          {hasFrenchTypographyIssue(value.fr) && (
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => onChange({ ...value, fr: fixFrenchTypography(value.fr) })}>
              Fix FR
            </button>
          )}
          {onDelete && (
            <button type="button" className="ed-btn ed-btn-ghost ed-btn-sm ed-btn-icon" aria-label={`Delete key ${label}`} onClick={onDelete}>
              <EdIcon name="trash" size={11} />
            </button>
          )}
        </div>
      </div>
      {(['en', 'fr'] as const).map((lang) => {
        const placeholder = lang === 'en' ? 'English…' : 'Français…';
        const name = `${label} (${lang.toUpperCase()})`;
        return multiline ? (
          <textarea key={lang} className="ed-textarea" aria-label={name} placeholder={placeholder} value={value[lang]} onChange={(e) => onChange({ ...value, [lang]: e.target.value })} />
        ) : (
          <input key={lang} className="ed-input" aria-label={name} placeholder={placeholder} value={value[lang]} onChange={(e) => onChange({ ...value, [lang]: e.target.value })} />
        );
      })}
    </div>
  );
}

type Records = Record<string, LocaleText>;

/** The texts of one kind (bosses, relics, messages…), by key, and a field to add a key. */
function KeySection({ title, placeholder, records, onChange }: { title: string; placeholder: string; records: Records | undefined; onChange(change: (r: Records) => Records, coalesceKey?: string): void }) {
  const [input, setInput] = useState('');
  const key = input.trim();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, borderTop: '1px solid var(--ed-line)', paddingTop: 6 }}>
      <div className="ed-field-row" style={{ alignItems: 'end' }}>
        <input className="ed-input ed-mono" aria-label={title} placeholder={placeholder} value={input} onChange={(e) => setInput(e.target.value)} />
        <button
          type="button"
          className="ed-btn ed-btn-sm"
          disabled={!key || Object.hasOwn(records ?? {}, key)}
          onClick={() => {
            onChange((r) => ({ ...r, [key]: { en: '', fr: '' } }));
            setInput('');
          }}
        >
          + {title}
        </button>
      </div>
      {Object.entries(records ?? {}).map(([k, v]) => (
        <LocalePair
          key={k}
          label={k}
          value={v}
          onChange={(next) => onChange((r) => ({ ...r, [k]: next }), k)}
          onDelete={() => onChange(({ [k]: _, ...rest }) => rest)}
        />
      ))}
    </div>
  );
}

const KEY_SECTIONS = [
  ['bosses', 'Boss Key', 'boss.warden'],
  ['relics', 'Relic ID', 'ember_crown'],
  ['messages', 'Msg Key', 'msg.ambush'],
  ['captives', 'Captive ID', 'corwen'],
  ['champions', 'Champion ID', 'red_captain'],
] as const;

export function ScenarioTab({ pack, chapterIndex, editPack, editChapter, chapters }: ScenarioTabProps) {
  const chapter = pack.chapters[chapterIndex];
  const { i18n } = chapter;
  const editTexts = (change: (i: ScenarioChapter['i18n']) => ScenarioChapter['i18n'], key?: string) => editChapter((c) => ({ ...c, i18n: change(c.i18n) }), key && `i18n:${key}`);
  return (
    <>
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
          <label className="ed-field">
            <span className="ed-label">Default Party</span>
            <select className="ed-select" value={pack.partyPreset} onChange={(e) => editPack((p) => ({ ...p, partyPreset: e.target.value as PartyPreset }))}>
              <option value="fresh">Fresh (Order 0)</option>
              <option value="chapter">By Chapter</option>
              <option value="mid">Mid-Campaign</option>
              <option value="veteran">Veteran</option>
            </select>
          </label>
        </div>
      </div>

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
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '0.71875rem' }}>
                  {ch.i18n.title.en || ch.quest.id}
                </span>
              </button>
              <button type="button" className="ed-btn ed-btn-ghost ed-btn-sm ed-btn-icon" aria-label="Move chapter up" title="Move chapter up" disabled={idx === 0} onClick={() => chapters.onMoveTo(idx, idx - 1)}>
                <EdIcon name="up" size={11} />
              </button>
              <button type="button" className="ed-btn ed-btn-ghost ed-btn-sm ed-btn-icon" aria-label="Move chapter down" title="Move chapter down" disabled={idx === pack.chapters.length - 1} onClick={() => chapters.onMoveTo(idx, idx + 1)}>
                <EdIcon name="down" size={11} />
              </button>
              <button type="button" className="ed-btn ed-btn-ghost ed-btn-sm ed-btn-icon" aria-label="Duplicate chapter" title="Duplicate chapter" onClick={() => chapters.onDuplicate(idx)}>
                <EdIcon name="copy" size={11} />
              </button>
              <button type="button" className="ed-btn ed-btn-ghost ed-btn-sm ed-btn-icon" aria-label="Delete chapter" title="Delete chapter" disabled={pack.chapters.length <= 1} onClick={() => chapters.onDelete(idx)}>
                <EdIcon name="trash" size={11} />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="ed-card">
        <div className="ed-card-title">Chapter Story (EN / FR)</div>
        <LocalePair label="Title" value={i18n.title} onChange={(title) => editTexts((i) => ({ ...i, title }), 'title')} />
        <LocalePair label="Briefing" multiline value={i18n.brief} onChange={(brief) => editTexts((i) => ({ ...i, brief }), 'brief')} />
        <LocalePair label="Objective Goal" value={i18n.goal} onChange={(goal) => editTexts((i) => ({ ...i, goal }), 'goal')} />
        <label className="ed-field">
          <span className="ed-label">Author Notes</span>
          <textarea className="ed-textarea" placeholder="Design notes, pacing reminders…" value={chapter.notes ?? ''} onChange={(e) => editChapter((c) => ({ ...c, notes: e.target.value }), 'notes')} />
        </label>
      </div>

      <div className="ed-card">
        <div className="ed-card-title">Localization Keys (EN / FR)</div>
        {KEY_SECTIONS.map(([kind, title, placeholder]) => (
          <KeySection
            key={kind}
            title={title}
            placeholder={placeholder}
            records={i18n[kind]}
            onChange={(change, key) => editTexts((i) => ({ ...i, [kind]: change(i[kind] ?? {}) }), key && `${kind}:${key}`)}
          />
        ))}
      </div>
    </>
  );
}
