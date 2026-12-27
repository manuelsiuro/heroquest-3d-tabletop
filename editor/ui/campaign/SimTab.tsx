// The bot plays the whole campaign, many times over: where it is won and lost, and what to change.

import { useState } from 'react';
import { MONSTER_CATALOG } from '../../core/catalog';
import { setLevel } from '../../core/chapters';
import { chapterTitle, knownFacts } from '../../core/conditions';
import type { PartyPreset, ScenarioChapter, ScenarioPack } from '../../core/types';
import { playsTheSame, tune, type CampaignReport } from '../../runtime/campaignSimulator';
import { EdIcon } from '../icons';
import { ChapterChart } from './ChapterChart';
import { PRESET_LABELS } from './presets';
import type { CampaignSim } from './useCampaignSim';

const PRESETS: PartyPreset[] = ['fresh', 'chapter', 'mid', 'veteran'];

const pct = (n: number) => `${Math.round(n * 100)}%`;
const roomName = (r: string) => (r === '.' ? 'the corridors' : `room ${r}`);
const foeName = (m: keyof typeof MONSTER_CATALOG) => MONSTER_CATALOG[m]?.label ?? m;
const VERDICTS = { hard: ['Too hard', 'ed-badge-fail'], easy: ['Easy', 'ed-badge-info'], fair: ['Fair', 'ed-badge-ok'], few: ['Unknown', 'ed-badge-warn'] } as const;

interface SimProps {
  pack: ScenarioPack;
  sim: CampaignSim;
  /** Chapters whose map breaks the rules: nothing can be played. */
  broken: number[];
  said: string[];
  onSaid(said: string[]): void;
  onEditChapter(i: number, change: (c: ScenarioChapter) => ScenarioChapter): void;
  onOpen(i: number): void;
  onHeat(i: number): void;
}

export function SimTab({ pack, sim, broken, said, onSaid, onEditChapter, onOpen, onHeat }: SimProps) {
  const [presets, setPresets] = useState<PartyPreset[]>(['fresh']);
  const [runs, setRuns] = useState(10);
  const [startSeed, setStartSeed] = useState(1);
  const [tries, setTries] = useState(3);
  const [maxRounds, setMaxRounds] = useState(60);
  const [shown, setShown] = useState<PartyPreset>('fresh');
  const answers = knownFacts(pack).filter((f) => f.said);
  const { reports, progress, error } = sim;
  const report = reports.find((r) => r.options.preset === shown) ?? reports[0];
  const toggle = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

  return (
    <>
      <p className="ed-hint">
        The game’s own bot plays the chapters in order with one company, which keeps its gold and gear, trades at the camp and tries a lost chapter again.
        It plays soundly but plans less than a careful player: what it wins half the time, a good player usually wins.
      </p>
      <form
        className="ed-sim-form"
        onSubmit={(e) => {
          e.preventDefault();
          setShown(presets[0]);
          void sim.start(pack, { presets, runs, startSeed, options: { said, tries, maxRounds } });
        }}
      >
        <fieldset>
          <legend className="ed-label">Companies (one or several, to compare)</legend>
          {PRESETS.map((p) => (
            <label key={p} className="ed-pick">
              <input type="checkbox" checked={presets.includes(p)} onChange={() => setPresets(toggle(presets, p))} /> {PRESET_LABELS[p]}
            </label>
          ))}
        </fieldset>
        {answers.length > 0 && (
          <fieldset>
            <legend className="ed-label">Answers the company gives in conversations</legend>
            {answers.map(({ fact }) => (
              <label key={fact} className="ed-pick">
                <input type="checkbox" checked={said.includes(fact)} onChange={() => onSaid(toggle(said, fact))} /> <code>{fact}</code>
              </label>
            ))}
          </fieldset>
        )}
        <div className="ed-sim-numbers">
          <label className="ed-field">
            <span className="ed-label">Campaigns each</span>
            <select className="ed-select" value={runs} onChange={(e) => setRuns(Number(e.target.value))}>
              {[5, 10, 20, 40].map((n) => <option key={n}>{n}</option>)}
            </select>
          </label>
          <NumberField label="First seed" value={startSeed} min={1} max={99999} onChange={setStartSeed} />
          <NumberField label="Tries at a chapter" value={tries} min={1} max={12} onChange={setTries} />
          <NumberField label="Rounds at most" value={maxRounds} min={10} max={200} onChange={setMaxRounds} />
          {progress ? (
            <button type="button" className="ed-btn ed-btn-danger" onClick={sim.stop}>Stop</button>
          ) : (
            <button type="submit" className="ed-btn ed-btn-primary" disabled={!presets.length || broken.length > 0}>
              <EdIcon name="bot" size={13} /> Play {presets.length * runs} campaigns
            </button>
          )}
        </div>
      </form>
      {broken.length > 0 && <p className="ed-note is-error"><EdIcon name="error" size={12} /> Mend the errors of chapter {broken.map((i) => i + 1).join(', ')} first: the bot cannot play a broken map.</p>}
      {progress && (
        <div className="ed-progress">
          <progress max={progress.total} value={progress.done} aria-label="Campaigns played" />
          <span role="status">{progress.done} of {progress.total} campaigns played</span>
        </div>
      )}
      {error && <p className="ed-note is-error" role="alert"><EdIcon name="error" size={12} /> {error}</p>}
      {report && !playsTheSame(report.pack, pack) && <p className="ed-note is-warning"><EdIcon name="warn" size={12} /> Measured before your last changes: run it again to know where the campaign stands now.</p>}
      {reports.length > 1 && <Compare reports={reports} shown={report.options.preset} onShow={setShown} />}
      {report && <Report report={report} pack={pack} onEditChapter={onEditChapter} onOpen={onOpen} onHeat={onHeat} />}
    </>
  );
}

function NumberField({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange(n: number): void }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <label className="ed-field">
      <span className="ed-label">{label}</span>
      <input
        className="ed-input ed-mono"
        type="number"
        min={min}
        max={max}
        value={text ?? value}
        onChange={(e) => {
          setText(e.target.value);
          const n = Math.floor(Number(e.target.value));
          if (n >= min && n <= max) onChange(n);
        }}
        onBlur={() => setText(null)}
      />
    </label>
  );
}

function Compare({ reports, shown, onShow }: { reports: CampaignReport[]; shown: PartyPreset; onShow(p: PartyPreset): void }) {
  return (
    <div className="ed-table-wrap" tabIndex={0} role="region" aria-label="The companies compared">
      <table className="ed-table">
        <thead>
          <tr>
            <th scope="col">Company</th>
            <th scope="col">Campaigns won</th>
            {reports[0].pack.chapters.map((c, i) => <th key={i} scope="col" title={chapterTitle(c)}>Ch. {i + 1}, first try</th>)}
          </tr>
        </thead>
        <tbody>
          {reports.map((r) => (
            <tr key={r.options.preset} className={r.options.preset === shown ? 'is-current' : ''}>
              <th scope="row"><button type="button" className="ed-link" aria-pressed={r.options.preset === shown} onClick={() => onShow(r.options.preset)}>{PRESET_LABELS[r.options.preset]}</button></th>
              <td>{pct(r.finished)} of {r.runs}</td>
              {r.chapters.map((c, i) => <td key={i}>{c.reached ? pct(c.winRate) : '–'}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Report({ report, pack, onEditChapter, onOpen, onHeat }: { report: CampaignReport } & Pick<SimProps, 'pack' | 'onEditChapter' | 'onOpen' | 'onHeat'>) {
  const played = report.pack.chapters;
  const names = played.map((c, i) => `${i + 1}. ${chapterTitle(c)}`);
  const ends = report.chapters.flatMap((c, i) => (c.lost ? [`${c.lost} at ${names[i]}`] : []));
  // those nobody came to have nothing to show on a curve
  const reached = report.chapters.flatMap((c, i) => (c.reached ? [i] : []));
  return (
    <section aria-label={`Report: ${PRESET_LABELS[report.options.preset]}`} className="ed-report">
      <h3 className="ed-card-title">{PRESET_LABELS[report.options.preset]}</h3>
      <p>
        <b>{pct(report.finished)}</b> of {report.runs} campaigns are won to the end
        {report.end && <>, with {Math.round(report.end.gold)} gold and {report.end.finds.toFixed(1)} finds left</>}.
        {ends.length > 0 && <> Given up: {ends.join(', ')}.</>}
      </p>
      {reached.length > 1 && (
        <div className="ed-charts">
          <ChapterChart title="First tries won" hint="out of the companies that came this far" values={reached.map((i) => report.chapters[i].winRate * 100)} names={reached.map((i) => names[i])} labels={reached.map((i) => i + 1)} format={(n) => `${Math.round(n)}%`} />
          <ChapterChart title="Body lost" hint="by the four heroes, in one try" values={reached.map((i) => report.chapters[i].body)} names={reached.map((i) => names[i])} labels={reached.map((i) => i + 1)} />
        </div>
      )}
      <div className="ed-table-wrap" tabIndex={0} role="region" aria-label="Report by chapter">
        <table className="ed-table">
          <thead>
            <tr>
              {['Chapter', 'Reached', 'First tries won', 'Tries', 'Given up here', 'Fallen', 'Rounds', 'Gold on setting out', 'Finds on setting out', 'Body lost'].map((h) => <th key={h} scope="col">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {report.chapters.map((c, i) => (
              <tr key={names[i]}>
                <th scope="row">{names[i]}</th>
                <td>{c.reached} of {report.runs}</td>
                {c.reached ? (
                  <>
                    <td>{pct(c.winRate)}</td>
                    <td>{c.tries.toFixed(1)}</td>
                    <td>{c.lost}</td>
                    <td>{c.deaths.toFixed(1)}</td>
                    <td>{c.rounds.toFixed(0)}</td>
                    <td>{c.gold.toFixed(0)}</td>
                    <td>{c.finds.toFixed(1)}</td>
                    <td>{c.body.toFixed(0)}</td>
                  </>
                ) : (
                  <td colSpan={8}>{c.passed ? 'passed over' : 'not reached'}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3 className="ed-card-title">What to tune</h3>
      <ul className="ed-notes">
        {report.chapters.map((r, i) => {
          const t = tune(played[i], r, roomName, foeName);
          const [label, badge] = VERDICTS[t.verdict];
          // the pack may have changed since: a chapter is known by its quest's id
          const now = pack.chapters.findIndex((c) => c.quest.id === played[i].quest.id);
          return (
            <li key={names[i]} className="ed-tune">
              <span className={`ed-badge ${badge}`}>{label}</span>
              <p><b>{names[i]}</b> {t.advice}</p>
              {now >= 0 && (
                <span className="ed-tune-buttons">
                  {t.level !== undefined && pack.chapters[now].quest.order !== t.level && (
                    <button type="button" className="ed-btn ed-btn-sm" onClick={() => onEditChapter(now, (c) => setLevel(c, t.level!))}>Set level {t.level}</button>
                  )}
                  {r.reached > 0 && <button type="button" className="ed-btn ed-btn-sm" onClick={() => onHeat(now)}>See on the map</button>}
                  <button type="button" className="ed-btn ed-btn-sm" onClick={() => onOpen(now)}>Open</button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
