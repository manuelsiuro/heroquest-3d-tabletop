// Every text of the scenario in one table, English and French side by side, and its CSV for translators.

import { useMemo, useRef, useState } from 'react';
import { dropUnused, exportCsv, fixAllFrench, importCsv, lacks, rowId, setRowText, TEXT_KINDS, type TextKind, type TextRow, textRows } from '../../core/textTable';
import type { ScenarioPack } from '../../core/types';
import { frenchFixed, hasFrenchTypographyIssue } from '../../core/validate';
import { EdIcon } from '../icons';

const KIND_LABELS: Record<TextKind, string> = {
  pack: 'Scenario', chapter: 'Chapter', boss: 'Boss', relic: 'Relic', message: 'Message', captive: 'Captive', champion: 'Champion', talk: 'Conversation', name: 'Villager',
};
/** Those whose key does not say what they are. */
const CHAPTER_LABELS: Partial<Record<string, string>> = { line: 'the boss’s line', spoken: 'words of victory' };
const STATES = [
  ['all', 'All', () => true],
  ['missing', 'Missing', lacks],
  ['french', 'French typography', (r: TextRow) => hasFrenchTypographyIssue(r.value.fr)],
  ['unused', 'Not used', (r: TextRow) => Boolean(r.unused)],
] as const satisfies ReadonlyArray<readonly [string, string, (r: TextRow) => boolean]>;
type State = (typeof STATES)[number][0];

/** Rows shown at first, and added by “Show more”. */
const PAGE = 120;

interface TextTableProps {
  pack: ScenarioPack;
  find?: string;
  editPack(change: (p: ScenarioPack) => ScenarioPack, coalesceKey?: string): boolean;
  onToast(msg: string): void;
}

export function TextTable({ pack, find = '', editPack, onToast }: TextTableProps) {
  const [filter, setFilter] = useState<{ chapter: string; kind: TextKind | ''; state: State; search: string }>({ chapter: '', kind: '', state: 'all', search: find });
  const [limit, setLimit] = useState(PAGE);
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  // Read again at each change: what is written meanwhile is not lost
  const sheet = useMemo(() => file && importCsv(pack, file.text), [pack, file]);
  const [epoch, setEpoch] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);

  const rows = useMemo(() => textRows(pack), [pack]);
  // Chosen when the filter changes, not at each letter: a row being written must not leave the list of missing ones
  const [chosen, setChosen] = useState<{ key: string; ids: Set<string> }>({ key: '', ids: new Set() });
  const key = JSON.stringify([filter, epoch, pack.chapters.length]);
  let { ids } = chosen;
  if (chosen.key !== key) {
    const words = filter.search.trim().toLowerCase();
    const wanted = STATES.find(([id]) => id === filter.state)![2];
    ids = new Set(
      rows
        .filter((r) => (!filter.chapter || String(r.chapter ?? 'pack') === filter.chapter) && (!filter.kind || r.kind === filter.kind) && wanted(r))
        .filter((r) => !words || [r.key, r.value.en, r.value.fr].some((s) => s.toLowerCase().includes(words)))
        .map(rowId)
    );
    setChosen({ key, ids });
  }
  const shown = rows.filter((r) => ids.has(rowId(r)));
  const patch = (p: Partial<typeof filter>) => {
    setFilter((f) => ({ ...f, ...p }));
    setLimit(PAGE);
  };
  /** A change to many texts at once. */
  const all = (f: (p: ScenarioPack) => { pack: ScenarioPack; count: number }, none: string, done: (n: number) => string) => {
    let count = 0;
    editPack((p) => {
      const res = f(p);
      count = res.count;
      return count ? res.pack : p;
    });
    setEpoch((n) => n + 1);
    onToast(count ? done(count) : none);
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([exportCsv(pack)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${pack.id}.texts.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast(`Downloaded ${a.download}`);
  };

  return (
    <div className="ed-texts">
      <div className="ed-texts-bar">
        <select className="ed-select" aria-label="Chapter" value={filter.chapter} onChange={(e) => patch({ chapter: e.target.value })}>
          <option value="">Whole scenario</option>
          <option value="pack">Scenario itself</option>
          {pack.chapters.map((c, i) => <option key={i} value={i}>#{i + 1} {c.i18n.title.en || c.quest.id}</option>)}
        </select>
        <select className="ed-select" aria-label="Kind of text" value={filter.kind} onChange={(e) => patch({ kind: e.target.value as TextKind | '' })}>
          <option value="">Every kind</option>
          {TEXT_KINDS.map((k) => <option key={k} value={k}>{KIND_LABELS[k]}</option>)}
        </select>
        <div className="ed-segmented" role="group" aria-label="Which texts">
          {STATES.map(([id, label, test]) => (
            <button key={id} type="button" className={filter.state === id ? 'is-active' : ''} aria-pressed={filter.state === id} onClick={() => patch({ state: id })}>
              {label} ({rows.filter(test).length})
            </button>
          ))}
        </div>
        <input className="ed-input" type="search" aria-label="Search the texts" placeholder="Search a word or a key…" value={filter.search} onChange={(e) => patch({ search: e.target.value })} />
        <button type="button" className="ed-btn ed-btn-sm" onClick={() => all(fixAllFrench, 'The French typography is right everywhere', (n) => `Put right ${n} French text${n > 1 ? 's' : ''}`)}>
          Fix all French
        </button>
        <button type="button" className="ed-btn ed-btn-sm" disabled={!rows.some((r) => r.unused)} onClick={() => all(dropUnused, '', (n) => `Removed ${n} unused text${n > 1 ? 's' : ''}`)}>
          Remove unused
        </button>
        <button type="button" className="ed-btn ed-btn-sm" onClick={download}>
          <EdIcon name="download" size={12} /> Export CSV
        </button>
        <button type="button" className="ed-btn ed-btn-sm" onClick={() => fileRef.current?.click()}>
          Import CSV…
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,text/csv"
          aria-label="CSV file"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            f.text().then(
              (text) => setFile({ name: f.name, text }),
              () => onToast('The file cannot be read')
            );
          }}
        />
      </div>

      {file && sheet && (
        <div className="ed-card ed-sheet" role="alert">
          {'error' in sheet ? (
            <span style={{ color: 'var(--ed-fail)' }}>{sheet.error}</span>
          ) : (
            <>
              <b>{file.name}: {sheet.changed ? `${sheet.changed} text${sheet.changed > 1 ? 's' : ''} would change.` : 'nothing would change.'}</b>
              {sheet.notes.length > 0 && <ul>{sheet.notes.slice(0, 50).map((n, i) => <li key={i}>{n}</li>)}{sheet.notes.length > 50 && <li>And {sheet.notes.length - 50} more.</li>}</ul>}
            </>
          )}
          <div style={{ display: 'flex', gap: 6 }}>
            {!('error' in sheet) && sheet.changed > 0 && (
              <button
                type="button"
                className="ed-btn ed-btn-sm ed-btn-primary"
                onClick={() => {
                  editPack(() => sheet.pack);
                  setEpoch((n) => n + 1);
                  onToast(`Took ${sheet.changed} text${sheet.changed > 1 ? 's' : ''} from ${file.name}`);
                  setFile(null);
                }}
              >
                Take them
              </button>
            )}
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => setFile(null)}>{'error' in sheet || !sheet.changed ? 'Close' : 'Cancel'}</button>
          </div>
        </div>
      )}

      <div className="ed-texts-list">
        {shown.slice(0, limit).map((r) => (
          <TextLine key={rowId(r)} row={r} place={r.chapter === null ? '' : `#${r.chapter + 1} `} onChange={(v, one) => editPack((p) => setRowText(p, r, v), one ? undefined : `text:${rowId(r)}`)} />
        ))}
        {!shown.length && <div className="ed-hint" style={{ padding: '1rem' }}>No text matches.</div>}
        {shown.length > limit && <button type="button" className="ed-btn" onClick={() => setLimit((n) => n + PAGE)}>Show more ({shown.length - limit} left)</button>}
      </div>
    </div>
  );
}

function TextLine({ row, place, onChange }: { row: TextRow; place: string; onChange(v: TextRow['value'] | null, oneStep?: boolean): void }) {
  const { value } = row;
  return (
    <div className={`ed-text-row ${lacks(row) ? 'is-missing' : ''}`}>
      <div className="ed-text-key">
        <span>{place}{KIND_LABELS[row.kind]}</span>
        {row.kind === 'chapter' && CHAPTER_LABELS[row.key] ? <b>{CHAPTER_LABELS[row.key]}</b> : <b className="ed-mono">{row.key}</b>}
        <span style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          {row.unused && <span className="ed-badge ed-badge-warn">not used</span>}
          {row.unused && <button type="button" className="ed-btn ed-btn-sm" aria-label={`Remove ${row.key}`} onClick={() => onChange(null, true)}>Remove</button>}
          {hasFrenchTypographyIssue(value.fr) && <button type="button" className="ed-btn ed-btn-sm" onClick={() => onChange(frenchFixed(value), true)}>Fix FR</button>}
        </span>
      </div>
      {(['en', 'fr'] as const).map((lang) => (
        <textarea
          key={lang}
          className="ed-textarea"
          lang={lang}
          rows={2}
          aria-label={`${row.key} (${lang.toUpperCase()})`}
          placeholder={row.game?.[lang] || (lang === 'en' ? 'English…' : 'Français…')}
          value={value[lang]}
          onChange={(e) => onChange({ ...value, [lang]: e.target.value })}
        />
      ))}
    </div>
  );
}
