// The Inspector's cards when no object is selected: the map, a tile, a room.

import { useState } from 'react';
import type { RoomShape, Theme } from '../../../src/engine/types';
import { ROOM_SHAPE_LABELS, ROOM_SHAPES, THEME_CATALOG } from '../../core/catalog';
import { isRoomChar, renameRoomLetter, usedRoomLetters } from '../../core/grid';
import { isOpenAir } from '../../runtime/previewCatalog';
import { ALL_THEMES } from '../../../src/scenario/pack';
import type { CardProps } from './fields';

export function NoneCard({ q, tools }: Omit<CardProps, 'index' | 'edit'>) {
  return (
    <div className="ed-card">
      <div className="ed-card-title">Nothing Selected</div>
      <div style={{ color: 'var(--ed-text-3)', fontSize: '0.75rem' }}>
        Click any door, monster, chest, trader, villager, house, furniture, trap, piece, or tile on the blueprint to inspect and edit its properties.
      </div>
      <div className="ed-section-label" style={{ marginTop: 4 }}>Rooms on Map</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
        {usedRoomLetters(q).map((ch) => (
          <button
            key={ch}
            type="button"
            className="ed-chip"
            onClick={() => tools.onSelect({ kind: 'room', letter: ch })}
          >
            <span className="ed-swatch" style={{ background: THEME_CATALOG[q.themes[ch] ?? 'hall'].fill, borderColor: THEME_CATALOG[q.themes[ch] ?? 'hall'].stroke }} />
            <b>{ch}</b> {q.themes[ch] ?? 'hall'}
          </button>
        ))}
      </div>
    </div>
  );
}

export function TileCard({ q, x, y, tools }: Omit<CardProps, 'index' | 'edit'> & { x: number; y: number }) {
  const ch = q.map[y]?.[x] ?? '#';
  const isRoom = isRoomChar(ch);
  return (
    <div className="ed-card">
      <div className="ed-card-head">
        <span className="ed-card-title">Tile ({x}, {y})</span>
        <span className="ed-badge ed-badge-brass">{isRoom ? `Room ${ch}` : ch === ',' ? 'Path' : ch === '.' ? (isOpenAir(q.biome) ? 'Open ground' : 'Corridor') : 'Rock'}</span>
      </div>
      {isRoom && (
        <button type="button" className="ed-btn ed-btn-sm" onClick={() => tools.onSelect({ kind: 'room', letter: ch })}>
          Inspect Room {ch}
        </button>
      )}
    </div>
  );
}

export function RoomCard({ q, letter, edit, tools }: Omit<CardProps, 'index'> & { letter: string }) {
  const [renameTo, setRenameTo] = useState('');
  const theme = q.themes[letter] ?? 'hall';
  return (
    <div className="ed-card">
      <div className="ed-card-head">
        <span className="ed-card-title">Room {letter}</span>
        <span className="ed-badge ed-badge-brass">{THEME_CATALOG[theme].label}</span>
      </div>
      <label className="ed-field">
        <span className="ed-label">Theme</span>
        <select
          className="ed-select"
          value={theme}
          onChange={(e) => edit((q) => ({ ...q, themes: { ...q.themes, [letter]: e.target.value as Theme } }))}
        >
          {ALL_THEMES.map((t) => (
            <option key={t} value={t}>{THEME_CATALOG[t].label}</option>
          ))}
        </select>
      </label>
      {q.roomShapes && (
        <label className="ed-field">
          <span className="ed-label">Shape Metadata</span>
          <select
            className="ed-select"
            value={q.roomShapes[letter] ?? 'rect'}
            onChange={(e) =>
              edit((q) => ({ ...q, roomShapes: { ...q.roomShapes, [letter]: e.target.value as RoomShape } }))
            }
          >
            {ROOM_SHAPES.map((sh) => (
              <option key={sh} value={sh}>{ROOM_SHAPE_LABELS[sh]}</option>
            ))}
          </select>
        </label>
      )}
      <div className="ed-field-row" style={{ alignItems: 'end' }}>
        <label className="ed-field">
          <span className="ed-label">Rename Letter</span>
          <input
            className="ed-input ed-mono"
            maxLength={1}
            placeholder="e.g. D"
            value={renameTo}
            onChange={(e) => setRenameTo(e.target.value)}
          />
        </label>
        <button
          type="button"
          className="ed-btn"
          disabled={!renameTo || renameTo === letter}
          onClick={() => {
            if (renameRoomLetter(q, letter, renameTo) === q) return;
            edit((q) => renameRoomLetter(q, letter, renameTo));
            tools.onSelect({ kind: 'room', letter: renameTo });
            setRenameTo('');
          }}
        >
          Rename
        </button>
      </div>
    </div>
  );
}
