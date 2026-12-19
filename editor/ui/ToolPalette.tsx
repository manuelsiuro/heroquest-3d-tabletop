// Left vertical tool rail + contextual sub-palette for the active tool.

import { useState } from 'react';
import {
  ALL_FURNITURE,
  ALL_PROPS,
  ALL_THEMES,
  ALL_TRAPS,
  PAINTABLE_TERRAINS,
  type Selection,
  type ToolId,
  type ToolOptions,
} from '../core/types';
import {
  CHEST_KINDS,
  CHEST_KIND_LABELS,
  DOOR_PRESET_CATALOG,
  FURNITURE_CATALOG,
  KEY_CATALOG,
  KEY_COLORS,
  MONSTER_CATALOG,
  MONSTER_TYPES,
  PIECE_CATALOG,
  PIECE_TYPES,
  PROP_CATALOG,
  ROOM_SHAPES,
  ROOM_SHAPE_LABELS,
  TERRAIN_CATALOG,
  THEME_CATALOG,
  TRAP_CATALOG,
} from '../core/catalog';
import { nextFreeRoomLetter, usedRoomLetters } from '../core/grid';
import type { QuestDef } from '../../src/engine/types';
import type { Quality } from '../../src/render/types';
import { resolvePreviewSpec, resolveSelectionPreviewSpec } from '../runtime/previewCatalog';
import { EdIcon, type EdIconName } from './icons';
import { ModelPreview3D } from './ModelPreview3D';

const TOOLS: Array<{ id: ToolId; icon: EdIconName; label: string; key: string; sepAfter?: boolean }> = [
  { id: 'select', icon: 'select', label: 'Select / Move', key: 'V' },
  { id: 'paint', icon: 'paint', label: 'Paint Tiles', key: 'B' },
  { id: 'rect', icon: 'rect', label: 'Rectangle Fill', key: 'R' },
  { id: 'shape', icon: 'shape', label: 'Stamp Room Shape', key: 'S' },
  { id: 'fill', icon: 'fill', label: 'Flood Fill', key: 'G' },
  { id: 'erase', icon: 'erase', label: 'Erase', key: 'E' },
  { id: 'eyedropper', icon: 'eyedropper', label: 'Eyedropper', key: 'I', sepAfter: true },
  { id: 'door', icon: 'door', label: 'Door', key: 'D' },
  { id: 'monster', icon: 'monster', label: 'Monster', key: 'M' },
  { id: 'chest', icon: 'chest', label: 'Chest', key: 'C' },
  { id: 'furniture', icon: 'furniture', label: 'Furniture', key: 'F' },
  { id: 'trap', icon: 'trap', label: 'Trap', key: 'T' },
  { id: 'prop', icon: 'prop', label: 'Altar / Shrine', key: 'P' },
  { id: 'terrain', icon: 'terrain', label: 'Terrain', key: 'O' },
  { id: 'piece', icon: 'piece', label: 'Room Piece', key: 'W' },
  { id: 'key', icon: 'key', label: 'Floor Key', key: 'K', sepAfter: true },
  { id: 'start', icon: 'start', label: 'Hero Start', key: '1-4' },
  { id: 'exit', icon: 'exit', label: 'Exit Stair', key: 'X' },
  { id: 'companion', icon: 'companion', label: 'Companion', key: 'N' },
  { id: 'triggerSpawn', icon: 'trigger', label: 'Trigger Spawn', key: 'U' },
];

interface ToolPaletteProps {
  quest: QuestDef;
  selection: Selection | null;
  tool: ToolId;
  opts: ToolOptions;
  quality: Quality;
  cacheEpoch: number;
  hidePreview?: boolean;
  onTool(t: ToolId): void;
  onOpts(patch: Partial<ToolOptions>): void;
  onNewBridge?(): void;
}

export function ToolPalette({ quest, selection, tool, opts, quality, cacheEpoch, hidePreview, onTool, onOpts, onNewBridge }: ToolPaletteProps) {
  const [showDeep, setShowDeep] = useState(true);
  const [monSearch, setMonSearch] = useState('');
  const [furnSearch, setFurnSearch] = useState('');
  const usedLetters = usedRoomLetters(quest);
  const activeToolMeta = TOOLS.find((t) => t.id === tool)!;
  const previewSpec = hidePreview
    ? null
    : tool === 'select'
      ? resolveSelectionPreviewSpec(quest, selection)
      : resolvePreviewSpec(tool, opts, quest.biome);

  return (
    <aside className="ed-left" aria-label="Editor tools">
      {/* Vertical Icon Rail */}
      <div className="ed-rail">
        {TOOLS.map((t) => (
          <div key={t.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <button
              type="button"
              className={`ed-rail-btn ${tool === t.id ? 'is-active' : ''}`}
              title={`${t.label} (${t.key})`}
              aria-label={t.label}
              aria-pressed={tool === t.id}
              onClick={() => onTool(t.id)}
            >
              <EdIcon name={t.icon} size={15} />
            </button>
            {t.sepAfter && <div className="ed-rail-sep" />}
          </div>
        ))}
      </div>

      {/* Contextual Sub-palette */}
      <div className="ed-subpalette">
        <div className="ed-subpalette-head">
          <span className="ed-subpalette-title">{activeToolMeta.label}</span>
          <span className="ed-mono" style={{ fontSize: 10, color: 'var(--ed-text-3)' }}>
            {activeToolMeta.key}
          </span>
        </div>
        {previewSpec && (
          <ModelPreview3D
            spec={previewSpec}
            opts={opts}
            quality={quality}
            cacheEpoch={cacheEpoch}
            onOpts={onOpts}
          />
        )}
        <div className="ed-subpalette-body">
          {(tool === 'paint' || tool === 'rect' || tool === 'fill') && (
            <>
              <div>
                <div className="ed-section-label">Target</div>
                <div className="ed-segmented" style={{ width: '100%' }}>
                  {(['room', 'corridor', 'rock'] as const).map((pt) => (
                    <button
                      key={pt}
                      type="button"
                      style={{ flex: 1 }}
                      className={opts.paintTarget === pt ? 'is-active' : ''}
                      onClick={() => onOpts({ paintTarget: pt })}
                    >
                      {pt === 'room' ? 'Room' : pt === 'corridor' ? 'Hall' : 'Rock'}
                    </button>
                  ))}
                </div>
              </div>

              {tool === 'paint' && (
                <div>
                  <div className="ed-section-label">Brush Size</div>
                  <div className="ed-segmented" style={{ width: '100%' }}>
                    {([1, 2, 3] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        style={{ flex: 1 }}
                        className={opts.brushSize === sz ? 'is-active' : ''}
                        onClick={() => onOpts({ brushSize: sz })}
                      >
                        {sz}×{sz}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {opts.paintTarget === 'room' && (
                <>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                      <span className="ed-section-label" style={{ margin: 0 }}>Room Letter</span>
                      <button
                        type="button"
                        className="ed-btn ed-btn-sm"
                        onClick={() => onOpts({ roomLetter: nextFreeRoomLetter(quest) })}
                      >
                        + New
                      </button>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
                      {usedLetters.map((ch) => (
                        <button
                          key={ch}
                          type="button"
                          className={`ed-chip ${opts.roomLetter === ch ? 'is-on' : ''}`}
                          style={{ padding: '3px 7px', fontFamily: 'var(--ed-mono)', fontWeight: 700 }}
                          onClick={() => onOpts({ roomLetter: ch, roomTheme: quest.themes[ch] ?? opts.roomTheme })}
                        >
                          {ch}
                        </button>
                      ))}
                      {!usedLetters.includes(opts.roomLetter) && (
                        <span className="ed-chip is-on" style={{ padding: '3px 7px', fontFamily: 'var(--ed-mono)', fontWeight: 700 }}>
                          {opts.roomLetter}*
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="ed-section-label">Theme</div>
                    <div className="ed-chip-grid">
                      {ALL_THEMES.map((th) => {
                        const meta = THEME_CATALOG[th];
                        return (
                          <button
                            key={th}
                            type="button"
                            className={`ed-chip ${opts.roomTheme === th ? 'is-on' : ''}`}
                            onClick={() => onOpts({ roomTheme: th })}
                          >
                            <span className="ed-swatch" style={{ background: meta.fill, borderColor: meta.stroke }} />
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{meta.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </>
          )}

          {tool === 'shape' && (
            <>
              <div>
                <div className="ed-section-label">Room Shape</div>
                <div className="ed-chip-grid">
                  {ROOM_SHAPES.map((sh) => (
                    <button
                      key={sh}
                      type="button"
                      className={`ed-chip ${opts.shape === sh ? 'is-on' : ''}`}
                      onClick={() => onOpts({ shape: sh })}
                    >
                      {ROOM_SHAPE_LABELS[sh]}
                    </button>
                  ))}
                </div>
              </div>
              <div className="ed-field-row">
                <label className="ed-field">
                  <span className="ed-label">Width ({opts.shapeW})</span>
                  <input
                    type="range"
                    min={3}
                    max={15}
                    value={opts.shapeW}
                    onChange={(e) => onOpts({ shapeW: Number(e.target.value) })}
                  />
                </label>
                <label className="ed-field">
                  <span className="ed-label">Height ({opts.shapeH})</span>
                  <input
                    type="range"
                    min={3}
                    max={15}
                    value={opts.shapeH}
                    onChange={(e) => onOpts({ shapeH: Number(e.target.value) })}
                  />
                </label>
              </div>
              <div className="ed-field-row">
                <button
                  type="button"
                  className="ed-btn ed-btn-sm"
                  onClick={() => onOpts({ roomLetter: nextFreeRoomLetter(quest) })}
                >
                  New Room ({opts.roomLetter})
                </button>
                <button
                  type="button"
                  className="ed-btn ed-btn-sm"
                  onClick={() => onOpts({ shapeVariant: (opts.shapeVariant + 1) % 4 })}
                >
                  Variant {opts.shapeVariant + 1}
                </button>
              </div>
              <div className="ed-chip-grid">
                {ALL_THEMES.map((th) => {
                  const meta = THEME_CATALOG[th];
                  return (
                    <button
                      key={th}
                      type="button"
                      className={`ed-chip ${opts.roomTheme === th ? 'is-on' : ''}`}
                      style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                      onClick={() => onOpts({ roomTheme: th })}
                    >
                      <span className="ed-swatch" style={{ background: meta.fill, borderColor: meta.stroke }} />
                      {meta.label}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {tool === 'door' && (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {(Object.keys(DOOR_PRESET_CATALOG) as Array<keyof typeof DOOR_PRESET_CATALOG>).map((preset) => {
                  const meta = DOOR_PRESET_CATALOG[preset];
                  return (
                    <button
                      key={preset}
                      type="button"
                      className={`ed-palette-card ${opts.doorPreset === preset ? 'is-on' : ''}`}
                      onClick={() => onOpts({ doorPreset: preset })}
                    >
                      <span className="ed-palette-token" style={{ background: meta.color }}>
                        D
                      </span>
                      <span style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600 }}>{meta.label}</div>
                        <div className="ed-palette-card-meta">{meta.desc}</div>
                      </span>
                    </button>
                  );
                })}
              </div>
              {opts.doorPreset === 'locked' && (
                <div>
                  <div className="ed-section-label">Key Color</div>
                  <div className="ed-chip-grid ed-chip-grid-3">
                    {KEY_COLORS.map((kc) => (
                      <button
                        key={kc}
                        type="button"
                        className={`ed-chip ${opts.doorLock === kc ? 'is-on' : ''}`}
                        onClick={() => onOpts({ doorLock: kc })}
                      >
                        <span className="ed-swatch" style={{ background: KEY_CATALOG[kc].color }} />
                        {kc}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div style={{ fontSize: 11, color: 'var(--ed-text-3)' }}>
                Click an edge between two different regions to place/toggle a door.
              </div>
            </>
          )}

          {tool === 'monster' && (
            <>
              <input
                type="search"
                className="ed-input"
                placeholder="Filter monsters…"
                aria-label="Filter monsters"
                value={monSearch}
                onChange={(e) => setMonSearch(e.target.value)}
                style={{ minHeight: 26, fontSize: 11 }}
              />
              <label className="ed-check">
                <span>Boss flag</span>
                <input
                  type="checkbox"
                  checked={opts.monsterBoss}
                  onChange={(e) => onOpts({ monsterBoss: e.target.checked })}
                />
              </label>
              <label className="ed-field">
                <span className="ed-label">Drops Key (optional)</span>
                <select
                  className="ed-select"
                  value={opts.monsterKey ?? ''}
                  onChange={(e) => onOpts({ monsterKey: e.target.value ? (e.target.value as ToolOptions['keyColor']) : undefined })}
                >
                  <option value="">None</option>
                  {KEY_COLORS.map((kc) => (
                    <option key={kc} value={kc}>{KEY_CATALOG[kc].label}</option>
                  ))}
                </select>
              </label>
              <label className="ed-check">
                <span>Show Deep Vaults foes</span>
                <input type="checkbox" checked={showDeep} onChange={(e) => setShowDeep(e.target.checked)} />
              </label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {MONSTER_TYPES.filter((id) => {
                  const m = MONSTER_CATALOG[id];
                  if (!showDeep && m.deep) return false;
                  const q = monSearch.trim().toLowerCase();
                  return !q || m.label.toLowerCase().includes(q) || id.toLowerCase().includes(q);
                }).map((id) => {
                  const m = MONSTER_CATALOG[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`ed-palette-card ${opts.monsterType === id ? 'is-on' : ''}`}
                      onClick={() => onOpts({ monsterType: id })}
                    >
                      <span className="ed-palette-token" style={{ background: m.color, borderRadius: '50%' }}>
                        {m.short}
                      </span>
                      <span style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>
                          {m.label}
                          {m.deep && <span className="ed-badge ed-badge-info" style={{ height: 14, fontSize: 9, padding: '0 4px' }}>D</span>}
                        </div>
                        <div className="ed-palette-card-meta">
                          HP {m.stats.body} · A{m.stats.atk} · D{m.stats.def}
                          {m.stats.ranged ? ` · R${m.stats.ranged.range}` : ''}
                        </div>
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {tool === 'chest' && (
            <>
              <label className="ed-field">
                <span className="ed-label">Gold</span>
                <input
                  className="ed-input ed-mono"
                  type="number"
                  min={0}
                  step={10}
                  value={opts.chestGold}
                  onChange={(e) => onOpts({ chestGold: Math.max(0, Number(e.target.value) || 0) })}
                />
              </label>
              <label className="ed-field">
                <span className="ed-label">Kind (Delve optional)</span>
                <select
                  className="ed-select"
                  value={opts.chestKind ?? ''}
                  onChange={(e) => onOpts({ chestKind: e.target.value ? (e.target.value as ToolOptions['chestKind']) : undefined })}
                >
                  <option value="">Standard Quest Chest</option>
                  {CHEST_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {CHEST_KIND_LABELS[k]}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}

          {tool === 'furniture' && (
            <>
              <div className="ed-field-row-3">
                <label className="ed-field">
                  <span className="ed-label">W</span>
                  <input
                    className="ed-input ed-mono"
                    type="number"
                    min={1}
                    max={4}
                    value={opts.furnitureW}
                    onChange={(e) => onOpts({ furnitureW: Math.max(1, Math.min(4, Number(e.target.value) || 1)) })}
                  />
                </label>
                <label className="ed-field">
                  <span className="ed-label">H</span>
                  <input
                    className="ed-input ed-mono"
                    type="number"
                    min={1}
                    max={4}
                    value={opts.furnitureH}
                    onChange={(e) => onOpts({ furnitureH: Math.max(1, Math.min(4, Number(e.target.value) || 1)) })}
                  />
                </label>
                <div className="ed-field">
                  <span className="ed-label">Rot (Q)</span>
                  <button
                    type="button"
                    className="ed-btn"
                    style={{ height: 28 }}
                    onClick={() =>
                      onOpts({
                        furnitureW: opts.furnitureH,
                        furnitureH: opts.furnitureW,
                        furnitureRot: ((opts.furnitureRot + 1) % 4) as 0 | 1 | 2 | 3,
                      })
                    }
                  >
                    <EdIcon name="rotate" size={12} /> {opts.furnitureRot * 90}°
                  </button>
                </div>
              </div>
              <input
                type="search"
                className="ed-input"
                placeholder="Filter furniture…"
                aria-label="Filter furniture"
                value={furnSearch}
                onChange={(e) => setFurnSearch(e.target.value)}
                style={{ minHeight: 26, fontSize: 11 }}
              />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {ALL_FURNITURE.filter((fid) => {
                  const q = furnSearch.trim().toLowerCase();
                  return !q || FURNITURE_CATALOG[fid].label.toLowerCase().includes(q) || fid.toLowerCase().includes(q);
                }).map((fid) => {
                  const f = FURNITURE_CATALOG[fid];
                  return (
                    <button
                      key={fid}
                      type="button"
                      className={`ed-palette-card ${opts.furnitureType === fid ? 'is-on' : ''}`}
                      onClick={() =>
                        onOpts({
                          furnitureType: fid,
                          furnitureW: f.defaultW,
                          furnitureH: f.defaultH,
                          furnitureRot: 0,
                        })
                      }
                    >
                      <span className="ed-palette-token" style={{ background: f.color }}>
                        {f.short}
                      </span>
                      <span style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600 }}>{f.label}</div>
                        <div className="ed-palette-card-meta">
                          {f.defaultW}×{f.defaultH}
                          {f.deep ? ' · Delve' : ''}
                        </div>
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {tool === 'trap' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {ALL_TRAPS.map((id) => {
                const t = TRAP_CATALOG[id];
                return (
                  <button
                    key={id}
                    type="button"
                    className={`ed-palette-card ${opts.trapType === id ? 'is-on' : ''}`}
                    onClick={() => onOpts({ trapType: id })}
                  >
                    <span className="ed-palette-token" style={{ background: t.color }}>
                      {t.short}
                    </span>
                    <span style={{ fontWeight: 600 }}>{t.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {tool === 'prop' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {ALL_PROPS.map((id) => {
                const p = PROP_CATALOG[id];
                return (
                  <button
                    key={id}
                    type="button"
                    className={`ed-palette-card ${opts.propType === id ? 'is-on' : ''}`}
                    onClick={() => onOpts({ propType: id })}
                  >
                    <span className="ed-palette-token" style={{ background: p.color }}>
                      {p.short}
                    </span>
                    <span style={{ fontWeight: 600 }}>{p.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {tool === 'terrain' && (
            <>
              <div>
                <div className="ed-section-label">Brush Size</div>
                <div className="ed-segmented" style={{ width: '100%' }}>
                  {([1, 2, 3] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      style={{ flex: 1 }}
                      className={opts.brushSize === sz ? 'is-active' : ''}
                      onClick={() => onOpts({ brushSize: sz })}
                    >
                      {sz}×{sz}
                    </button>
                  ))}
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {PAINTABLE_TERRAINS.map((id) => {
                  const t = TERRAIN_CATALOG[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`ed-palette-card ${opts.terrainType === id ? 'is-on' : ''}`}
                      onClick={() => onOpts({ terrainType: id })}
                    >
                      <span className="ed-palette-token" style={{ background: t.stroke }}>
                        {t.short}
                      </span>
                      <span style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600 }}>{t.label}</div>
                        <div className="ed-palette-card-meta">{t.desc}</div>
                      </span>
                    </button>
                  );
                })}
              </div>
              <div style={{ fontSize: 11, color: 'var(--ed-text-3)' }}>Right-click to clear terrain on a tile.</div>
            </>
          )}

          {tool === 'piece' && (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {PIECE_TYPES.map((id) => {
                  const p = PIECE_CATALOG[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`ed-palette-card ${opts.pieceType === id ? 'is-on' : ''}`}
                      onClick={() => onOpts({ pieceType: id })}
                    >
                      <span className="ed-palette-token" style={{ background: p.color }}>
                        {p.short}
                      </span>
                      <span style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600 }}>{p.label}</div>
                        <div className="ed-palette-card-meta">{p.desc}</div>
                      </span>
                    </button>
                  );
                })}
              </div>
              {(opts.pieceType === 'lever' || opts.pieceType === 'runestone' || opts.pieceType === 'sconce') && (
                <>
                  <label className="ed-field">
                    <span className="ed-label">Link Door ID</span>
                    <select
                      className="ed-select"
                      value={opts.pieceDoor}
                      onChange={(e) => onOpts({ pieceDoor: e.target.value })}
                    >
                      <option value="">(select door)</option>
                      {quest.doors.map((d, i) => (
                        <option key={i} value={`d${i + 1}`}>
                          d{i + 1} · ({d.x},{d.y} {d.d})
                          {d.portcullis ? ' [portcullis]' : d.rune ? ' [rune]' : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                  {opts.pieceType === 'sconce' && (
                    <label className="ed-check">
                      <span>Hidden sconce</span>
                      <input
                        type="checkbox"
                        checked={Boolean(opts.pieceHidden)}
                        onChange={(e) => onOpts({ pieceHidden: e.target.checked })}
                      />
                    </label>
                  )}
                </>
              )}
              {opts.pieceType === 'bridge' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--ed-text-3)' }}>
                  <div>Select a bridge and click tiles to add/remove spans.</div>
                  {onNewBridge && (
                    <button type="button" className="ed-btn ed-btn-sm" onClick={onNewBridge}>
                      <EdIcon name="plus" size={11} /> Start New Bridge
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          {tool === 'key' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {KEY_COLORS.map((kc) => (
                <button
                  key={kc}
                  type="button"
                  className={`ed-palette-card ${opts.keyColor === kc ? 'is-on' : ''}`}
                  onClick={() => onOpts({ keyColor: kc })}
                >
                  <span className="ed-palette-token" style={{ background: KEY_CATALOG[kc].color }}>
                    K
                  </span>
                  <span style={{ fontWeight: 600 }}>{KEY_CATALOG[kc].label}</span>
                </button>
              ))}
            </div>
          )}

          {tool === 'start' && (
            <div>
              <div className="ed-section-label">Hero Start Slot</div>
              <div className="ed-chip-grid">
                {(['Sellsword (1)', 'Runesmith (2)', 'Ranger (3)', 'Arcanist (4)'] as const).map((label, i) => (
                  <button
                    key={label}
                    type="button"
                    className={`ed-chip ${opts.startIndex === i ? 'is-on' : ''}`}
                    onClick={() => onOpts({ startIndex: i as 0 | 1 | 2 | 3 })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {tool === 'triggerSpawn' && (
            <>
              <label className="ed-field">
                <span className="ed-label">Target Trigger</span>
                <select
                  className="ed-select"
                  value={opts.activeTriggerId ?? ''}
                  onChange={(e) => onOpts({ activeTriggerId: e.target.value || null })}
                >
                  <option value="">(choose trigger)</option>
                  {(quest.triggers ?? []).map((tr) => (
                    <option key={tr.id} value={tr.id}>
                      {tr.id}
                    </option>
                  ))}
                </select>
              </label>
              <label className="ed-field">
                <span className="ed-label">Spawn Monster</span>
                <select
                  className="ed-select"
                  value={opts.monsterType}
                  onChange={(e) => onOpts({ monsterType: e.target.value as ToolOptions['monsterType'] })}
                >
                  {MONSTER_TYPES.map((m) => (
                    <option key={m} value={m}>
                      {MONSTER_CATALOG[m].label}
                    </option>
                  ))}
                </select>
              </label>
              {!(quest.triggers?.length) && (
                <div style={{ fontSize: 11, color: 'var(--ed-warn)' }}>Add a trigger in the Events tab first.</div>
              )}
            </>
          )}

          {tool === 'select' && (
            <div style={{ fontSize: 11.5, color: 'var(--ed-text-2)', lineHeight: 1.5 }}>
              <div>• Click any tile, door, monster, or object to inspect it.</div>
              <div>• Drag entities to reposition them.</div>
              <div>• Shift+Click a room to edit its theme/shape.</div>
              <div>• Space+Drag or Middle-drag to pan.</div>
              <div>• Right-click erases on that tile.</div>
            </div>
          )}

          {(tool === 'erase' || tool === 'eyedropper' || tool === 'exit' || tool === 'companion') && (
            <div style={{ fontSize: 11.5, color: 'var(--ed-text-2)', lineHeight: 1.5 }}>
              {tool === 'erase' && 'Click or drag across tiles to remove entities, furniture, traps, or terrain.'}
              {tool === 'eyedropper' && 'Click any tile or object (or Alt+Click anytime) to sample its type, theme, or preset.'}
              {tool === 'exit' && 'Click a floor tile to place or move the exit stair. Clicking it again removes it.'}
              {tool === 'companion' && 'Click a floor tile to place or move the quest companion / prisoner. Clicking it again removes it.'}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
