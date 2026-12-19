// Right tabbed Inspector dock: Inspect | Quest | Events | Scenario.

import { useState } from 'react';
import type {
  Biome,
  ConsumableId,
  EliteTrait,
  KeyColor,
  MonsterType,
  Objective,
  QuestDef,
  RoomShape,
  SidequestKind,
  Theme,
  TrapType,
  ValuableId,
} from '../../src/engine/types';
import {
  BIOME_CATALOG,
  CAPTIVES,
  CHEST_KINDS,
  CHEST_KIND_LABELS,
  CONSUMABLE_IDS,
  ELITE_TRAITS,
  FURNITURE_CATALOG,
  KEY_CATALOG,
  KEY_COLORS,
  MONSTER_CATALOG,
  MONSTER_TYPES,
  OBJECTIVE_CATALOG,
  PIECE_CATALOG,
  PROP_CATALOG,
  ROOM_SHAPES,
  ROOM_SHAPE_LABELS,
  SIDEQUEST_KINDS,
  SIDEQUEST_LABELS,
  SIDE_RELICS,
  THEME_CATALOG,
  TRAP_CATALOG,
  VALUABLES,
  consumableLabel,
} from '../core/catalog';
import { mapSize, pruneUnusedThemes, renameRoomLetter, resizeMap, shiftMap, usedRoomLetters } from '../core/grid';
import {
  addSidequest,
  addTrigger,
  removeSelection,
  removeSidequest,
  removeTrigger,
  removeTriggerSpawn,
  rotateFurniture,
  updateChest,
  updateDoor,
  updateFurniture,
  updateMonster,
  updatePiece,
  updateProp,
  updateSidequest,
  updateTrap,
  updateTrigger,
} from '../core/ops';
import { ALL_BIOMES, ALL_FURNITURE, ALL_THEMES, ALL_TRAPS, type LocaleText, type PartyPreset, type ScenarioChapter, type ScenarioPack, type Selection } from '../core/types';
import { fixFrenchTypography, hasFrenchTypographyIssue } from '../core/validate';
import { EdIcon } from './icons';

export type InspectorTab = 'inspect' | 'quest' | 'events' | 'scenario';

interface InspectorProps {
  pack: ScenarioPack;
  chapterIndex: number;
  chapter: ScenarioChapter;
  selection: Selection;
  tab: InspectorTab;
  onTab(t: InspectorTab): void;
  onUpdateQuest(next: QuestDef): void;
  onUpdateChapter(next: ScenarioChapter): void;
  onUpdatePack(next: ScenarioPack): void;
  onSelectChapter(idx: number): void;
  onAddChapter(): void;
  onDuplicateChapter(idx: number): void;
  onDeleteChapter(idx: number): void;
  onMoveChapter(idx: number, dir: -1 | 1): void;
  onSelect(sel: Selection): void;
  onPickTriggerSpawn(triggerId: string): void;
}

export function InspectorPanel(props: InspectorProps) {
  const { pack, chapterIndex, chapter, selection, tab } = props;
  const q = chapter.quest;
  const { w, h } = mapSize(q);
  const [resizeW, setResizeW] = useState(w);
  const [resizeH, setResizeH] = useState(h);
  const [anchor, setAnchor] = useState<'nw' | 'center' | 'se'>('nw');
  const [renameTo, setRenameTo] = useState('');
  const [newBossKey, setNewBossKey] = useState('');
  const [newMsgKey, setNewMsgKey] = useState('');

  const updateI18n = (fn: (i18n: ScenarioChapter['i18n']) => ScenarioChapter['i18n']) => {
    props.onUpdateChapter({ ...chapter, i18n: fn(chapter.i18n) });
  };

  const renderInspectTab = () => {
    if (selection.kind === 'none') {
      return (
        <div className="ed-card">
          <div className="ed-card-title">Nothing Selected</div>
          <div style={{ color: 'var(--ed-text-3)', fontSize: 12 }}>
            Click any door, monster, chest, furniture, trap, piece, or tile on the blueprint to inspect and edit its properties.
          </div>
          <div className="ed-section-label" style={{ marginTop: 4 }}>Rooms on Map</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {usedRoomLetters(q).map((ch) => (
              <button
                key={ch}
                type="button"
                className="ed-chip"
                onClick={() => props.onSelect({ kind: 'room', letter: ch })}
              >
                <span className="ed-swatch" style={{ background: THEME_CATALOG[q.themes[ch] ?? 'hall'].fill, borderColor: THEME_CATALOG[q.themes[ch] ?? 'hall'].stroke }} />
                <b>{ch}</b> {q.themes[ch] ?? 'hall'}
              </button>
            ))}
          </div>
        </div>
      );
    }

    if (selection.kind === 'tile') {
      const ch = q.map[selection.y]?.[selection.x] ?? '#';
      const isRoom = ch !== '#' && ch !== ' ' && ch !== '.';
      return (
        <div className="ed-card">
          <div className="ed-card-head">
            <span className="ed-card-title">Tile ({selection.x}, {selection.y})</span>
            <span className="ed-badge ed-badge-brass">{ch === '#' ? 'Rock' : ch === '.' ? 'Corridor' : `Room ${ch}`}</span>
          </div>
          {isRoom && (
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => props.onSelect({ kind: 'room', letter: ch })}>
              Inspect Room {ch}
            </button>
          )}
        </div>
      );
    }

    if (selection.kind === 'room') {
      const letter = selection.letter;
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
              onChange={(e) => props.onUpdateQuest({ ...q, themes: { ...q.themes, [letter]: e.target.value as Theme } })}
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
                  props.onUpdateQuest({
                    ...q,
                    roomShapes: { ...q.roomShapes, [letter]: e.target.value as RoomShape },
                  })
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
                const next = renameRoomLetter(q, letter, renameTo);
                if (next !== q) {
                  props.onUpdateQuest(next);
                  props.onSelect({ kind: 'room', letter: renameTo });
                  setRenameTo('');
                }
              }}
            >
              Rename
            </button>
          </div>
        </div>
      );
    }

    if (selection.kind === 'door') {
      const d = q.doors[selection.index];
      if (!d) return null;
      return (
        <div className="ed-card">
          <div className="ed-card-head">
            <span className="ed-card-title">Door d{selection.index + 1}</span>
            <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" onClick={() => { props.onUpdateQuest(removeSelection(q, selection)); props.onSelect({ kind: 'none' }); }}>
              <EdIcon name="trash" size={12} /> Delete
            </button>
          </div>
          <div className="ed-mono" style={{ color: 'var(--ed-text-3)', fontSize: 11 }}>
            Tile ({d.x}, {d.y}) · Facing {d.d}
          </div>
          <label className="ed-check">
            <span>Secret door</span>
            <input type="checkbox" checked={Boolean(d.secret)} onChange={(e) => props.onUpdateQuest(updateDoor(q, selection.index, { secret: e.target.checked || undefined }))} />
          </label>
          <label className="ed-check">
            <span>Illusory wall (Delve)</span>
            <input type="checkbox" checked={Boolean(d.illusory)} onChange={(e) => props.onUpdateQuest(updateDoor(q, selection.index, { illusory: e.target.checked || undefined, secret: e.target.checked ? true : d.secret }))} />
          </label>
          <label className="ed-check">
            <span>Portcullis (lever-driven)</span>
            <input type="checkbox" checked={Boolean(d.portcullis)} onChange={(e) => props.onUpdateQuest(updateDoor(q, selection.index, { portcullis: e.target.checked || undefined }))} />
          </label>
          <label className="ed-check">
            <span>Stuck (bash to open)</span>
            <input type="checkbox" checked={Boolean(d.stuck)} onChange={(e) => props.onUpdateQuest(updateDoor(q, selection.index, { stuck: e.target.checked || undefined }))} />
          </label>
          <label className="ed-check">
            <span>Rune-sealed (switch)</span>
            <input type="checkbox" checked={Boolean(d.rune)} onChange={(e) => props.onUpdateQuest(updateDoor(q, selection.index, { rune: e.target.checked || undefined }))} />
          </label>
          <label className="ed-field">
            <span className="ed-label">Lock Key Color</span>
            <select
              className="ed-select"
              value={d.lock ?? ''}
              onChange={(e) => props.onUpdateQuest(updateDoor(q, selection.index, { lock: e.target.value ? (e.target.value as KeyColor) : undefined }))}
            >
              <option value="">(unlocked)</option>
              {KEY_COLORS.map((k) => <option key={k} value={k}>{KEY_CATALOG[k].label}</option>)}
            </select>
          </label>
          <div className="ed-field-row">
            <label className="ed-field">
              <span className="ed-label">Toughness</span>
              <input
                className="ed-input ed-mono"
                type="number"
                min={1}
                placeholder="default"
                value={d.toughness ?? ''}
                onChange={(e) => props.onUpdateQuest(updateDoor(q, selection.index, { toughness: e.target.value ? Math.max(1, Number(e.target.value)) : undefined }))}
              />
            </label>
            <label className="ed-field">
              <span className="ed-label">Secret Hint</span>
              <select
                className="ed-select"
                value={d.hint ?? ''}
                onChange={(e) => props.onUpdateQuest(updateDoor(q, selection.index, { hint: e.target.value ? (e.target.value as 'draught' | 'cracks') : undefined }))}
              >
                <option value="">(none)</option>
                <option value="draught">Draught</option>
                <option value="cracks">Cracks</option>
              </select>
            </label>
          </div>
        </div>
      );
    }

    if (selection.kind === 'monster') {
      const m = q.monsters[selection.index];
      if (!m) return null;
      const meta = MONSTER_CATALOG[m.type];
      return (
        <div className="ed-card">
          <div className="ed-card-head">
            <span className="ed-card-title">{meta.label}</span>
            <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" onClick={() => { props.onUpdateQuest(removeSelection(q, selection)); props.onSelect({ kind: 'none' }); }}>
              <EdIcon name="trash" size={12} /> Delete
            </button>
          </div>
          <label className="ed-field">
            <span className="ed-label">Monster Type</span>
            <select
              className="ed-select"
              value={m.type}
              onChange={(e) => props.onUpdateQuest(updateMonster(q, selection.index, { type: e.target.value as MonsterType }))}
            >
              {MONSTER_TYPES.map((id) => (
                <option key={id} value={id}>{MONSTER_CATALOG[id].label}{MONSTER_CATALOG[id].deep ? ' (Delve)' : ''}</option>
              ))}
            </select>
          </label>
          <div className="ed-field-row">
            <label className="ed-field">
              <span className="ed-label">Unique ID</span>
              <input className="ed-input ed-mono" value={m.id ?? ''} placeholder="auto" onChange={(e) => props.onUpdateQuest(updateMonster(q, selection.index, { id: e.target.value || undefined }))} />
            </label>
            <label className="ed-field">
              <span className="ed-label">Name Key</span>
              <input className="ed-input ed-mono" value={m.name ?? ''} placeholder="boss.foo" onChange={(e) => props.onUpdateQuest(updateMonster(q, selection.index, { name: e.target.value || undefined }))} />
            </label>
          </div>
          <div className="ed-field-row-3">
            <label className="ed-field">
              <span className="ed-label">Body ({meta.stats.body})</span>
              <input className="ed-input ed-mono" type="number" min={1} value={m.body ?? ''} placeholder="def" onChange={(e) => props.onUpdateQuest(updateMonster(q, selection.index, { body: e.target.value ? Number(e.target.value) : undefined }))} />
            </label>
            <label className="ed-field">
              <span className="ed-label">Atk ({meta.stats.atk})</span>
              <input className="ed-input ed-mono" type="number" min={1} value={m.atk ?? ''} placeholder="def" onChange={(e) => props.onUpdateQuest(updateMonster(q, selection.index, { atk: e.target.value ? Number(e.target.value) : undefined }))} />
            </label>
            <label className="ed-field">
              <span className="ed-label">Def ({meta.stats.def})</span>
              <input className="ed-input ed-mono" type="number" min={0} value={m.def ?? ''} placeholder="def" onChange={(e) => props.onUpdateQuest(updateMonster(q, selection.index, { def: e.target.value ? Number(e.target.value) : undefined }))} />
            </label>
          </div>
          <label className="ed-check">
            <span>Boss monster</span>
            <input type="checkbox" checked={Boolean(m.boss)} onChange={(e) => props.onUpdateQuest(updateMonster(q, selection.index, { boss: e.target.checked || undefined }))} />
          </label>
          {m.boss && (
            <label className="ed-field">
              <span className="ed-label">Phase 2 Trigger HP</span>
              <input className="ed-input ed-mono" type="number" min={1} value={m.phase2At ?? ''} placeholder="e.g. 3" onChange={(e) => props.onUpdateQuest(updateMonster(q, selection.index, { phase2At: e.target.value ? Number(e.target.value) : undefined }))} />
            </label>
          )}
          <label className="ed-field">
            <span className="ed-label">Carries Key</span>
            <select className="ed-select" value={m.key ?? ''} onChange={(e) => props.onUpdateQuest(updateMonster(q, selection.index, { key: e.target.value ? (e.target.value as KeyColor) : undefined }))}>
              <option value="">(none)</option>
              {KEY_COLORS.map((k) => <option key={k} value={k}>{KEY_CATALOG[k].label}</option>)}
            </select>
          </label>
        </div>
      );
    }

    if (selection.kind === 'chest') {
      const c = q.chests[selection.index];
      if (!c) return null;
      const items = c.items ?? [];
      const toggleItem = (id: ConsumableId) => {
        const next = items.includes(id) ? items.filter((x) => x !== id) : [...items, id];
        props.onUpdateQuest(updateChest(q, selection.index, { items: next }));
      };
      return (
        <div className="ed-card">
          <div className="ed-card-head">
            <span className="ed-card-title">Chest ({c.x}, {c.y})</span>
            <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" onClick={() => { props.onUpdateQuest(removeSelection(q, selection)); props.onSelect({ kind: 'none' }); }}>
              <EdIcon name="trash" size={12} /> Delete
            </button>
          </div>
          <div className="ed-field-row">
            <label className="ed-field">
              <span className="ed-label">Gold</span>
              <input className="ed-input ed-mono" type="number" min={0} value={c.gold} onChange={(e) => props.onUpdateQuest(updateChest(q, selection.index, { gold: Math.max(0, Number(e.target.value) || 0) }))} />
            </label>
            <label className="ed-field">
              <span className="ed-label">Trap Dmg</span>
              <input className="ed-input ed-mono" type="number" min={0} value={c.trap ?? 0} onChange={(e) => props.onUpdateQuest(updateChest(q, selection.index, { trap: Number(e.target.value) || undefined }))} />
            </label>
          </div>
          <div className="ed-field-row">
            <label className="ed-field">
              <span className="ed-label">Relic ID</span>
              <input className="ed-input ed-mono" value={c.relic ?? ''} placeholder="e.g. ember_crown" onChange={(e) => props.onUpdateQuest(updateChest(q, selection.index, { relic: e.target.value || undefined }))} />
            </label>
            <label className="ed-field">
              <span className="ed-label">Contains Key</span>
              <select className="ed-select" value={c.key ?? ''} onChange={(e) => props.onUpdateQuest(updateChest(q, selection.index, { key: e.target.value ? (e.target.value as KeyColor) : undefined }))}>
                <option value="">(none)</option>
                {KEY_COLORS.map((k) => <option key={k} value={k}>{KEY_CATALOG[k].label}</option>)}
              </select>
            </label>
          </div>
          <label className="ed-field">
            <span className="ed-label">Delve Kind</span>
            <select className="ed-select" value={c.kind ?? ''} onChange={(e) => props.onUpdateQuest(updateChest(q, selection.index, { kind: e.target.value ? (e.target.value as typeof CHEST_KINDS[number]) : undefined }))}>
              <option value="">Standard Quest Chest</option>
              {CHEST_KINDS.map((k) => <option key={k} value={k}>{CHEST_KIND_LABELS[k]}</option>)}
            </select>
          </label>
          {c.kind && (
            <label className="ed-field">
              <span className="ed-label">Valuables (Delve)</span>
              <div className="ed-chip-grid">
                {VALUABLES.map((v) => {
                  const has = (c.valuables ?? []).includes(v);
                  return (
                    <button
                      key={v}
                      type="button"
                      className={`ed-chip ${has ? 'is-on' : ''}`}
                      onClick={() => {
                        const list = c.valuables ?? [];
                        const next: ValuableId[] = has ? list.filter((x) => x !== v) : [...list, v];
                        props.onUpdateQuest(updateChest(q, selection.index, { valuables: next }));
                      }}
                    >
                      <img src={`/items/${v}.webp`} alt="" width={16} height={16} style={{ borderRadius: 2 }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{v.replace('_', ' ')}</span>
                    </button>
                  );
                })}
              </div>
            </label>
          )}
          <div>
            <div className="ed-section-label">Consumables</div>
            <div className="ed-chip-grid">
              {CONSUMABLE_IDS.map((id) => (
                <button key={id} type="button" className={`ed-chip ${items.includes(id) ? 'is-on' : ''}`} onClick={() => toggleItem(id)}>
                  <img src={`/items/${id}.webp`} alt="" width={16} height={16} style={{ borderRadius: 2 }} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{consumableLabel(id)}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      );
    }

    if (selection.kind === 'furniture') {
      const f = q.furniture[selection.index];
      if (!f) return null;
      return (
        <div className="ed-card">
          <div className="ed-card-head">
            <span className="ed-card-title">{FURNITURE_CATALOG[f.type].label} (f{selection.index})</span>
            <div style={{ display: 'flex', gap: 4 }}>
              <button type="button" className="ed-btn ed-btn-sm" onClick={() => props.onUpdateQuest(rotateFurniture(q, selection.index))}>
                <EdIcon name="rotate" size={12} />
              </button>
              <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" onClick={() => { props.onUpdateQuest(removeSelection(q, selection)); props.onSelect({ kind: 'none' }); }}>
                <EdIcon name="trash" size={12} />
              </button>
            </div>
          </div>
          <label className="ed-field">
            <span className="ed-label">Furniture Type</span>
            <select className="ed-select" value={f.type} onChange={(e) => props.onUpdateQuest(updateFurniture(q, selection.index, { type: e.target.value as typeof ALL_FURNITURE[number] }))}>
              {ALL_FURNITURE.map((id) => <option key={id} value={id}>{FURNITURE_CATALOG[id].label}</option>)}
            </select>
          </label>
          <div className="ed-field-row-3">
            <label className="ed-field">
              <span className="ed-label">W</span>
              <input className="ed-input ed-mono" type="number" min={1} max={6} value={f.w ?? 1} onChange={(e) => props.onUpdateQuest(updateFurniture(q, selection.index, { w: Math.max(1, Number(e.target.value) || 1) }))} />
            </label>
            <label className="ed-field">
              <span className="ed-label">H</span>
              <input className="ed-input ed-mono" type="number" min={1} max={6} value={f.h ?? 1} onChange={(e) => props.onUpdateQuest(updateFurniture(q, selection.index, { h: Math.max(1, Number(e.target.value) || 1) }))} />
            </label>
            <label className="ed-field">
              <span className="ed-label">Rot</span>
              <select className="ed-select" value={f.rot ?? 0} onChange={(e) => props.onUpdateQuest(updateFurniture(q, selection.index, { rot: Number(e.target.value) as 0 | 1 | 2 | 3 }))}>
                <option value={0}>0°</option>
                <option value={1}>90°</option>
                <option value={2}>180°</option>
                <option value={3}>270°</option>
              </select>
            </label>
          </div>
        </div>
      );
    }

    if (selection.kind === 'trap') {
      const t = q.traps[selection.index];
      if (!t) return null;
      return (
        <div className="ed-card">
          <div className="ed-card-head">
            <span className="ed-card-title">{TRAP_CATALOG[t.type].label}</span>
            <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" onClick={() => { props.onUpdateQuest(removeSelection(q, selection)); props.onSelect({ kind: 'none' }); }}>
              <EdIcon name="trash" size={12} /> Delete
            </button>
          </div>
          <label className="ed-field">
            <span className="ed-label">Type</span>
            <select className="ed-select" value={t.type} onChange={(e) => props.onUpdateQuest(updateTrap(q, selection.index, { type: e.target.value as TrapType }))}>
              {ALL_TRAPS.map((id) => <option key={id} value={id}>{TRAP_CATALOG[id].label}</option>)}
            </select>
          </label>
        </div>
      );
    }

    if (selection.kind === 'prop') {
      const p = q.props?.[selection.index];
      if (!p) return null;
      return (
        <div className="ed-card">
          <div className="ed-card-head">
            <span className="ed-card-title">{PROP_CATALOG[p.type].label}</span>
            <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" onClick={() => { props.onUpdateQuest(removeSelection(q, selection)); props.onSelect({ kind: 'none' }); }}>
              <EdIcon name="trash" size={12} /> Delete
            </button>
          </div>
          <label className="ed-field">
            <span className="ed-label">ID</span>
            <input className="ed-input ed-mono" value={p.id} onChange={(e) => props.onUpdateQuest(updateProp(q, selection.index, { id: e.target.value }))} />
          </label>
          <label className="ed-field">
            <span className="ed-label">Type</span>
            <select className="ed-select" value={p.type} onChange={(e) => props.onUpdateQuest(updateProp(q, selection.index, { type: e.target.value as typeof p.type }))}>
              <option value="ward_altar">Ward Altar</option>
              <option value="shrine">Shrine</option>
            </select>
          </label>
        </div>
      );
    }

    if (selection.kind === 'piece') {
      const p = q.pieces?.[selection.index];
      if (!p) return null;
      return (
        <div className="ed-card">
          <div className="ed-card-head">
            <span className="ed-card-title">{PIECE_CATALOG[p.type].label} (s{selection.index + 1})</span>
            <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" onClick={() => { props.onUpdateQuest(removeSelection(q, selection)); props.onSelect({ kind: 'none' }); }}>
              <EdIcon name="trash" size={12} /> Delete
            </button>
          </div>
          {(p.type === 'lever' || p.type === 'runestone' || p.type === 'sconce') && (
            <label className="ed-field">
              <span className="ed-label">Linked Door</span>
              <select className="ed-select" value={p.door ?? ''} onChange={(e) => props.onUpdateQuest(updatePiece(q, selection.index, { door: e.target.value || undefined }))}>
                <option value="">(none)</option>
                {q.doors.map((d, i) => (
                  <option key={i} value={`d${i + 1}`}>
                    d{i + 1} · ({d.x},{d.y} {d.d}){d.portcullis ? ' [portcullis]' : d.rune ? ' [rune]' : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
          {p.type === 'sconce' && (
            <label className="ed-check">
              <span>Hidden switch</span>
              <input type="checkbox" checked={Boolean(p.hidden)} onChange={(e) => props.onUpdateQuest(updatePiece(q, selection.index, { hidden: e.target.checked || undefined }))} />
            </label>
          )}
          {p.type === 'bridge' && (
            <div style={{ fontSize: 11.5, color: 'var(--ed-text-2)' }}>
              Spanning {(p.tiles ?? [[p.x, p.y]]).length} tile(s): {(p.tiles ?? [[p.x, p.y]]).map(([x, y]) => `(${x},${y})`).join(', ')}
            </div>
          )}
        </div>
      );
    }

    if (selection.kind === 'key') {
      const k = q.keys?.[selection.index];
      if (!k) return null;
      return (
        <div className="ed-card">
          <div className="ed-card-head">
            <span className="ed-card-title">{KEY_CATALOG[k.key].label}</span>
            <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" onClick={() => { props.onUpdateQuest(removeSelection(q, selection)); props.onSelect({ kind: 'none' }); }}>
              <EdIcon name="trash" size={12} /> Delete
            </button>
          </div>
          <div className="ed-mono" style={{ color: 'var(--ed-text-3)', fontSize: 11 }}>({k.x}, {k.y})</div>
        </div>
      );
    }

    if (selection.kind === 'start') {
      const st = q.start[selection.index];
      return (
        <div className="ed-card">
          <div className="ed-card-title">Hero Start #{selection.index + 1}</div>
          <div className="ed-mono" style={{ color: 'var(--ed-text-2)' }}>
            Position: {st ? `(${st[0]}, ${st[1]})` : 'unset'}
          </div>
        </div>
      );
    }

    if (selection.kind === 'exit') {
      return (
        <div className="ed-card">
          <div className="ed-card-head">
            <span className="ed-card-title">Exit Stair</span>
            <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" onClick={() => { props.onUpdateQuest({ ...q, exit: undefined }); props.onSelect({ kind: 'none' }); }}>
              Remove
            </button>
          </div>
          <div className="ed-mono" style={{ color: 'var(--ed-text-2)' }}>{q.exit ? `(${q.exit[0]}, ${q.exit[1]})` : 'none'}</div>
        </div>
      );
    }

    if (selection.kind === 'companion') {
      return (
        <div className="ed-card">
          <div className="ed-card-head">
            <span className="ed-card-title">Companion / Prisoner</span>
            <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" onClick={() => { props.onUpdateQuest({ ...q, companion: undefined }); props.onSelect({ kind: 'none' }); }}>
              Remove
            </button>
          </div>
          <div className="ed-mono" style={{ color: 'var(--ed-text-2)' }}>{q.companion ? `(${q.companion.x}, ${q.companion.y})` : 'none'}</div>
        </div>
      );
    }

    return null;
  };

  const renderQuestTab = () => {
    const obj = q.objective;
    const setObjectiveKind = (kind: Objective['kind']) => {
      switch (kind) {
        case 'escape':
          props.onUpdateQuest({ ...q, objective: { kind: 'escape' } });
          break;
        case 'rescue':
          props.onUpdateQuest({ ...q, objective: { kind: 'rescue' } });
          break;
        case 'seal':
          props.onUpdateQuest({ ...q, objective: { kind: 'seal' } });
          break;
        case 'retrieve':
          props.onUpdateQuest({ ...q, objective: { kind: 'retrieve', relic: q.chests.find((c) => c.relic)?.relic ?? 'custom_relic' } });
          break;
        case 'slay':
        case 'slayEscape':
          props.onUpdateQuest({ ...q, objective: { kind, target: q.monsters.find((m) => m.id)?.id ?? 'boss' } });
          break;
      }
    };

    return (
      <>
        <div className="ed-card">
          <div className="ed-card-title">Quest Identity</div>
          <div className="ed-field-row">
            <label className="ed-field">
              <span className="ed-label">Quest ID</span>
              <input className="ed-input ed-mono" value={q.id} onChange={(e) => props.onUpdateQuest({ ...q, id: e.target.value.replace(/[^a-zA-Z0-9_-]/g, '_') })} />
            </label>
            <label className="ed-field">
              <span className="ed-label">Order (0-9)</span>
              <input className="ed-input ed-mono" type="number" min={0} max={99} value={q.order} onChange={(e) => props.onUpdateQuest({ ...q, order: Math.max(0, Number(e.target.value) || 0) })} />
            </label>
          </div>
          <div className="ed-field-row">
            <label className="ed-field">
              <span className="ed-label">Reward Gold</span>
              <input className="ed-input ed-mono" type="number" min={0} step={25} value={q.reward} onChange={(e) => props.onUpdateQuest({ ...q, reward: Math.max(0, Number(e.target.value) || 0) })} />
            </label>
            <label className="ed-field">
              <span className="ed-label">Wanderer</span>
              <select className="ed-select" value={q.wanderer} onChange={(e) => props.onUpdateQuest({ ...q, wanderer: e.target.value as MonsterType })}>
                {MONSTER_TYPES.map((m) => <option key={m} value={m}>{MONSTER_CATALOG[m].label}</option>)}
              </select>
            </label>
          </div>
          <label className="ed-check">
            <span>Tutorial Coach Hints</span>
            <input type="checkbox" checked={Boolean(q.tutorial)} onChange={(e) => props.onUpdateQuest({ ...q, tutorial: e.target.checked || undefined })} />
          </label>
        </div>

        <div className="ed-card">
          <div className="ed-card-title">Biome Setting</div>
          <div className="ed-chip-grid">
            {ALL_BIOMES.map((bid) => {
              const b = BIOME_CATALOG[bid];
              return (
                <button
                  key={bid}
                  type="button"
                  className={`ed-chip ${q.biome === bid ? 'is-on' : ''}`}
                  title={b.summary}
                  onClick={() => props.onUpdateQuest({ ...q, biome: bid as Biome })}
                >
                  <span className="ed-swatch" style={{ background: b.stone, borderColor: b.accent }} />
                  {b.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="ed-card">
          <div className="ed-card-title">Objective</div>
          <label className="ed-field">
            <span className="ed-label">Goal Type</span>
            <select className="ed-select" value={obj.kind} onChange={(e) => setObjectiveKind(e.target.value as Objective['kind'])}>
              {(Object.keys(OBJECTIVE_CATALOG) as Array<Objective['kind']>).map((k) => (
                <option key={k} value={k}>{OBJECTIVE_CATALOG[k].label}</option>
              ))}
            </select>
          </label>
          <div style={{ fontSize: 11, color: 'var(--ed-text-3)' }}>{OBJECTIVE_CATALOG[obj.kind].desc}</div>
          {(obj.kind === 'slay' || obj.kind === 'slayEscape') && (
            <label className="ed-field">
              <span className="ed-label">Target Monster ID</span>
              <input className="ed-input ed-mono" value={obj.target} onChange={(e) => props.onUpdateQuest({ ...q, objective: { kind: obj.kind, target: e.target.value } })} />
            </label>
          )}
          {obj.kind === 'retrieve' && (
            <label className="ed-field">
              <span className="ed-label">Relic ID</span>
              <input className="ed-input ed-mono" value={obj.relic} onChange={(e) => props.onUpdateQuest({ ...q, objective: { kind: 'retrieve', relic: e.target.value } })} />
            </label>
          )}
        </div>

        <div className="ed-card">
          <div className="ed-card-title">Map Geometry ({w}×{h})</div>
          <div className="ed-field-row-3">
            <label className="ed-field">
              <span className="ed-label">Width</span>
              <input className="ed-input ed-mono" type="number" min={8} max={128} value={resizeW} onChange={(e) => setResizeW(Number(e.target.value))} />
            </label>
            <label className="ed-field">
              <span className="ed-label">Height</span>
              <input className="ed-input ed-mono" type="number" min={6} max={128} value={resizeH} onChange={(e) => setResizeH(Number(e.target.value))} />
            </label>
            <label className="ed-field">
              <span className="ed-label">Anchor</span>
              <select className="ed-select" value={anchor} onChange={(e) => setAnchor(e.target.value as 'nw' | 'center' | 'se')}>
                <option value="nw">NW</option>
                <option value="center">Center</option>
                <option value="se">SE</option>
              </select>
            </label>
          </div>
          <button type="button" className="ed-btn ed-btn-sm" onClick={() => props.onUpdateQuest(resizeMap(q, resizeW, resizeH, { anchor }))}>
            Apply Resize
          </button>
          <div className="ed-section-label" style={{ marginTop: 4 }}>Shift Map</div>
          <div style={{ display: 'flex', gap: 4 }}>
            <button type="button" className="ed-btn ed-btn-sm" style={{ flex: 1 }} onClick={() => props.onUpdateQuest(shiftMap(q, -1, 0))}>←</button>
            <button type="button" className="ed-btn ed-btn-sm" style={{ flex: 1 }} onClick={() => props.onUpdateQuest(shiftMap(q, 0, -1))}>↑</button>
            <button type="button" className="ed-btn ed-btn-sm" style={{ flex: 1 }} onClick={() => props.onUpdateQuest(shiftMap(q, 0, 1))}>↓</button>
            <button type="button" className="ed-btn ed-btn-sm" style={{ flex: 1 }} onClick={() => props.onUpdateQuest(shiftMap(q, 1, 0))}>→</button>
          </div>
          <button type="button" className="ed-btn ed-btn-sm" onClick={() => props.onUpdateQuest(pruneUnusedThemes(q))}>
            Prune Unused Themes
          </button>
        </div>
      </>
    );
  };

  const renderEventsTab = () => (
    <>
      <div className="ed-card">
        <div className="ed-card-head">
          <span className="ed-card-title">Triggers ({q.triggers?.length ?? 0})</span>
          <button type="button" className="ed-btn ed-btn-sm" onClick={() => props.onUpdateQuest(addTrigger(q).quest)}>
            <EdIcon name="plus" size={12} /> Add
          </button>
        </div>
        {(q.triggers ?? []).map((tr, ti) => (
          <div key={tr.id + ti} style={{ padding: 8, borderRadius: 6, background: '#12100e', border: '1px solid var(--ed-line)', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input className="ed-input ed-mono" value={tr.id} onChange={(e) => props.onUpdateQuest(updateTrigger(q, ti, { id: e.target.value }))} />
              <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" onClick={() => props.onUpdateQuest(removeTrigger(q, ti))}>
                <EdIcon name="trash" size={12} />
              </button>
            </div>
            <div className="ed-field-row">
              <select
                className="ed-select"
                value={tr.when.kind}
                onChange={(e) => {
                  const k = e.target.value as 'round' | 'sealed' | 'every';
                  const when = k === 'round' ? { kind: 'round' as const, n: 4 } : k === 'sealed' ? { kind: 'sealed' as const, count: 1 } : { kind: 'every' as const, n: 3, from: 4 };
                  props.onUpdateQuest(updateTrigger(q, ti, { when }));
                }}
              >
                <option value="round">At round</option>
                <option value="sealed">Altars sealed</option>
                <option value="every">Every N rounds</option>
              </select>
              {tr.when.kind === 'round' && (
                <input className="ed-input ed-mono" type="number" min={2} value={tr.when.n} onChange={(e) => props.onUpdateQuest(updateTrigger(q, ti, { when: { kind: 'round', n: Math.max(2, Number(e.target.value) || 2) } }))} />
              )}
              {tr.when.kind === 'sealed' && (
                <input className="ed-input ed-mono" type="number" min={1} value={tr.when.count} onChange={(e) => props.onUpdateQuest(updateTrigger(q, ti, { when: { kind: 'sealed', count: Math.max(1, Number(e.target.value) || 1) } }))} />
              )}
              {tr.when.kind === 'every' && (
                <input className="ed-input ed-mono" type="number" min={1} value={tr.when.n} onChange={(e) => props.onUpdateQuest(updateTrigger(q, ti, { when: { ...tr.when, kind: 'every', n: Math.max(1, Number(e.target.value) || 1) } }))} />
              )}
            </div>
            {tr.when.kind === 'every' && (
              <label className="ed-field">
                <span className="ed-label">Start from round (≥ 2)</span>
                <input className="ed-input ed-mono" type="number" min={2} value={tr.when.from ?? tr.when.n} onChange={(e) => props.onUpdateQuest(updateTrigger(q, ti, { when: { kind: 'every', n: tr.when.kind === 'every' ? tr.when.n : 3, from: Math.max(2, Number(e.target.value) || 2) } }))} />
              </label>
            )}
            <label className="ed-field">
              <span className="ed-label">Message Key</span>
              <input className="ed-input ed-mono" value={tr.message ?? ''} placeholder="msg.wave1" onChange={(e) => props.onUpdateQuest(updateTrigger(q, ti, { message: e.target.value || undefined }))} />
            </label>
            <label className="ed-check">
              <span>Rising water flood</span>
              <input
                type="checkbox"
                checked={Boolean(tr.flood)}
                onChange={(e) => props.onUpdateQuest(updateTrigger(q, ti, { flood: e.target.checked ? { spread: 4, chill: 1 } : undefined }))}
              />
            </label>
            {tr.flood && (
              <div className="ed-field-row">
                <label className="ed-field">
                  <span className="ed-label">Spread</span>
                  <input className="ed-input ed-mono" type="number" min={1} value={tr.flood.spread} onChange={(e) => props.onUpdateQuest(updateTrigger(q, ti, { flood: { ...tr.flood!, spread: Math.max(1, Number(e.target.value) || 1) } }))} />
                </label>
                <label className="ed-field">
                  <span className="ed-label">Chill Dmg</span>
                  <input className="ed-input ed-mono" type="number" min={0} value={tr.flood.chill ?? 0} onChange={(e) => props.onUpdateQuest(updateTrigger(q, ti, { flood: { ...tr.flood!, chill: Math.max(0, Number(e.target.value) || 0) } }))} />
                </label>
              </div>
            )}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                <span className="ed-label">Spawns ({tr.spawn.length})</span>
                <button type="button" className="ed-btn ed-btn-sm" onClick={() => props.onPickTriggerSpawn(tr.id)}>
                  + Pick on Map
                </button>
              </div>
              {tr.spawn.map((sp, si) => (
                <div key={si} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11, padding: '2px 0' }}>
                  <span>{MONSTER_CATALOG[sp.type].label} ({sp.x},{sp.y})</span>
                  <button type="button" className="ed-btn ed-btn-ghost ed-btn-sm" onClick={() => props.onUpdateQuest(removeTriggerSpawn(q, ti, si))}>
                    <EdIcon name="close" size={11} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="ed-card">
        <div className="ed-card-head">
          <span className="ed-card-title">Side Quests ({q.sidequests?.length ?? 0})</span>
          <select
            className="ed-select"
            style={{ width: 120, minHeight: 24, fontSize: 11 }}
            value=""
            onChange={(e) => {
              if (!e.target.value) return;
              props.onUpdateQuest(addSidequest(q, e.target.value as SidequestKind).quest);
            }}
          >
            <option value="">+ Add…</option>
            {SIDEQUEST_KINDS.map((k) => <option key={k} value={k}>{SIDEQUEST_LABELS[k]}</option>)}
          </select>
        </div>
        {(q.sidequests ?? []).map((sq, si) => (
          <div key={sq.id} style={{ padding: 8, borderRadius: 6, background: '#12100e', border: '1px solid var(--ed-line)', display: 'flex', flexDirection: 'column', gap: 5 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span className="ed-badge ed-badge-info">{sq.id} · {sq.kind}</span>
              <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" onClick={() => props.onUpdateQuest(removeSidequest(q, si))}>
                <EdIcon name="trash" size={12} />
              </button>
            </div>
            <div className="ed-field-row">
              <label className="ed-field">
                <span className="ed-label">Gold</span>
                <input className="ed-input ed-mono" type="number" min={0} value={sq.gold} onChange={(e) => props.onUpdateQuest(updateSidequest(q, si, { gold: Number(e.target.value) || 0 }))} />
              </label>
              <label className="ed-field">
                <span className="ed-label">Coords (x,y)</span>
                <div className="ed-mono" style={{ padding: '5px 0', color: 'var(--ed-text-2)' }}>({sq.x}, {sq.y})</div>
              </label>
            </div>
            {sq.kind === 'rescue' && (
              <select className="ed-select" value={sq.captive ?? ''} onChange={(e) => props.onUpdateQuest(updateSidequest(q, si, { captive: e.target.value || undefined }))}>
                <option value="">(captive)</option>
                {CAPTIVES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            )}
            {sq.kind === 'relic' && (
              <select className="ed-select" value={sq.relic ?? ''} onChange={(e) => props.onUpdateQuest(updateSidequest(q, si, { relic: e.target.value || undefined }))}>
                <option value="">(relic)</option>
                {SIDE_RELICS.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            )}
            {sq.kind === 'champion' && (
              <div className="ed-field-row">
                <input className="ed-input ed-mono" placeholder="target id" value={sq.target ?? ''} onChange={(e) => props.onUpdateQuest(updateSidequest(q, si, { target: e.target.value || undefined }))} />
                <select className="ed-select" value={sq.trait ?? ''} onChange={(e) => props.onUpdateQuest(updateSidequest(q, si, { trait: e.target.value ? (e.target.value as EliteTrait) : undefined }))}>
                  <option value="">(trait)</option>
                  {ELITE_TRAITS.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  );

  const renderLocalePair = (label: string, val: LocaleText, onChange: (v: LocaleText) => void, multiline = false) => {
    const frBad = hasFrenchTypographyIssue(val.fr);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span className="ed-label">{label}</span>
          {frBad && (
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => onChange({ ...val, fr: fixFrenchTypography(val.fr) })}>
              Fix FR
            </button>
          )}
        </div>
        {multiline ? (
          <>
            <textarea className="ed-textarea" placeholder="English…" value={val.en} onChange={(e) => onChange({ ...val, en: e.target.value })} />
            <textarea className="ed-textarea" placeholder="Français…" value={val.fr} onChange={(e) => onChange({ ...val, fr: e.target.value })} />
          </>
        ) : (
          <>
            <input className="ed-input" placeholder="English…" value={val.en} onChange={(e) => onChange({ ...val, en: e.target.value })} />
            <input className="ed-input" placeholder="Français…" value={val.fr} onChange={(e) => onChange({ ...val, fr: e.target.value })} />
          </>
        )}
      </div>
    );
  };

  const renderScenarioTab = () => (
    <>
      <div className="ed-card">
        <div className="ed-card-title">Scenario Pack</div>
        <label className="ed-field">
          <span className="ed-label">Pack Title (EN)</span>
          <input className="ed-input" value={pack.title.en} onChange={(e) => props.onUpdatePack({ ...pack, title: { ...pack.title, en: e.target.value } })} />
        </label>
        <div className="ed-field-row">
          <label className="ed-field">
            <span className="ed-label">Author</span>
            <input className="ed-input" value={pack.author} placeholder="Your name" onChange={(e) => props.onUpdatePack({ ...pack, author: e.target.value })} />
          </label>
          <label className="ed-field">
            <span className="ed-label">Default Party</span>
            <select className="ed-select" value={pack.partyPreset} onChange={(e) => props.onUpdatePack({ ...pack, partyPreset: e.target.value as PartyPreset })}>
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
          <button type="button" className="ed-btn ed-btn-sm" onClick={props.onAddChapter}>
            <EdIcon name="plus" size={12} /> Add
          </button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {pack.chapters.map((ch, idx) => (
            <div
              key={ch.quest.id + idx}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                padding: '5px 6px',
                borderRadius: 6,
                border: `1px solid ${idx === chapterIndex ? 'var(--ed-accent)' : 'var(--ed-line)'}`,
                background: idx === chapterIndex ? 'var(--ed-accent-soft)' : '#12100e',
                cursor: 'pointer',
              }}
              onClick={() => props.onSelectChapter(idx)}
            >
              <span className="ed-mono" style={{ color: 'var(--ed-brass)', fontSize: 10.5 }}>#{idx + 1}</span>
              <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 11.5 }}>
                {ch.i18n.title.en || ch.quest.id}
              </span>
              <button type="button" className="ed-btn ed-btn-ghost ed-btn-sm ed-btn-icon" disabled={idx === 0} onClick={(e) => { e.stopPropagation(); props.onMoveChapter(idx, -1); }}>
                <EdIcon name="up" size={11} />
              </button>
              <button type="button" className="ed-btn ed-btn-ghost ed-btn-sm ed-btn-icon" disabled={idx === pack.chapters.length - 1} onClick={(e) => { e.stopPropagation(); props.onMoveChapter(idx, 1); }}>
                <EdIcon name="down" size={11} />
              </button>
              <button type="button" className="ed-btn ed-btn-ghost ed-btn-sm ed-btn-icon" title="Duplicate chapter" onClick={(e) => { e.stopPropagation(); props.onDuplicateChapter(idx); }}>
                <EdIcon name="copy" size={11} />
              </button>
              <button type="button" className="ed-btn ed-btn-ghost ed-btn-sm ed-btn-icon" disabled={pack.chapters.length <= 1} title="Delete chapter" onClick={(e) => { e.stopPropagation(); props.onDeleteChapter(idx); }}>
                <EdIcon name="trash" size={11} />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="ed-card">
        <div className="ed-card-title">Chapter Story (EN / FR)</div>
        {renderLocalePair('Title', chapter.i18n.title, (title) => updateI18n((i) => ({ ...i, title })))}
        {renderLocalePair('Briefing', chapter.i18n.brief, (brief) => updateI18n((i) => ({ ...i, brief })), true)}
        {renderLocalePair('Objective Goal', chapter.i18n.goal, (goal) => updateI18n((i) => ({ ...i, goal })))}
      </div>

      <div className="ed-card">
        <div className="ed-card-title">Named Bosses & Messages</div>
        <div className="ed-field-row" style={{ alignItems: 'end' }}>
          <input className="ed-input ed-mono" placeholder="boss.warden" value={newBossKey} onChange={(e) => setNewBossKey(e.target.value)} />
          <button
            type="button"
            className="ed-btn ed-btn-sm"
            onClick={() => {
              const k = newBossKey.trim();
              if (!k) return;
              updateI18n((i) => ({ ...i, bosses: { ...i.bosses, [k]: { en: '', fr: '' } } }));
              setNewBossKey('');
            }}
          >
            + Boss Key
          </button>
        </div>
        {Object.entries(chapter.i18n.bosses).map(([k, v]) => (
          <div key={k}>{renderLocalePair(k, v, (nv) => updateI18n((i) => ({ ...i, bosses: { ...i.bosses, [k]: nv } })))}</div>
        ))}
        <div className="ed-field-row" style={{ alignItems: 'end', marginTop: 4 }}>
          <input className="ed-input ed-mono" placeholder="msg.ambush" value={newMsgKey} onChange={(e) => setNewMsgKey(e.target.value)} />
          <button
            type="button"
            className="ed-btn ed-btn-sm"
            onClick={() => {
              const k = newMsgKey.trim();
              if (!k) return;
              updateI18n((i) => ({ ...i, messages: { ...i.messages, [k]: { en: '', fr: '' } } }));
              setNewMsgKey('');
            }}
          >
            + Msg Key
          </button>
        </div>
        {Object.entries(chapter.i18n.messages).map(([k, v]) => (
          <div key={k}>{renderLocalePair(k, v, (nv) => updateI18n((i) => ({ ...i, messages: { ...i.messages, [k]: nv } })))}</div>
        ))}
      </div>
    </>
  );

  return (
    <aside className="ed-right" aria-label="Inspector">
      <div className="ed-tabs" role="tablist">
        {(['inspect', 'quest', 'events', 'scenario'] as InspectorTab[]).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            className={`ed-tab ${tab === t ? 'is-active' : ''}`}
            onClick={() => props.onTab(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="ed-inspector-scroll">
        {tab === 'inspect' && renderInspectTab()}
        {tab === 'quest' && renderQuestTab()}
        {tab === 'events' && renderEventsTab()}
        {tab === 'scenario' && renderScenarioTab()}
      </div>
    </aside>
  );
}
