// The bot plays one chapter over many seeds: how often it wins, and at what cost.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { PartyPreset, ScenarioChapter } from '../../src/scenario/pack';
import { runBalanceSimulation, type SimulationReport } from '../runtime/simulator';
import type { Trace } from '../runtime/trace';
import { Dialog } from './Dialog';
import { EdIcon } from './icons';
import { NumberField, SelectField } from './inspector/fields';

export function BalanceModal({
  chapter,
  defaultPreset,
  onPlaytestSeed,
  onTrace,
  onClose,
}: {
  chapter: ScenarioChapter;
  defaultPreset: PartyPreset;
  onPlaytestSeed(seed: number, preset: PartyPreset, finds: boolean): void;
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
        <SelectField<PartyPreset>
          label="Party Equipment Kit"
          value={preset}
          options={[['fresh', 'Fresh (No Gear)'], ['chapter', `By Chapter Level (${chapter.quest.order})`], ['mid', 'Mid-Campaign (Level 4)'], ['veteran', 'Veteran (Level 9)']]}
          onChange={setPreset}
        />
        <SelectField label="Seeds" value={`${runs}`} options={[5, 10, 20].map((n) => [`${n}`, `${n} seeds`])} onChange={(n) => setRuns(Number(n))} />
        <NumberField label="Start Seed" min={1} max={Number.MAX_SAFE_INTEGER} value={startSeed} onChange={setStartSeed} />
        <NumberField label="Max Rounds" min={10} max={200} value={maxRounds} onChange={setMaxRounds} />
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

      {report && report.seeds.length > 0 && <Report report={report} onPlaytest={(seed) => onPlaytestSeed(seed, preset, finds)} />}
    </Dialog>
  );
}

const FIGURE = { fontSize: '1.125rem', fontWeight: 700 };

const Figure = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="ed-card" style={{ alignItems: 'center' }}>
    <span className="ed-label">{label}</span>
    {children}
  </div>
);

function Report({ report, onPlaytest }: { report: SimulationReport; onPlaytest(seed: number): void }) {
  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8 }}>
        <Figure label="Win Rate">
          <span style={{ fontSize: '1.25rem', fontWeight: 700, color: report.winRate >= 0.5 ? 'var(--ed-ok)' : 'var(--ed-fail)' }}>{Math.round(report.winRate * 100)}%</span>
        </Figure>
        <Figure label="Difficulty">
          <span className="ed-badge ed-badge-brass">{report.difficulty}</span>
        </Figure>
        <Figure label={report.avgWinRounds > 0 ? 'Avg Win Rnd' : 'Avg Rounds'}>
          <span className="ed-mono" style={FIGURE}>{report.avgRounds.toFixed(1)}</span>
        </Figure>
        <Figure label="Avg Deaths">
          <span className="ed-mono" style={FIGURE}>{report.avgDeaths.toFixed(2)}</span>
        </Figure>
        <Figure label="Avg Gold">
          <span className="ed-mono" style={{ ...FIGURE, color: 'var(--ed-brass)' }}>{Math.round(report.avgGold)}</span>
        </Figure>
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
              <th style={{ textAlign: 'right' }}>Play</th>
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
                <td style={{ textAlign: 'right' }}>
                  <button
                    type="button"
                    className="ed-btn ed-btn-sm"
                    style={{ height: '1.25rem', fontSize: '0.625rem', padding: '0 0.375rem' }}
                    onClick={() => onPlaytest(s.seed)}
                  >
                    Playtest
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
