// What the simulated games did on this map, laid over the plan: where the heroes walk, lose Body and fall.

import type { TileCounts, Trace } from '../runtime/trace';

export type HeatKind = 'walk' | 'body' | 'falls';

export interface Heat {
  counts: TileCounts;
  /** Red, green and blue of its colour. */
  rgb: string;
}

const KINDS: Record<HeatKind, { label: string; rgb: string; unit: string }> = {
  walk: { label: 'Walked', rgb: '95, 168, 240', unit: 'steps' },
  body: { label: 'Body lost', rgb: '255, 140, 50', unit: 'Body lost' },
  falls: { label: 'Fallen', rgb: '240, 80, 95', unit: 'heroes down' },
};

export const heatOf = (trace: Trace, kind: HeatKind): Heat => ({ counts: trace[kind], rgb: KINDS[kind].rgb });

export function HeatBar({ trace, games, stale, kind, onKind }: { trace: Trace; games: number; stale: boolean; kind: HeatKind | null; onKind(k: HeatKind | null): void }) {
  const total = kind ? Object.values(trace[kind]).reduce((a, b) => a + b, 0) : 0;
  return (
    <div className="ed-heatbar" role="group" aria-label="Heatmap of the simulated games">
      <span className="ed-label">Heatmap</span>
      {(Object.keys(KINDS) as HeatKind[]).map((k) => (
        <button key={k} type="button" className={`ed-btn ed-btn-sm ${kind === k ? 'is-on' : ''}`} aria-pressed={kind === k} onClick={() => onKind(kind === k ? null : k)}>
          <i style={{ background: `rgb(${KINDS[k].rgb})` }} aria-hidden="true" /> {KINDS[k].label}
        </button>
      ))}
      {kind && (
        <span className="ed-hint">
          {(total / Math.max(1, games)).toFixed(kind === 'walk' ? 0 : 1)} {KINDS[kind].unit} a game, over {games}
          {stale && ' · measured before your last changes'}
        </span>
      )}
    </div>
  );
}
