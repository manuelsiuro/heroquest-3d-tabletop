// Studio modals: accessible dialog shell, Import/Export, Templates, Library, and AI Balance Simulator.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DELVE_SIZE_IDS, type DelveSize } from '../../src/content/delve/spec';
import { QUESTS } from '../../src/content/quests';
import { WORLD_QUESTS } from '../../src/content/world/quests';
import type { QuestDef } from '../../src/engine/types';
import { en } from '../../src/i18n/en';
import { BIOME_CATALOG } from '../core/catalog';
import {
  exportAsciiOverview,
  exportI18nSnippets,
  exportQuestTs,
  importCampaignQuest,
  importGeneratedDelve,
  parseScenario,
  serializeScenario,
} from '../core/codec';
import { createBlankChapter } from '../core/grid';
import { PLACE_TEMPLATES } from '../core/placeTemplates';
import type { PartyPreset, ScenarioChapter, ScenarioPack } from '../../src/scenario/pack';
import { runBalanceSimulation, type SimulationReport } from '../runtime/simulator';
import type { Trace } from '../runtime/trace';
import { downloadText } from './download';
import { EdIcon } from './icons';

export function Dialog({
  title,
  wide,
  onClose,
  children,
  footer,
}: {
  title: string;
  wide?: boolean;
  onClose(): void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const downOnBackdropRef = useRef(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="ed-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        downOnBackdropRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (downOnBackdropRef.current && e.target === e.currentTarget) onClose();
        downOnBackdropRef.current = false;
      }}
    >
      <div className={`ed-modal ${wide ? 'ed-modal-wide' : ''}`} onClick={(e) => e.stopPropagation()}>
        <div className="ed-modal-head">
          <h2 className="ed-modal-title">{title}</h2>
          <button type="button" className="ed-btn ed-btn-ghost ed-btn-icon" aria-label="Close" onClick={onClose}>
            <EdIcon name="close" size={16} />
          </button>
        </div>
        <div className="ed-modal-body">{children}</div>
        {footer && <div className="ed-modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Import / Export

export function ImportExportModal({
  pack,
  chapter,
  onImportPack,
  onToast,
  onClose,
}: {
  pack: ScenarioPack;
  chapter: ScenarioChapter;
  onImportPack(next: ScenarioPack): void;
  onToast(msg: string): void;
  onClose(): void;
}) {
  const [tab, setTab] = useState<'ts' | 'i18n' | 'json' | 'ascii' | 'import'>('json');
  const [importText, setImportText] = useState('');
  const [importErr, setImportErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const i18n = exportI18nSnippets(chapter);
  const content =
    tab === 'ts'
      ? exportQuestTs(chapter)
      : tab === 'i18n'
        ? `${i18n.en}\n${i18n.fr}`
        : tab === 'json'
          ? serializeScenario(pack)
          : tab === 'ascii'
            ? exportAsciiOverview(chapter.quest)
            : '';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      onToast('Copied to clipboard');
    } catch {
      onToast('Clipboard unavailable — select text manually');
    }
  };

  const download = () => {
    const ext = tab === 'ts' ? 'ts' : tab === 'json' ? 'json' : 'txt';
    const name = tab === 'json' ? `${pack.id}.scenario.json` : `${chapter.quest.id}.${ext}`;
    downloadText(name, content);
    onToast(`Downloaded ${name}`);
  };

  const doImport = (raw: string) => {
    const res = parseScenario(raw);
    if (res.error || !res.pack) {
      setImportErr(res.error ?? 'Failed to import.');
      return;
    }
    onImportPack(res.pack);
    const left = res.ignored ?? [];
    onToast(left.length ? `Imported "${res.pack.title.en}" without what the editor does not know: ${left.slice(0, 3).join('; ')}${left.length > 3 ? ` and ${left.length - 3} more` : ''}` : `Imported "${res.pack.title.en}"`);
    onClose();
  };

  return (
    <Dialog
      title="Import / Export"
      wide
      onClose={onClose}
      footer={
        tab === 'import' ? (
          <>
            <button type="button" className="ed-btn" onClick={() => fileRef.current?.click()}>
              Load JSON File…
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                setImportErr(null);
                void f.text().then(setImportText);
              }}
            />
            <button type="button" className="ed-btn ed-btn-primary" disabled={!importText.trim()} onClick={() => doImport(importText)}>
              Import Scenario
            </button>
          </>
        ) : (
          <>
            <button type="button" className="ed-btn" onClick={() => void copy()}>
              <EdIcon name="copy" size={13} /> Copy
            </button>
            <button type="button" className="ed-btn ed-btn-primary" onClick={download}>
              <EdIcon name="download" size={13} /> Download File
            </button>
          </>
        )
      }
    >
      <div className="ed-segmented" style={{ alignSelf: 'flex-start' }}>
        {([
          ['ts', 'Quest .ts'],
          ['i18n', 'i18n EN / FR'],
          ['json', 'Scenario JSON'],
          ['ascii', 'ASCII Map'],
          ['import', 'Import JSON'],
        ] as const).map(([k, label]) => (
          <button key={k} type="button" className={tab === k ? 'is-active' : ''} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </div>

      {tab !== 'import' ? (
        <pre className="ed-code">{content}</pre>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--ed-text-2)' }}>
            Paste a ScenarioPack (v1) JSON or a standalone QuestDef JSON to load it into the editor.
          </div>
          <textarea
            className="ed-textarea ed-mono"
            style={{ minHeight: '17.5rem' }}
            placeholder='{ "version": 1, "id": "my_pack", ... }'
            value={importText}
            onChange={(e) => {
              setImportText(e.target.value);
              setImportErr(null);
            }}
          />
          {importErr && <div className="ed-badge ed-badge-fail">{importErr}</div>}
        </div>
      )}
    </Dialog>
  );
}

// ---------------------------------------------------------------- Templates

const TITLES = en as unknown as Record<string, string>;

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
            onClick={() => {
              onLoadChapter(createBlankChapter('new_vault', 0), mode);
              onClose();
            }}
          >
            Blank Dungeon (17×11)
          </button>
        </div>
        <div className="ed-field-row" style={{ gridTemplateColumns: '1fr 4.375rem 4.375rem 5.625rem auto', alignItems: 'end' }}>
          <label className="ed-field">
            <span className="ed-label">Delve Size</span>
            <select className="ed-select" value={delveSize} onChange={(e) => setDelveSize(e.target.value as DelveSize)}>
              {DELVE_SIZE_IDS.filter((s) => s !== 'stress' && s !== 'colossal').map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="ed-field">
            <span className="ed-label">Floors</span>
            <input className="ed-input ed-mono" type="number" min={1} max={3} value={delveFloors} onChange={(e) => { const f = Math.max(1, Math.min(3, Number(e.target.value) || 1)); setDelveFloors(f); setDelveFloor((p) => Math.min(p, f - 1)); }} />
          </label>
          <label className="ed-field">
            <span className="ed-label">Floor #</span>
            <input className="ed-input ed-mono" type="number" min={0} max={delveFloors - 1} value={delveFloor} onChange={(e) => setDelveFloor(Math.max(0, Math.min(delveFloors - 1, Number(e.target.value) || 0)))} />
          </label>
          <label className="ed-field">
            <span className="ed-label">Seed</span>
            <input className="ed-input ed-mono" type="number" min={1} value={delveSeed} onChange={(e) => setDelveSeed(Math.max(1, Number(e.target.value) || 1))} />
          </label>
          <button
            type="button"
            className="ed-btn"
            onClick={() => {
              const ch = importGeneratedDelve({ size: delveSize, floors: delveFloors, floor: delveFloor, seed: delveSeed });
              onLoadChapter(ch, mode);
              onClose();
            }}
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
            <TemplateCard key={q.id} badge={BIOME_CATALOG[q.biome].label} title={TITLES[`quest.${q.id}.title`] ?? q.id} meta={sketch(q)} onClick={() => load(importCampaignQuest(q.id))} />
          ))}
        </div>
      </div>
    </Dialog>
  );
}

// ---------------------------------------------------------------- Library

export function LibraryModal({
  library,
  activeId,
  onSaveCurrent,
  onOpen,
  onDelete,
  onNew,
  onRestoreBundled,
  onClose,
}: {
  library: ScenarioPack[];
  activeId: string;
  onSaveCurrent(): void;
  onOpen(pack: ScenarioPack): void;
  onDelete(id: string): void;
  onNew(): void;
  onRestoreBundled?(): void;
  onClose(): void;
}) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const q = search.trim().toLowerCase();
  const filtered = library.filter((p) => {
    if (!q) return true;
    const ch0 = p.chapters[0]?.quest;
    return (
      p.title.en.toLowerCase().includes(q) ||
      p.title.fr.toLowerCase().includes(q) ||
      p.id.toLowerCase().includes(q) ||
      (ch0?.biome ?? '').toLowerCase().includes(q) ||
      (ch0?.objective.kind ?? '').toLowerCase().includes(q)
    );
  });
  return (
    <Dialog
      title={`Scenario Library (${library.length})`}
      wide
      onClose={onClose}
      footer={
        <>
          {onRestoreBundled && (
            <button type="button" className="ed-btn" onClick={onRestoreBundled} style={{ marginRight: 'auto' }}>
              <EdIcon name="refresh" size={13} /> Restore Starter Packs
            </button>
          )}
          <button type="button" className="ed-btn" onClick={onNew}>
            <EdIcon name="plus" size={13} /> New Pack
          </button>
          <button type="button" className="ed-btn ed-btn-primary" onClick={onSaveCurrent}>
            Save Active Pack
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ fontSize: '0.75rem', color: 'var(--ed-text-2)' }}>
          Stored safely under <code>asheneditor.*</code> in your browser — never touches game saves.
        </div>
        <input
          type="search"
          className="ed-input"
          placeholder="Filter scenarios, biome, objective…"
          aria-label="Filter library scenarios"
          style={{ width: '15rem', minHeight: '1.75rem', fontSize: '0.71875rem' }}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      {filtered.length === 0 ? (
        <div className="ed-card" style={{ color: 'var(--ed-text-3)', textAlign: 'center', padding: 24 }}>
          {library.length === 0
            ? 'No saved scenario packs yet. Click “Restore Starter Packs” or “Save Active Pack”.'
            : 'No scenarios match your filter.'}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: '26.25rem', overflowY: 'auto', paddingRight: 2 }}>
          {filtered.map((p) => {
            const ch0 = p.chapters[0]?.quest;
            return (
              <div key={p.id} className="ed-card" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderColor: p.id === activeId ? 'var(--ed-accent)' : undefined }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: '0.8125rem', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    {ch0 && <span className="ed-badge ed-badge-brass">#{ch0.order}</span>}
                    <span>{p.title.en || p.id}</span>
                    {ch0 && <span className="ed-badge ed-badge-info">{ch0.biome}</span>}
                    {ch0 && <span className="ed-badge">{ch0.objective.kind}</span>}
                    {p.id === activeId && <span className="ed-badge ed-badge-ok">Active</span>}
                  </div>
                  {p.description.en && (
                    <div style={{ fontSize: '0.71875rem', color: 'var(--ed-text-2)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {p.description.en}
                    </div>
                  )}
                  <div className="ed-mono" style={{ fontSize: '0.625rem', color: 'var(--ed-text-3)', marginTop: 2 }}>
                    {p.id} · {p.chapters.length} ch · {p.partyPreset} kit
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                  {confirmDeleteId === p.id ? (
                    <>
                      <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" onClick={() => { onDelete(p.id); setConfirmDeleteId(null); }}>
                        Confirm
                      </button>
                      <button type="button" className="ed-btn ed-btn-sm" onClick={() => setConfirmDeleteId(null)}>
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <button type="button" className="ed-btn ed-btn-sm" onClick={() => { onOpen(p); onClose(); }}>
                        Open
                      </button>
                      <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" aria-label={`Delete ${p.title.en || p.id}`} onClick={() => setConfirmDeleteId(p.id)}>
                        <EdIcon name="trash" size={12} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Dialog>
  );
}

// ---------------------------------------------------------------- AI Balance Simulator

export function BalanceModal({
  chapter,
  defaultPreset,
  onPlaytestSeed,
  onTrace,
  onClose,
}: {
  chapter: ScenarioChapter;
  defaultPreset: PartyPreset;
  onPlaytestSeed?(seed: number, preset: PartyPreset, finds: boolean): void;
  /** Where the games took place, for the plan's heatmap. */
  onTrace(trace: Trace, games: number): void;
  onClose(): void;
}) {
  const [preset, setPreset] = useState<PartyPreset>(defaultPreset);
  const [finds, setFinds] = useState(true);
  const [runs, setRuns] = useState(10);
  const [startSeed, setStartSeed] = useState(1);
  const [maxRounds, setMaxRounds] = useState(60);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 10 });
  const [report, setReport] = useState<SimulationReport | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const start = async () => {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setRunning(true);
    setErr(null);
    setProgress({ done: 0, total: runs });
    try {
      const res = await runBalanceSimulation(chapter, {
        preset,
        finds,
        runs,
        startSeed,
        maxRounds,
        signal: ac.signal,
        onTrace,
        onProgress: (done, total, partial) => {
          setProgress({ done, total });
          setReport(partial);
        },
      });
      // Do not overwrite an existing report if aborted before seed 1 finished
      if (res.seeds.length > 0 || !res.aborted) {
        setReport(res);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setRunning(false);
    }
  };

  return (
    <Dialog
      title="AI Balance Simulator"
      wide
      onClose={onClose}
      footer={
        running ? (
          <button type="button" className="ed-btn ed-btn-danger" onClick={() => abortRef.current?.abort()}>
            Stop
          </button>
        ) : (
          <button type="button" className="ed-btn ed-btn-primary" onClick={() => void start()}>
            <EdIcon name="bot" size={14} /> Run Simulation
          </button>
        )
      }
    >
      <div style={{ fontSize: '0.75rem', color: 'var(--ed-text-2)' }}>
        Plays this chapter headlessly using the game’s official AI bot (<code>bot/bot.ts</code>) across multiple seeds to gauge win rate, lethality, and pacing.
      </div>
      <div className="ed-field-row" style={{ gridTemplateColumns: '1.6fr 1fr 0.8fr 0.9fr' }}>
        <label className="ed-field">
          <span className="ed-label">Party Equipment Kit</span>
          <select className="ed-select" value={preset} onChange={(e) => setPreset(e.target.value as PartyPreset)}>
            <option value="fresh">Fresh (No Gear)</option>
            <option value="chapter">By Chapter Level ({chapter.quest.order})</option>
            <option value="mid">Mid-Campaign (Level 4)</option>
            <option value="veteran">Veteran (Level 9)</option>
          </select>
        </label>
        <label className="ed-field">
          <span className="ed-label">Seeds</span>
          <select className="ed-select" value={runs} onChange={(e) => setRuns(Number(e.target.value))}>
            <option value={5}>5 seeds</option>
            <option value={10}>10 seeds</option>
            <option value={20}>20 seeds</option>
          </select>
        </label>
        <label className="ed-field">
          <span className="ed-label">Start Seed</span>
          <input className="ed-input ed-mono" type="number" min={1} value={startSeed} onChange={(e) => setStartSeed(Math.max(1, Number(e.target.value) || 1))} />
        </label>
        <label className="ed-field">
          <span className="ed-label">Max Rounds</span>
          <input className="ed-input ed-mono" type="number" min={10} max={200} value={maxRounds} onChange={(e) => setMaxRounds(Math.max(10, Math.min(200, Number(e.target.value) || 60)))} />
        </label>
      </div>
      <label className="ed-check" style={{ justifyContent: 'flex-start' }}>
        <input type="checkbox" checked={finds} onChange={(e) => setFinds(e.target.checked)} />
        <span>The heroes keep the finds of their kit (another company’s each run)</span>
      </label>

      {running && (
        <div className="ed-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.71875rem' }}>
            <span>Simulating…</span>
            <span className="ed-mono">{progress.done} / {progress.total}</span>
          </div>
          <div style={{ height: '0.375rem', borderRadius: 3, background: '#0e0d0c', overflow: 'hidden' }}>
            <div style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%`, height: '100%', background: 'var(--ed-accent)' }} />
          </div>
        </div>
      )}

      {err && <div className="ed-badge ed-badge-fail">{err}</div>}

      {report && report.seeds.length > 0 && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8 }}>
            <div className="ed-card" style={{ alignItems: 'center' }}>
              <span className="ed-label">Win Rate</span>
              <span style={{ fontSize: '1.25rem', fontWeight: 700, color: report.winRate >= 0.5 ? 'var(--ed-ok)' : 'var(--ed-fail)' }}>
                {Math.round(report.winRate * 100)}%
              </span>
            </div>
            <div className="ed-card" style={{ alignItems: 'center' }}>
              <span className="ed-label">Difficulty</span>
              <span className="ed-badge ed-badge-brass">{report.difficulty}</span>
            </div>
            <div className="ed-card" style={{ alignItems: 'center' }}>
              <span className="ed-label">{report.avgWinRounds > 0 ? 'Avg Win Rnd' : 'Avg Rounds'}</span>
              <span className="ed-mono" style={{ fontSize: '1.125rem', fontWeight: 700 }}>{report.avgRounds.toFixed(1)}</span>
            </div>
            <div className="ed-card" style={{ alignItems: 'center' }}>
              <span className="ed-label">Avg Deaths</span>
              <span className="ed-mono" style={{ fontSize: '1.125rem', fontWeight: 700 }}>{report.avgDeaths.toFixed(2)}</span>
            </div>
            <div className="ed-card" style={{ alignItems: 'center' }}>
              <span className="ed-label">Avg Gold</span>
              <span className="ed-mono" style={{ fontSize: '1.125rem', fontWeight: 700, color: 'var(--ed-brass)' }}>{Math.round(report.avgGold)}</span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: '0.6875rem', color: 'var(--ed-text-3)' }}>
            <span>TPKs: <b className="ed-mono" style={{ color: 'var(--ed-fail)' }}>{report.tpkCount}</b></span>
            <span>Timeouts: <b className="ed-mono" style={{ color: 'var(--ed-warn)' }}>{report.timeoutCount}</b></span>
            {Object.entries(report.heroDeathCounts).map(([cls, cnt]) => (
              <span key={cls}>{cls}: <b className="ed-mono">{cnt}</b></span>
            ))}
          </div>
          <div className="ed-card" style={{ maxHeight: '13.75rem', overflowY: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: 'var(--ed-mono)', fontSize: '0.6875rem' }}>
              <thead>
                <tr style={{ color: 'var(--ed-text-3)', textAlign: 'left' }}>
                  <th style={{ padding: 4 }}>Seed</th>
                  <th>Outcome</th>
                  <th>Rounds</th>
                  <th>Slain</th>
                  <th>Deaths</th>
                  <th>Gold</th>
                  {onPlaytestSeed && <th style={{ textAlign: 'right' }}>Play</th>}
                </tr>
              </thead>
              <tbody>
                {report.seeds.map((s) => (
                  <tr key={s.seed} style={{ borderTop: '1px solid var(--ed-line)' }}>
                    <td style={{ padding: 4 }}>#{s.seed}</td>
                    <td>
                      <span className={`ed-badge ${s.won ? 'ed-badge-ok' : s.reason === 'timeout' ? 'ed-badge-warn' : 'ed-badge-fail'}`}>
                        {s.won ? 'WIN' : s.reason === 'timeout' ? 'TIMEOUT' : 'TPK'}
                      </span>
                    </td>
                    <td>{s.rounds}</td>
                    <td>{s.slain}/{s.totalMonsters}</td>
                    <td>{s.deaths}</td>
                    <td>{s.gold}g</td>
                    {onPlaytestSeed && (
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="ed-btn ed-btn-sm"
                          style={{ height: '1.25rem', fontSize: '0.625rem', padding: '0 0.375rem' }}
                          onClick={() => onPlaytestSeed(s.seed, preset, finds)}
                        >
                          Playtest
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Dialog>
  );
}
