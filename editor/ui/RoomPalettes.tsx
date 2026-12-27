// The tool palettes that make floor: painting and filling, and the ready room shapes.

import { ROOM_SHAPES } from '../../src/engine/types';
import { ROOM_SHAPE_LABELS } from '../core/catalog';
import { nextFreeRoomLetter, usedRoomLetters } from '../core/grid';
import type { PaintTarget } from '../core/types';
import { isOpenAir } from '../runtime/previewCatalog';
import { BrushSize, ThemeChips, type PaletteProps } from './paletteParts';

const LETTER_CHIP = { padding: '3px 0.4375rem', fontFamily: 'var(--ed-mono)', fontWeight: 700 };

function RoomLetter({ quest, opts, onOpts }: PaletteProps) {
  const used = usedRoomLetters(quest);
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
        <span className="ed-section-label" style={{ margin: 0 }}>Room Letter</span>
        <button type="button" className="ed-btn ed-btn-sm" onClick={() => onOpts({ roomLetter: nextFreeRoomLetter(quest) })}>
          + New
        </button>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
        {used.map((ch) => (
          <button
            key={ch}
            type="button"
            className={`ed-chip ${opts.roomLetter === ch ? 'is-on' : ''}`}
            style={LETTER_CHIP}
            onClick={() => onOpts({ roomLetter: ch, roomTheme: quest.themes[ch] ?? opts.roomTheme })}
          >
            {ch}
          </button>
        ))}
        {!used.includes(opts.roomLetter) && <span className="ed-chip is-on" style={LETTER_CHIP}>{opts.roomLetter}*</span>}
      </div>
    </div>
  );
}

/** `brush`: the tool draws with a brush, and does not fill. */
export function PaintPalette({ brush, ...p }: PaletteProps & { brush: boolean }) {
  const { quest, opts, onOpts } = p;
  const targets: Array<[PaintTarget, string]> = [['room', 'Room'], ['corridor', isOpenAir(quest.biome) ? 'Ground' : 'Hall'], ['path', 'Path'], ['rock', 'Rock']];
  return (
    <>
      <div>
        <div className="ed-section-label">Target</div>
        <div className="ed-segmented" style={{ width: '100%' }}>
          {targets.map(([target, label]) => (
            <button key={target} type="button" style={{ flex: 1 }} className={opts.paintTarget === target ? 'is-active' : ''} onClick={() => onOpts({ paintTarget: target })}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {opts.paintTarget === 'path' && <div className="ed-hint">Walked like open ground. In an open-air setting it shows as a trodden path.</div>}
      {brush && <BrushSize opts={opts} onOpts={onOpts} />}
      {opts.paintTarget === 'room' && (
        <>
          <RoomLetter {...p} />
          <div>
            <div className="ed-section-label">Theme</div>
            <ThemeChips opts={opts} onOpts={onOpts} />
          </div>
        </>
      )}
    </>
  );
}

export function ShapePalette({ quest, opts, onOpts }: PaletteProps) {
  return (
    <>
      <div>
        <div className="ed-section-label">Room Shape</div>
        <div className="ed-chip-grid">
          {ROOM_SHAPES.map((sh) => (
            <button key={sh} type="button" className={`ed-chip ${opts.shape === sh ? 'is-on' : ''}`} onClick={() => onOpts({ shape: sh })}>
              {ROOM_SHAPE_LABELS[sh]}
            </button>
          ))}
        </div>
      </div>
      <div className="ed-field-row">
        <label className="ed-field">
          <span className="ed-label">Width ({opts.shapeW})</span>
          <input type="range" min={3} max={15} value={opts.shapeW} onChange={(e) => onOpts({ shapeW: Number(e.target.value) })} />
        </label>
        <label className="ed-field">
          <span className="ed-label">Height ({opts.shapeH})</span>
          <input type="range" min={3} max={15} value={opts.shapeH} onChange={(e) => onOpts({ shapeH: Number(e.target.value) })} />
        </label>
      </div>
      <div className="ed-field-row">
        <button type="button" className="ed-btn ed-btn-sm" onClick={() => onOpts({ roomLetter: nextFreeRoomLetter(quest) })}>
          New Room ({opts.roomLetter})
        </button>
        <button type="button" className="ed-btn ed-btn-sm" onClick={() => onOpts({ shapeVariant: (opts.shapeVariant + 1) % 4 })}>
          Variant {opts.shapeVariant + 1}
        </button>
      </div>
      <ThemeChips opts={opts} onOpts={onOpts} />
    </>
  );
}
