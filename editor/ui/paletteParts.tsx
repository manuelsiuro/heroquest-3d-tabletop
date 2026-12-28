// What the tool palettes are made of.

import type { ReactNode } from 'react';
import type { QuestDef } from '../../src/engine/types';
import { ALL_THEMES } from '../../src/scenario/pack';
import { THEME_CATALOG } from '../core/catalog';
import type { ToolOptions } from '../core/types';

export interface PaletteProps {
  quest: QuestDef;
  opts: ToolOptions;
  onOpts(patch: Partial<ToolOptions>): void;
}

/** Settings out of the way below a list; `set` says which are on, so that none works unseen. */
export const Fold = ({ label, set, children }: { label: string; set?: string; children: ReactNode }) => (
  <details className="ed-fold">
    <summary>
      {label}
      {set && <span className="ed-ellipsis">{set}</span>}
    </summary>
    <div>{children}</div>
  </details>
);

/** A list that takes the room left and scrolls by itself, so that what is below stays in sight. */
export const ScrollList = ({ children }: { children: ReactNode }) => <div className="ed-palette-list ed-palette-fill">{children}</div>;

export const PaletteList = ({ children }: { children: ReactNode }) => <div className="ed-palette-list">{children}</div>;

interface PaletteCardProps {
  on: boolean;
  onClick(): void;
  color?: string;
  token?: ReactNode;
  /** Instead of the token. */
  picture?: ReactNode;
  label: string;
  /** Cut short if it is longer than the line. */
  meta?: ReactNode;
  /** On as many lines as it takes. */
  note?: string;
}

/** One thing to place. */
export function PaletteCard({ on, onClick, color, token, picture, label, meta, note }: PaletteCardProps) {
  return (
    <button type="button" className={`ed-palette-card ${on ? 'is-on' : ''}`} aria-pressed={on} onClick={onClick}>
      {picture ?? (
        <span className="ed-palette-token" style={{ background: color }}>
          {token}
        </span>
      )}
      <span style={{ minWidth: 0 }}>
        <div style={{ fontWeight: 600 }}>{label}</div>
        {meta && <div className="ed-palette-card-meta">{meta}</div>}
        {note && <div className="ed-hint">{note}</div>}
      </span>
    </button>
  );
}

export function BrushSize({ opts, onOpts }: Pick<PaletteProps, 'opts' | 'onOpts'>) {
  return (
    <div>
      <div className="ed-section-label">Brush Size</div>
      <div className="ed-segmented" style={{ width: '100%' }}>
        {([1, 2, 3] as const).map((sz) => (
          <button key={sz} type="button" style={{ flex: 1 }} className={opts.brushSize === sz ? 'is-active' : ''} onClick={() => onOpts({ brushSize: sz })}>
            {sz}×{sz}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ThemeChips({ opts, onOpts }: Pick<PaletteProps, 'opts' | 'onOpts'>) {
  return (
    <div className="ed-chip-grid">
      {ALL_THEMES.map((th) => {
        const meta = THEME_CATALOG[th];
        return (
          <button key={th} type="button" className={`ed-chip ${opts.roomTheme === th ? 'is-on' : ''}`} onClick={() => onOpts({ roomTheme: th })}>
            <span className="ed-swatch" style={{ background: meta.fill, borderColor: meta.stroke }} />
            <span className="ed-ellipsis">{meta.label}</span>
          </button>
        );
      })}
    </div>
  );
}
