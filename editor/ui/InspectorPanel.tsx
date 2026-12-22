// Right tabbed Inspector dock: Inspect | Quest | Events | Cast | Scenario.

import { useEffect, useState, type ReactNode } from 'react';
import { MAX_DEPTH, questDepth } from '../../src/content/depth';
import { TRADERS } from '../../src/content/traders';
import {
  type Biome,
  type ConsumableId,
  type EliteTrait,
  type KeyColor,
  type Objective,
  type QuestDef,
  type RoomShape,
  type SidequestKind,
  type Theme,
  type TrapType,
  type ValuableId,
} from '../../src/engine/types';
import {
  BIOME_CATALOG,
  CAPTIVES,
  CHEST_KINDS,
  CHEST_KIND_LABELS,
  CONSUMABLE_IDS,
  ELITE_TRAITS,
  FIND_CATALOG,
  FURNITURE_CATALOG,
  HABITAT_LABELS,
  HABITAT_MIN_KINDS,
  KEY_CATALOG,
  KEY_COLORS,
  MONSTER_CATALOG,
  OBJECTIVE_CATALOG,
  PIECE_CATALOG,
  PROP_CATALOG,
  ROOM_SHAPES,
  ROOM_SHAPE_LABELS,
  SIDEQUEST_KINDS,
  SIDEQUEST_LABELS,
  SIDE_RELICS,
  THEME_CATALOG,
  TRADER_CATALOG,
  TRADER_IDS,
  TRAP_CATALOG,
  VALUABLES,
  consumableLabel,
  goodsLabel,
  habitatFits,
  traderDeals,
} from '../core/catalog';
import { autoCropMap, mapSize, pruneUnusedThemes, renameRoomLetter, resizeMap, shiftMap, usedRoomLetters } from '../core/grid';
import {
  addSidequest,
  addTrigger,
  isStoryFoe,
  moveChest,
  moveFurniture,
  moveKey,
  moveMonster,
  movePiece,
  moveProp,
  moveSidequest,
  moveTrader,
  moveTrap,
  removeSelection,
  removeSidequest,
  removeTrigger,
  removeTriggerSpawn,
  rotateFurniture,
  setCompanionTile,
  setExitTile,
  toggleHabitat,
  updateChest,
  updateDoor,
  updateFurniture,
  updateKey,
  updateMonster,
  updatePiece,
  updateProp,
  updateQuestSettings,
  updateSidequest,
  updateTrader,
  updateTrap,
  updateTrigger,
} from '../core/ops';
import {
  ALL_BIOMES,
  ALL_FURNITURE,
  ALL_THEMES,
  ALL_TRAPS,
  type LocaleText,
  type PartyPreset,
  type ScenarioChapter,
  type ScenarioPack,
  type Selection,
} from '../core/types';
import { fixFrenchTypography, hasFrenchTypographyIssue } from '../core/validate';
import { EdIcon } from './icons';
import { FindPicker, FindRow, MonsterSelect } from './Pickers';

export type InspectorTab = 'inspect' | 'quest' | 'events' | 'cast' | 'scenario';

interface InspectorProps {
  pack: ScenarioPack;
  chapterIndex: number;
  chapter: ScenarioChapter;
  selection: Selection;
  tab: InspectorTab;
  castPanel: ReactNode;
  onTab(t: InspectorTab): void;
  onUpdateQuest(next: QuestDef, coalesceKey?: string): void;
  onUpdateChapter(next: ScenarioChapter, coalesceKey?: string): void;
  onUpdatePack(next: ScenarioPack, coalesceKey?: string): void;
  onSelectChapter(idx: number): void;
  onAddChapter(): void;
  onDuplicateChapter(idx: number): void;
  onDeleteChapter(idx: number): void;
  onMoveChapter(idx: number, dir: -1 | 1): void;
  onSelect(sel: Selection): void;
  onDuplicateSelection?(): void;
  onPickTriggerSpawn(triggerId: string): void;
  onStartPickDoor?(onPicked: (doorId: string) => void): void;
  onStartPickTile?(onPicked: (x: number, y: number) => void): void;
  onFocusTile?(x: number, y: number): void;
}

function countOutOfBounds(q: QuestDef, dx: number, dy: number, newW: number, newH: number): number {
  const ok = (x: number, y: number) => x + dx >= 0 && y + dy >= 0 && x + dx < newW && y + dy < newH;
  let lost = 0;
  for (const m of q.monsters) if (!ok(m.x, m.y)) lost++;
  for (const c of q.chests) if (!ok(c.x, c.y)) lost++;
  for (const t of q.traders ?? []) if (!ok(t.x, t.y)) lost++;
  for (const f of q.furniture) if (!ok(f.x, f.y)) lost++;
  for (const t of q.traps) if (!ok(t.x, t.y)) lost++;
  for (const p of q.props ?? []) if (!ok(p.x, p.y)) lost++;
  for (const k of q.keys ?? []) if (!ok(k.x, k.y)) lost++;
  for (const d of q.doors) if (!ok(d.x, d.y)) lost++;
  if (q.exit && !ok(q.exit[0], q.exit[1])) lost++;
  if (q.companion && !ok(q.companion.x, q.companion.y)) lost++;
  return lost;
}

export function InspectorPanel(props: InspectorProps) {
  const { pack, chapterIndex, chapter, selection, tab } = props;
  const q = chapter.quest;
  const { w, h } = mapSize(q);
  const [resizeW, setResizeW] = useState(w);
  const [resizeH, setResizeH] = useState(h);
  const [anchor, setAnchor] = useState<'nw' | 'center' | 'se'>('nw');
  const [pendingResize, setPendingResize] = useState<{ label: string; next: QuestDef; lost: number } | null>(null);
  const [renameTo, setRenameTo] = useState('');
  const [findPicker, setFindPicker] = useState<'chest' | 'prize' | null>(null);
  const [newBossKey, setNewBossKey] = useState('');
  const [newRelicKey, setNewRelicKey] = useState('');
  const [newMsgKey, setNewMsgKey] = useState('');
  const [newCaptiveKey, setNewCaptiveKey] = useState('');
  const [newChampKey, setNewChampKey] = useState('');

  // Sync resize inputs whenever chapter dimensions change externally
  useEffect(() => {
    setResizeW(w);
    setResizeH(h);
    setPendingResize(null);
  }, [w, h, chapterIndex]);

  useEffect(() => setFindPicker(null), [selection, tab]);

  const updateI18n = (fn: (i18n: ScenarioChapter['i18n']) => ScenarioChapter['i18n'], ck?: string) => {
    props.onUpdateChapter({ ...chapter, i18n: fn(chapter.i18n) }, ck);
  };

  const renderCoordRow = (x: number, y: number, onMove: (nx: number, ny: number) => void) => (
    <div className="ed-field-row">
      <label className="ed-field">
        <span className="ed-label">X</span>
        <input
          className="ed-input ed-mono"
          type="number"
          min={0}
          max={Math.max(0, w - 1)}
          value={x}
          onChange={(e) => onMove(Math.max(0, Math.min(w - 1, Number(e.target.value) || 0)), y)}
        />
      </label>
      <label className="ed-field">
        <span className="ed-label">Y</span>
        <input
          className="ed-input ed-mono"
          type="number"
          min={0}
          max={Math.max(0, h - 1)}
          value={y}
          onChange={(e) => onMove(x, Math.max(0, Math.min(h - 1, Number(e.target.value) || 0)))}
        />
      </label>
    </div>
  );

  const renderItemCounter = (items: ConsumableId[], onChange: (next: ConsumableId[]) => void) => {
    const counts = new Map<ConsumableId, number>();
    for (const id of items) counts.set(id, (counts.get(id) ?? 0) + 1);
    const add = (id: ConsumableId) => onChange([...items, id]);
    const removeOne = (id: ConsumableId) => {
      const idx = items.lastIndexOf(id);
      if (idx < 0) return;
      const next = items.slice();
      next.splice(idx, 1);
      onChange(next);
    };
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div className="ed-chip-grid">
          {CONSUMABLE_IDS.map((id) => {
            const cnt = counts.get(id) ?? 0;
            return (
              <div
                key={id}
                className={`ed-chip ${cnt > 0 ? 'is-on' : ''}`}
                style={{ justifyContent: 'space-between', padding: '2px 5px', gap: 4 }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 4, minWidth: 0, overflow: 'hidden' }}>
                  <img src={`/items/${id}.webp`} alt="" width={14} height={14} style={{ borderRadius: 2, flexShrink: 0 }} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 10.5 }}>
                    {consumableLabel(id)}
                  </span>
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 2, flexShrink: 0 }}>
                  {cnt > 0 && (
                    <button
                      type="button"
                      className="ed-btn ed-btn-ghost ed-btn-sm"
                      style={{ height: 16, width: 16, padding: 0, fontSize: 11 }}
                      aria-label={`Remove one ${consumableLabel(id)}`}
                      onClick={() => removeOne(id)}
                    >
                      −
                    </button>
                  )}
                  {cnt > 0 && <b className="ed-mono" style={{ fontSize: 10, minWidth: 10, textAlign: 'center' }}>{cnt}</b>}
                  <button
                    type="button"
                    className="ed-btn ed-btn-ghost ed-btn-sm"
                    style={{ height: 16, width: 16, padding: 0, fontSize: 11 }}
                    aria-label={`Add one ${consumableLabel(id)}`}
                    onClick={() => add(id)}
                  >
                    +
                  </button>
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderInspectTab = () => {
    if (selection.kind === 'none') {
      return (
        <div className="ed-card">
          <div className="ed-card-title">Nothing Selected</div>
          <div style={{ color: 'var(--ed-text-3)', fontSize: 12 }}>
            Click any door, monster, chest, trader, furniture, trap, piece, or tile on the blueprint to inspect and edit its properties.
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
      const doorId = `d${selection.index + 1}`;
      const linkedPieces = (q.pieces ?? [])
        .map((p, i) => ({ p, i }))
        .filter(({ p }) => p.door === doorId);
      const keyHolders = d.lock
        ? [
            ...(q.keys ?? []).map((k, i) => ({ label: `Floor ${k.key} key (${k.x},${k.y})`, sel: { kind: 'key' as const, index: i }, tile: [k.x, k.y] as [number, number] })).filter((_, i) => (q.keys ?? [])[i].key === d.lock),
            ...q.chests.map((c, i) => ({ c, i })).filter(({ c }) => c.key === d.lock).map(({ c, i }) => ({ label: `Chest (${c.x},${c.y})`, sel: { kind: 'chest' as const, index: i }, tile: [c.x, c.y] as [number, number] })),
            ...q.monsters.map((m, i) => ({ m, i })).filter(({ m }) => m.key === d.lock).map(({ m, i }) => ({ label: `${MONSTER_CATALOG[m.type].label} (${m.x},${m.y})`, sel: { kind: 'monster' as const, index: i }, tile: [m.x, m.y] as [number, number] })),
          ]
        : [];
      return (
        <div className="ed-card">
          <div className="ed-card-head">
            <span className="ed-card-title">Door {doorId}</span>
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
            <span>Illusory wall</span>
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
                onChange={(e) => props.onUpdateQuest(updateDoor(q, selection.index, { toughness: e.target.value ? Math.max(1, Number(e.target.value)) : undefined }), `door:${selection.index}:tough`)}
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
          {(linkedPieces.length > 0 || keyHolders.length > 0) && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, borderTop: '1px solid var(--ed-line)', paddingTop: 6 }}>
              <span className="ed-section-label" style={{ margin: 0 }}>Unlocked By</span>
              {linkedPieces.map(({ p, i }) => (
                <button
                  key={`p-${i}`}
                  type="button"
                  className="ed-btn ed-btn-sm"
                  style={{ justifyContent: 'space-between' }}
                  onClick={() => {
                    props.onSelect({ kind: 'piece', index: i });
                    props.onFocusTile?.(p.x, p.y);
                  }}
                >
                  <span>{PIECE_CATALOG[p.type].label} (s{i + 1})</span>
                  <span className="ed-mono" style={{ fontSize: 10 }}>({p.x},{p.y})</span>
                </button>
              ))}
              {keyHolders.map((kh, idx) => (
                <button
                  key={`k-${idx}`}
                  type="button"
                  className="ed-btn ed-btn-sm"
                  style={{ justifyContent: 'space-between' }}
                  onClick={() => {
                    props.onSelect(kh.sel);
                    props.onFocusTile?.(kh.tile[0], kh.tile[1]);
                  }}
                >
                  <span>{kh.label}</span>
                  <span style={{ fontSize: 10 }}>Jump</span>
                </button>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (selection.kind === 'monster') {
      const m = q.monsters[selection.index];
      if (!m) return null;
      const meta = MONSTER_CATALOG[m.type];
      const summons = m.phase2Summon ?? [];
      return (
        <div className="ed-card">
          <div className="ed-card-head">
            <span className="ed-card-title">{meta.label}</span>
            <div style={{ display: 'flex', gap: 4 }}>
              {props.onDuplicateSelection && (
                <button type="button" className="ed-btn ed-btn-sm" title="Duplicate (Cmd/Ctrl+D)" aria-label="Duplicate monster" onClick={props.onDuplicateSelection}>
                  <EdIcon name="copy" size={12} />
                </button>
              )}
              <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" onClick={() => { props.onUpdateQuest(removeSelection(q, selection)); props.onSelect({ kind: 'none' }); }}>
                <EdIcon name="trash" size={12} /> Delete
              </button>
            </div>
          </div>
          {renderCoordRow(m.x, m.y, (nx, ny) => props.onUpdateQuest(moveMonster(q, selection.index, nx, ny)))}
          <MonsterSelect
            key={selection.index}
            label="Monster kind"
            value={m.type}
            onChange={(type) => props.onUpdateQuest(updateMonster(q, selection.index, { type }))}
          />
          {meta.habitat && <div className="ed-hint">Lives in: {HABITAT_LABELS[meta.habitat]}</div>}
          <label className="ed-check">
            <span>Story foe</span>
            <input
              type="checkbox"
              checked={isStoryFoe(m)}
              disabled={isStoryFoe(m) && !m.fixed}
              onChange={(e) => props.onUpdateQuest(updateMonster(q, selection.index, { fixed: e.target.checked || undefined }))}
            />
          </label>
          <div className="ed-hint">
            {m.boss
              ? 'A boss is always kept.'
              : m.key
                ? 'A key carrier is always kept.'
                : m.id
                  ? 'A monster with an ID is always kept.'
                  : m.fixed
                    ? 'The same in every game.'
                    : !q.habitats?.length
                      ? 'The quest has no habitats, so every foe stays as placed. Set them in the Quest tab to redraw the others each game.'
                      : (q.map[m.y]?.[m.x] ?? '.') === '.'
                        ? 'Stands in a corridor: only rooms are redrawn, so it stays as placed.'
                        : 'Redrawn each game: its room may be held by creatures of the quest’s habitats, together about as hard to beat. Tick this to keep it.'}
          </div>
          <div className="ed-field-row">
            <label className="ed-field">
              <span className="ed-label">Unique ID</span>
              <input className="ed-input ed-mono" value={m.id ?? ''} placeholder="auto" onChange={(e) => props.onUpdateQuest(updateMonster(q, selection.index, { id: e.target.value || undefined }), `mon:${selection.index}:id`)} />
            </label>
            <label className="ed-field">
              <span className="ed-label">Name Key</span>
              <input className="ed-input ed-mono" value={m.name ?? ''} placeholder="boss.foo" onChange={(e) => props.onUpdateQuest(updateMonster(q, selection.index, { name: e.target.value || undefined }), `mon:${selection.index}:name`)} />
            </label>
          </div>
          <div className="ed-field-row-3">
            <label className="ed-field">
              <span className="ed-label">Body ({meta.stats.body})</span>
              <input className="ed-input ed-mono" type="number" min={1} value={m.body ?? ''} placeholder="def" onChange={(e) => props.onUpdateQuest(updateMonster(q, selection.index, { body: e.target.value ? Math.max(1, Number(e.target.value)) : undefined }), `mon:${selection.index}:body`)} />
            </label>
            <label className="ed-field">
              <span className="ed-label">Atk ({meta.stats.atk})</span>
              <input className="ed-input ed-mono" type="number" min={1} value={m.atk ?? ''} placeholder="def" onChange={(e) => props.onUpdateQuest(updateMonster(q, selection.index, { atk: e.target.value ? Math.max(1, Number(e.target.value)) : undefined }), `mon:${selection.index}:atk`)} />
            </label>
            <label className="ed-field">
              <span className="ed-label">Def ({meta.stats.def})</span>
              <input className="ed-input ed-mono" type="number" min={0} value={m.def ?? ''} placeholder="def" onChange={(e) => props.onUpdateQuest(updateMonster(q, selection.index, { def: e.target.value ? Math.max(0, Number(e.target.value)) : undefined }), `mon:${selection.index}:def`)} />
            </label>
          </div>
          <label className="ed-check">
            <span>Boss monster</span>
            <input type="checkbox" checked={Boolean(m.boss)} onChange={(e) => props.onUpdateQuest(updateMonster(q, selection.index, { boss: e.target.checked || undefined }))} />
          </label>
          {m.boss && (
            <>
              <label className="ed-field">
                <span className="ed-label">Phase 2 Trigger HP</span>
                <input className="ed-input ed-mono" type="number" min={1} value={m.phase2At ?? ''} placeholder="e.g. 3" onChange={(e) => props.onUpdateQuest(updateMonster(q, selection.index, { phase2At: e.target.value ? Math.max(1, Number(e.target.value)) : undefined }), `mon:${selection.index}:p2`)} />
              </label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span className="ed-label">Phase 2 Summons</span>
                  <button
                    type="button"
                    className="ed-btn ed-btn-sm"
                    onClick={() => props.onUpdateQuest(updateMonster(q, selection.index, { phase2Summon: [...summons, 'skeleton'] }))}
                  >
                    + Add
                  </button>
                </div>
                {summons.map((st, si) => (
                  <div key={si} style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                    <MonsterSelect
                      label={`Summon ${si + 1}`}
                      value={st}
                      onChange={(type) => {
                        const next = summons.slice();
                        next[si] = type;
                        props.onUpdateQuest(updateMonster(q, selection.index, { phase2Summon: next }));
                      }}
                    />
                    <button
                      type="button"
                      className="ed-btn ed-btn-ghost ed-btn-sm ed-btn-icon"
                      aria-label={`Remove summon ${si + 1}`}
                      onClick={() => {
                        const next = summons.filter((_, i) => i !== si);
                        props.onUpdateQuest(updateMonster(q, selection.index, { phase2Summon: next }));
                      }}
                    >
                      <EdIcon name="close" size={11} />
                    </button>
                  </div>
                ))}
              </div>
            </>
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
      return (
        <div className="ed-card">
          <div className="ed-card-head">
            <span className="ed-card-title">Chest ({c.x}, {c.y})</span>
            <div style={{ display: 'flex', gap: 4 }}>
              {props.onDuplicateSelection && (
                <button type="button" className="ed-btn ed-btn-sm" title="Duplicate (Cmd/Ctrl+D)" aria-label="Duplicate chest" onClick={props.onDuplicateSelection}>
                  <EdIcon name="copy" size={12} />
                </button>
              )}
              <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" onClick={() => { props.onUpdateQuest(removeSelection(q, selection)); props.onSelect({ kind: 'none' }); }}>
                <EdIcon name="trash" size={12} /> Delete
              </button>
            </div>
          </div>
          {renderCoordRow(c.x, c.y, (nx, ny) => props.onUpdateQuest(moveChest(q, selection.index, nx, ny)))}
          <label className="ed-field">
            <span className="ed-label">Chest ID (optional)</span>
            <input className="ed-input ed-mono" value={c.id ?? ''} placeholder="auto" onChange={(e) => props.onUpdateQuest(updateChest(q, selection.index, { id: e.target.value || undefined }), `chest:${selection.index}:id`)} />
          </label>
          <div className="ed-field-row">
            <label className="ed-field">
              <span className="ed-label">Gold</span>
              <input className="ed-input ed-mono" type="number" min={0} value={c.gold} onChange={(e) => props.onUpdateQuest(updateChest(q, selection.index, { gold: Math.max(0, Number(e.target.value) || 0) }), `chest:${selection.index}:gold`)} />
            </label>
            <label className="ed-field">
              <span className="ed-label">Trap Dmg</span>
              <input className="ed-input ed-mono" type="number" min={0} value={c.trap ?? 0} onChange={(e) => props.onUpdateQuest(updateChest(q, selection.index, { trap: Math.max(0, Number(e.target.value) || 0) || undefined }), `chest:${selection.index}:trap`)} />
            </label>
          </div>
          <div className="ed-field-row">
            <label className="ed-field">
              <span className="ed-label">Relic ID</span>
              <input className="ed-input ed-mono" value={c.relic ?? ''} placeholder="e.g. ember_crown" onChange={(e) => props.onUpdateQuest(updateChest(q, selection.index, { relic: e.target.value || undefined }), `chest:${selection.index}:relic`)} />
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
            <span className="ed-label">Kind</span>
            <select className="ed-select" value={c.kind ?? ''} onChange={(e) => props.onUpdateQuest(updateChest(q, selection.index, { kind: e.target.value ? (e.target.value as typeof CHEST_KINDS[number]) : undefined }))}>
              <option value="">Plain Chest</option>
              {CHEST_KINDS.map((k) => <option key={k} value={k}>{CHEST_KIND_LABELS[k]}</option>)}
            </select>
          </label>
          {c.kind === 'rack' && (
            <label className="ed-check">
              <span>Contains gear</span>
              <input type="checkbox" checked={Boolean(c.gear)} onChange={(e) => props.onUpdateQuest(updateChest(q, selection.index, { gear: e.target.checked }))} />
            </label>
          )}
          {c.kind && (
            <label className="ed-check">
              <span>Offers a trinket to choose</span>
              <input
                type="checkbox"
                checked={Boolean(c.trinket)}
                onChange={(e) => props.onUpdateQuest(updateChest(q, selection.index, { trinket: e.target.checked || undefined }))}
              />
            </label>
          )}
          <div className="ed-field">
            <span className="ed-label">Finds inside</span>
            {(c.finds ?? []).map((id, i) => (
              <div key={`${id}:${i}`} className="ed-cast-row" style={{ alignItems: 'flex-start' }}>
                <FindRow id={id} />
                <button
                  type="button"
                  className="ed-btn ed-btn-ghost ed-btn-sm ed-btn-icon"
                  aria-label={`Remove ${FIND_CATALOG[id].label}`}
                  onClick={() => props.onUpdateQuest(updateChest(q, selection.index, { finds: c.finds!.filter((_, j) => j !== i) }))}
                >
                  <EdIcon name="close" size={11} />
                </button>
              </div>
            ))}
            {!c.finds?.length && (
              <label className="ed-check">
                <span>Always holds a find</span>
                <input type="checkbox" checked={Boolean(c.bounty)} onChange={(e) => props.onUpdateQuest(updateChest(q, selection.index, { bounty: e.target.checked || undefined }))} />
              </label>
            )}
            <div className="ed-hint">
              {c.finds?.length
                ? 'Always these, and nothing is drawn.'
                : c.bounty
                  ? 'One is drawn anew each game, for the quest’s depth.'
                  : c.relic || q.tutorial
                    ? 'Nothing is drawn here (a relic chest, or the tutorial).'
                    : 'May hold one, drawn anew each game: more often the richer the kind of chest.'}
            </div>
            <button type="button" className="ed-btn ed-btn-sm" aria-expanded={findPicker === 'chest'} onClick={() => setFindPicker((v) => (v === 'chest' ? null : 'chest'))}>
              <EdIcon name="plus" size={11} /> Choose a find
            </button>
            {findPicker === 'chest' && (
              <FindPicker
                onPick={(id) => {
                  props.onUpdateQuest(updateChest(q, selection.index, { finds: [...(c.finds ?? []), id] }));
                  setFindPicker(null);
                }}
              />
            )}
          </div>
          <div className="ed-field">
            <span className="ed-label">Valuables</span>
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
                    <span className="ed-ellipsis">{goodsLabel({ valuable: v })}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <div className="ed-section-label">Consumables (use +/− for multiples)</div>
            {renderItemCounter(items, (next) => props.onUpdateQuest(updateChest(q, selection.index, { items: next })))}
          </div>
        </div>
      );
    }

    if (selection.kind === 'trader') {
      const t = q.traders?.[selection.index];
      if (!t) return null;
      return (
        <div className="ed-card">
          <div className="ed-card-head">
            <span className="ed-card-title">{TRADER_CATALOG[t.trader].label}</span>
            <div style={{ display: 'flex', gap: 4 }}>
              <button type="button" className="ed-btn ed-btn-sm" title="Duplicate (Cmd/Ctrl+D)" aria-label="Duplicate trader" onClick={props.onDuplicateSelection}>
                <EdIcon name="copy" size={12} />
              </button>
              <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" onClick={() => { props.onUpdateQuest(removeSelection(q, selection)); props.onSelect({ kind: 'none' }); }}>
                <EdIcon name="trash" size={12} /> Delete
              </button>
            </div>
          </div>
          {renderCoordRow(t.x, t.y, (nx, ny) => props.onUpdateQuest(moveTrader(q, selection.index, nx, ny)))}
          <label className="ed-field">
            <span className="ed-label">Trader</span>
            <select className="ed-select" value={t.trader} onChange={(e) => props.onUpdateQuest(updateTrader(q, selection.index, { trader: e.target.value as typeof t.trader }))}>
              {TRADER_IDS.map((id) => <option key={id} value={id}>{TRADER_CATALOG[id].label}</option>)}
            </select>
          </label>
          <div className="ed-hint">{traderDeals(t.trader)}</div>
          {TRADERS[t.trader].items.length > 0 && (
            <div className="ed-hint">Always sells: {TRADERS[t.trader].items.map((item) => goodsLabel({ item })).join(', ')}.</div>
          )}
          <div className="ed-hint">
            And {TRADERS[t.trader].finds} finds drawn anew each game for the quest’s depth ({questDepth(q)}): see the Cast tab. Buys anything the heroes can sell, and pays more for what they deal in.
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
              {props.onDuplicateSelection && (
                <button type="button" className="ed-btn ed-btn-sm" title="Duplicate (Cmd/Ctrl+D)" aria-label="Duplicate furniture" onClick={props.onDuplicateSelection}>
                  <EdIcon name="copy" size={12} />
                </button>
              )}
              <button type="button" className="ed-btn ed-btn-sm" aria-label="Rotate furniture" onClick={() => props.onUpdateQuest(rotateFurniture(q, selection.index))}>
                <EdIcon name="rotate" size={12} />
              </button>
              <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" aria-label="Delete furniture" onClick={() => { props.onUpdateQuest(removeSelection(q, selection)); props.onSelect({ kind: 'none' }); }}>
                <EdIcon name="trash" size={12} />
              </button>
            </div>
          </div>
          {renderCoordRow(f.x, f.y, (nx, ny) => props.onUpdateQuest(moveFurniture(q, selection.index, nx, ny)))}
          <label className="ed-field">
            <span className="ed-label">Furniture Type</span>
            <select className="ed-select" value={f.type} onChange={(e) => props.onUpdateQuest(updateFurniture(q, selection.index, { type: e.target.value as typeof ALL_FURNITURE[number] }))}>
              {ALL_FURNITURE.map((id) => <option key={id} value={id}>{FURNITURE_CATALOG[id].label}</option>)}
            </select>
          </label>
          <div className="ed-field-row-3">
            <label className="ed-field">
              <span className="ed-label">W</span>
              <input className="ed-input ed-mono" type="number" min={1} max={6} value={f.w ?? 1} onChange={(e) => props.onUpdateQuest(updateFurniture(q, selection.index, { w: Math.max(1, Math.min(6, Number(e.target.value) || 1)) }))} />
            </label>
            <label className="ed-field">
              <span className="ed-label">H</span>
              <input className="ed-input ed-mono" type="number" min={1} max={6} value={f.h ?? 1} onChange={(e) => props.onUpdateQuest(updateFurniture(q, selection.index, { h: Math.max(1, Math.min(6, Number(e.target.value) || 1)) }))} />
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
            <div style={{ display: 'flex', gap: 4 }}>
              {props.onDuplicateSelection && (
                <button type="button" className="ed-btn ed-btn-sm" aria-label="Duplicate trap" onClick={props.onDuplicateSelection}>
                  <EdIcon name="copy" size={12} />
                </button>
              )}
              <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" onClick={() => { props.onUpdateQuest(removeSelection(q, selection)); props.onSelect({ kind: 'none' }); }}>
                <EdIcon name="trash" size={12} /> Delete
              </button>
            </div>
          </div>
          {renderCoordRow(t.x, t.y, (nx, ny) => props.onUpdateQuest(moveTrap(q, selection.index, nx, ny)))}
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
            <div style={{ display: 'flex', gap: 4 }}>
              {props.onDuplicateSelection && (
                <button type="button" className="ed-btn ed-btn-sm" aria-label="Duplicate prop" onClick={props.onDuplicateSelection}>
                  <EdIcon name="copy" size={12} />
                </button>
              )}
              <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" onClick={() => { props.onUpdateQuest(removeSelection(q, selection)); props.onSelect({ kind: 'none' }); }}>
                <EdIcon name="trash" size={12} /> Delete
              </button>
            </div>
          </div>
          {renderCoordRow(p.x, p.y, (nx, ny) => props.onUpdateQuest(moveProp(q, selection.index, nx, ny)))}
          <label className="ed-field">
            <span className="ed-label">ID</span>
            <input className="ed-input ed-mono" value={p.id} onChange={(e) => props.onUpdateQuest(updateProp(q, selection.index, { id: e.target.value }), `prop:${selection.index}:id`)} />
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
            <div style={{ display: 'flex', gap: 4 }}>
              {props.onDuplicateSelection && (
                <button type="button" className="ed-btn ed-btn-sm" aria-label="Duplicate piece" onClick={props.onDuplicateSelection}>
                  <EdIcon name="copy" size={12} />
                </button>
              )}
              <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" onClick={() => { props.onUpdateQuest(removeSelection(q, selection)); props.onSelect({ kind: 'none' }); }}>
                <EdIcon name="trash" size={12} /> Delete
              </button>
            </div>
          </div>
          {renderCoordRow(p.x, p.y, (nx, ny) => props.onUpdateQuest(movePiece(q, selection.index, nx, ny)))}
          {(p.type === 'lever' || p.type === 'runestone' || p.type === 'sconce') && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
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
              {props.onStartPickDoor && (
                <button
                  type="button"
                  className="ed-btn ed-btn-sm"
                  onClick={() =>
                    props.onStartPickDoor!((doorId) =>
                      props.onUpdateQuest(updatePiece(q, selection.index, { door: doorId }))
                    )
                  }
                >
                  Pick Door on Map
                </button>
              )}
            </div>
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
            <div style={{ display: 'flex', gap: 4 }}>
              {props.onDuplicateSelection && (
                <button type="button" className="ed-btn ed-btn-sm" aria-label="Duplicate key" onClick={props.onDuplicateSelection}>
                  <EdIcon name="copy" size={12} />
                </button>
              )}
              <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" onClick={() => { props.onUpdateQuest(removeSelection(q, selection)); props.onSelect({ kind: 'none' }); }}>
                <EdIcon name="trash" size={12} /> Delete
              </button>
            </div>
          </div>
          {renderCoordRow(k.x, k.y, (nx, ny) => props.onUpdateQuest(moveKey(q, selection.index, nx, ny)))}
          <label className="ed-field">
            <span className="ed-label">Key Color</span>
            <select className="ed-select" value={k.key} onChange={(e) => props.onUpdateQuest(updateKey(q, selection.index, { key: e.target.value as KeyColor }))}>
              {KEY_COLORS.map((kc) => (
                <option key={kc} value={kc}>{KEY_CATALOG[kc].label}</option>
              ))}
            </select>
          </label>
        </div>
      );
    }

    if (selection.kind === 'start') {
      const st = q.start[selection.index];
      return (
        <div className="ed-card">
          <div className="ed-card-title">Hero Start #{selection.index + 1}</div>
          {st &&
            renderCoordRow(st[0], st[1], (nx, ny) => {
              const next = q.start.slice();
              next[selection.index] = [nx, ny];
              props.onUpdateQuest({ ...q, start: next });
            })}
        </div>
      );
    }

    if (selection.kind === 'exit') {
      return (
        <div className="ed-card">
          <div className="ed-card-head">
            <span className="ed-card-title">Exit Stair</span>
            <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" onClick={() => { props.onUpdateQuest({ ...q, exit: undefined }); props.onSelect({ kind: 'none' }); }}>
              <EdIcon name="trash" size={12} /> Delete
            </button>
          </div>
          {q.exit && renderCoordRow(q.exit[0], q.exit[1], (nx, ny) => props.onUpdateQuest(setExitTile(q, nx, ny)))}
        </div>
      );
    }

    if (selection.kind === 'companion') {
      return (
        <div className="ed-card">
          <div className="ed-card-head">
            <span className="ed-card-title">Companion / Prisoner</span>
            <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" onClick={() => { props.onUpdateQuest({ ...q, companion: undefined }); props.onSelect({ kind: 'none' }); }}>
              <EdIcon name="trash" size={12} /> Delete
            </button>
          </div>
          {q.companion && renderCoordRow(q.companion.x, q.companion.y, (nx, ny) => props.onUpdateQuest(setCompanionTile(q, nx, ny)))}
        </div>
      );
    }

    if (selection.kind === 'sidequest') {
      const sq = q.sidequests?.[selection.index];
      if (!sq) return null;
      return renderSidequestCard(sq, selection.index);
    }

    if (selection.kind === 'trigger') {
      const tr = q.triggers?.[selection.index];
      if (!tr) return null;
      return (
        <div className="ed-card">
          <div className="ed-card-head">
            <span className="ed-card-title">Trigger: {tr.id}</span>
            <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" onClick={() => { props.onUpdateQuest(removeTrigger(q, selection.index)); props.onSelect({ kind: 'none' }); }}>
              <EdIcon name="trash" size={12} /> Delete
            </button>
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--ed-text-2)' }}>
            {tr.spawn.length} spawn(s). Open the <b>Events</b> tab for full trigger settings.
          </div>
          <button type="button" className="ed-btn ed-btn-sm" onClick={() => props.onTab('events')}>
            Edit in Events Tab
          </button>
        </div>
      );
    }

    return null;
  };

  const renderSidequestCard = (sq: NonNullable<QuestDef['sidequests']>[number], si: number) => {
    const braziers = q.furniture
      .map((f, idx) => ({ f, idx }))
      .filter(({ f }) => f.type === 'brazier');
    const monsterIds = q.monsters.map((m) => m.id).filter((id): id is string => Boolean(id));
    return (
      <div key={si} className="ed-card" style={{ padding: 8, background: '#12100e', gap: 5 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
          <span className="ed-badge ed-badge-info">{sq.id} · {sq.kind}</span>
          <div style={{ display: 'flex', gap: 4 }}>
            {props.onStartPickTile && (
              <button
                type="button"
                className="ed-btn ed-btn-sm"
                onClick={() =>
                  props.onStartPickTile!((nx, ny) => props.onUpdateQuest(moveSidequest(q, si, nx, ny)))
                }
              >
                Pick Tile
              </button>
            )}
            <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" aria-label={`Delete sidequest ${sq.id}`} onClick={() => props.onUpdateQuest(removeSidequest(q, si))}>
              <EdIcon name="trash" size={12} />
            </button>
          </div>
        </div>
        <div className="ed-field-row-3">
          <label className="ed-field">
            <span className="ed-label">Gold</span>
            <input className="ed-input ed-mono" type="number" min={0} value={sq.gold} onChange={(e) => props.onUpdateQuest(updateSidequest(q, si, { gold: Math.max(0, Number(e.target.value) || 0) }), `sq:${si}:gold`)} />
          </label>
          <label className="ed-field">
            <span className="ed-label">X</span>
            <input className="ed-input ed-mono" type="number" min={0} max={Math.max(0, w - 1)} value={sq.x} onChange={(e) => props.onUpdateQuest(moveSidequest(q, si, Math.max(0, Number(e.target.value) || 0), sq.y))} />
          </label>
          <label className="ed-field">
            <span className="ed-label">Y</span>
            <input className="ed-input ed-mono" type="number" min={0} max={Math.max(0, h - 1)} value={sq.y} onChange={(e) => props.onUpdateQuest(moveSidequest(q, si, sq.x, Math.max(0, Number(e.target.value) || 0)))} />
          </label>
        </div>
        {sq.kind === 'rescue' && (
          <label className="ed-field">
            <span className="ed-label">Captive</span>
            <select className="ed-select" value={sq.captive ?? ''} onChange={(e) => props.onUpdateQuest(updateSidequest(q, si, { captive: e.target.value || undefined }))}>
              <option value="">(captive)</option>
              {CAPTIVES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
        )}
        {sq.kind === 'relic' && (
          <label className="ed-field">
            <span className="ed-label">Side Relic</span>
            <select className="ed-select" value={sq.relic ?? ''} onChange={(e) => props.onUpdateQuest(updateSidequest(q, si, { relic: e.target.value || undefined }))}>
              <option value="">(relic)</option>
              {SIDE_RELICS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </label>
        )}
        {sq.kind === 'champion' && (
          <div className="ed-field-row">
            <label className="ed-field">
              <span className="ed-label">Target ID</span>
              <input className="ed-input ed-mono" list={`sq-mon-list-${si}`} placeholder="target id" value={sq.target ?? ''} onChange={(e) => props.onUpdateQuest(updateSidequest(q, si, { target: e.target.value || undefined }), `sq:${si}:target`)} />
              <datalist id={`sq-mon-list-${si}`}>
                {monsterIds.map((id) => <option key={id} value={id} />)}
              </datalist>
            </label>
            <label className="ed-field">
              <span className="ed-label">Trait</span>
              <select className="ed-select" value={sq.trait ?? ''} onChange={(e) => props.onUpdateQuest(updateSidequest(q, si, { trait: e.target.value ? (e.target.value as EliteTrait) : undefined }))}>
                <option value="">(trait)</option>
                {ELITE_TRAITS.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
          </div>
        )}
        {sq.kind === 'braziers' && (
          <div>
            <div className="ed-section-label">Braziers to Kindle</div>
            {braziers.length === 0 ? (
              <div style={{ fontSize: 11, color: 'var(--ed-warn)' }}>Place brazier furniture on the map first.</div>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {braziers.map(({ f, idx }) => {
                  const ref = `f${idx}`;
                  const on = (sq.braziers ?? []).includes(ref);
                  return (
                    <button
                      key={ref}
                      type="button"
                      className={`ed-chip ${on ? 'is-on' : ''}`}
                      onClick={() => {
                        const list = sq.braziers ?? [];
                        const next = on ? list.filter((b) => b !== ref) : [...list, ref];
                        props.onUpdateQuest(updateSidequest(q, si, { braziers: next }));
                      }}
                    >
                      {ref} ({f.x},{f.y})
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
        <label className="ed-field">
          <span className="ed-label">Vault Door (optional)</span>
          <select className="ed-select" value={sq.vault ?? ''} onChange={(e) => props.onUpdateQuest(updateSidequest(q, si, { vault: e.target.value || undefined }))}>
            <option value="">(none)</option>
            {q.doors.map((d, i) => (
              <option key={i} value={`d${i + 1}`}>d{i + 1} · ({d.x},{d.y} {d.d})</option>
            ))}
          </select>
        </label>
        <div>
          <div className="ed-section-label">Bonus Items</div>
          {renderItemCounter(sq.items ?? [], (next) => props.onUpdateQuest(updateSidequest(q, si, { items: next })))}
        </div>
      </div>
    );
  };

  const renderQuestTab = () => {
    const obj = q.objective;
    const monsterIds = q.monsters.map((m) => m.id).filter((id): id is string => Boolean(id));
    const chestRelics = [...new Set(q.chests.map((c) => c.relic).filter((r): r is string => Boolean(r)))];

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
          props.onUpdateQuest({ ...q, objective: { kind: 'retrieve', relic: chestRelics[0] ?? 'custom_relic' } });
          break;
        case 'slay':
        case 'slayEscape':
          props.onUpdateQuest({ ...q, objective: { kind, target: monsterIds[0] ?? 'boss' } });
          break;
      }
    };

    const requestResize = () => {
      const tw = Math.max(8, Math.min(256, Math.round(resizeW)));
      const th = Math.max(6, Math.min(256, Math.round(resizeH)));
      const dx = anchor === 'nw' ? 0 : anchor === 'se' ? tw - w : Math.floor((tw - w) / 2);
      const dy = anchor === 'nw' ? 0 : anchor === 'se' ? th - h : Math.floor((th - h) / 2);
      const lost = countOutOfBounds(q, dx, dy, tw, th);
      const next = resizeMap(q, tw, th, { anchor });
      if (lost > 0) setPendingResize({ label: `Resize to ${tw}×${th}`, next, lost });
      else props.onUpdateQuest(next);
    };

    const requestShift = (dx: number, dy: number) => {
      const lost = countOutOfBounds(q, dx, dy, w, h);
      const next = shiftMap(q, dx, dy);
      if (lost > 0) setPendingResize({ label: `Shift (${dx},${dy})`, next, lost });
      else props.onUpdateQuest(next);
    };

    return (
      <>
        <div className="ed-card">
          <div className="ed-card-title">Quest Identity</div>
          <div className="ed-field-row">
            <label className="ed-field">
              <span className="ed-label">Quest ID</span>
              <input className="ed-input ed-mono" value={q.id} onChange={(e) => props.onUpdateQuest({ ...q, id: e.target.value.replace(/[^a-zA-Z0-9_-]/g, '_') }, 'quest:id')} />
            </label>
            <label className="ed-field">
              <span className="ed-label">Order (0-99)</span>
              <input className="ed-input ed-mono" type="number" min={0} max={99} value={q.order} onChange={(e) => props.onUpdateQuest({ ...q, order: Math.max(0, Math.min(99, Number(e.target.value) || 0)) }, 'quest:order')} />
            </label>
          </div>
          <div className="ed-field-row">
            <label className="ed-field">
              <span className="ed-label">Reward Gold</span>
              <input className="ed-input ed-mono" type="number" min={0} step={25} value={q.reward} onChange={(e) => props.onUpdateQuest({ ...q, reward: Math.max(0, Number(e.target.value) || 0) }, 'quest:reward')} />
            </label>
            <label className="ed-field">
              <span className="ed-label">Depth</span>
              <select
                className="ed-select"
                value={q.depth ?? ''}
                onChange={(e) => props.onUpdateQuest(updateQuestSettings(q, { depth: e.target.value === '' ? undefined : Number(e.target.value) }))}
              >
                <option value="">Automatic ({questDepth({ id: q.id, order: q.order })})</option>
                {Array.from({ length: MAX_DEPTH + 1 }, (_, d) => <option key={d} value={d}>{d}: {['weak', 'middling', 'strong'][d]}</option>)}
              </select>
            </label>
          </div>
          <div className="ed-hint">Depth says how strong the drawn creatures, finds and traders’ goods are. Automatic takes it from the order.</div>
          <label className="ed-check">
            <span>Tutorial Coach Hints</span>
            <input type="checkbox" checked={Boolean(q.tutorial)} onChange={(e) => props.onUpdateQuest({ ...q, tutorial: e.target.checked || undefined })} />
          </label>
        </div>

        <div className="ed-card">
          <div className="ed-card-title">Habitats ({q.habitats?.length ?? 0})</div>
          <div className="ed-hint">
            Each game draws one or two of these, and their creatures hold most rooms. Story foes, bosses, key carriers and corridor monsters stay. None: every foe stays as placed.
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3, maxHeight: 260, overflowY: 'auto' }}>
            {habitatFits(q).map((f) => {
              const few = f.kinds < HABITAT_MIN_KINDS;
              return (
                <label key={f.id} className="ed-check" style={{ fontSize: 11.5, opacity: f.biome && !few ? 1 : 0.62 }}>
                  <span style={{ minWidth: 0 }}>
                    {f.biome && !few && <b style={{ color: 'var(--ed-ok)' }} title="Suits this setting and depth">✓ </b>}
                    {f.label}
                    <span className="ed-palette-card-meta"> {f.kinds}/{f.total} kinds{few ? ', too few at this depth' : f.biome ? '' : ', of another setting'}</span>
                  </span>
                  <input type="checkbox" checked={q.habitats?.includes(f.id) ?? false} onChange={() => props.onUpdateQuest(toggleHabitat(q, f.id))} />
                </label>
              );
            })}
          </div>
          <span className="ed-label">Wanderer</span>
          <MonsterSelect label="Wanderer" value={q.wanderer} onChange={(wanderer) => props.onUpdateQuest(updateQuestSettings(q, { wanderer }))} />
          <div className="ed-hint">Comes when the heroes linger. With habitats, a creature met in the rooms may take its place if it is no harder.</div>
        </div>

        <div className="ed-card">
          <div className="ed-card-title">Prize</div>
          <div className="ed-segmented" role="group" aria-label="Prize" style={{ width: '100%' }}>
            <button type="button" style={{ flex: 1 }} className={!q.prize ? 'is-active' : ''} onClick={() => props.onUpdateQuest(updateQuestSettings(q, { prize: undefined }))}>None</button>
            <button type="button" style={{ flex: 1 }} className={q.prize === 'random' ? 'is-active' : ''} onClick={() => props.onUpdateQuest(updateQuestSettings(q, { prize: 'random' }))}>Random</button>
            <button type="button" style={{ flex: 1 }} className={q.prize && q.prize !== 'random' ? 'is-active' : ''} aria-expanded={findPicker === 'prize'} onClick={() => setFindPicker((v) => (v === 'prize' ? null : 'prize'))}>Choose…</button>
          </div>
          {q.prize && q.prize !== 'random' && <div className="ed-cast-row"><FindRow id={q.prize} /></div>}
          <div className="ed-hint">
            {!q.prize ? 'Winning the quest gives its gold only.' : q.prize === 'random' ? 'A find of the quest’s depth, drawn anew each game.' : 'Won with the quest. If it is a rune the whole company already knows, another find takes its place.'}
          </div>
          {findPicker === 'prize' && (
            <FindPicker
              onPick={(prize) => {
                props.onUpdateQuest(updateQuestSettings(q, { prize }));
                setFindPicker(null);
              }}
            />
          )}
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
              <input className="ed-input ed-mono" list="obj-mon-list" value={obj.target} onChange={(e) => props.onUpdateQuest({ ...q, objective: { kind: obj.kind, target: e.target.value } }, 'quest:objTarget')} />
              <datalist id="obj-mon-list">
                {monsterIds.map((id) => <option key={id} value={id} />)}
              </datalist>
            </label>
          )}
          {obj.kind === 'retrieve' && (
            <label className="ed-field">
              <span className="ed-label">Relic ID</span>
              <input className="ed-input ed-mono" list="obj-relic-list" value={obj.relic} onChange={(e) => props.onUpdateQuest({ ...q, objective: { kind: 'retrieve', relic: e.target.value } }, 'quest:objRelic')} />
              <datalist id="obj-relic-list">
                {chestRelics.map((id) => <option key={id} value={id} />)}
              </datalist>
            </label>
          )}
        </div>

        <div className="ed-card">
          <div className="ed-card-title">Map Geometry ({w}×{h})</div>
          <div className="ed-field-row-3">
            <label className="ed-field">
              <span className="ed-label">Width</span>
              <input className="ed-input ed-mono" type="number" min={8} max={256} value={resizeW} onChange={(e) => setResizeW(Number(e.target.value))} />
            </label>
            <label className="ed-field">
              <span className="ed-label">Height</span>
              <input className="ed-input ed-mono" type="number" min={6} max={256} value={resizeH} onChange={(e) => setResizeH(Number(e.target.value))} />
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
          {pendingResize ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, padding: 6, borderRadius: 5, background: 'rgba(240,96,80,0.12)', border: '1px solid var(--ed-fail)' }}>
              <span style={{ fontSize: 11, color: 'var(--ed-warn)' }}>
                {pendingResize.label} will crop {pendingResize.lost} entit{pendingResize.lost === 1 ? 'y' : 'ies'}.
              </span>
              <div style={{ display: 'flex', gap: 4 }}>
                <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" onClick={() => { props.onUpdateQuest(pendingResize.next); setPendingResize(null); }}>
                  Confirm Crop
                </button>
                <button type="button" className="ed-btn ed-btn-sm" onClick={() => setPendingResize(null)}>Cancel</button>
              </div>
            </div>
          ) : (
            <button type="button" className="ed-btn ed-btn-sm" onClick={requestResize}>
              Apply Resize
            </button>
          )}
          <button type="button" className="ed-btn ed-btn-sm" onClick={() => props.onUpdateQuest(autoCropMap(q, 1))}>
            Auto-Crop Rock Border
          </button>
          <div className="ed-section-label" style={{ marginTop: 4 }}>Shift Map</div>
          <div style={{ display: 'flex', gap: 4 }}>
            <button type="button" className="ed-btn ed-btn-sm" style={{ flex: 1 }} aria-label="Shift map west" onClick={() => requestShift(-1, 0)}>←</button>
            <button type="button" className="ed-btn ed-btn-sm" style={{ flex: 1 }} aria-label="Shift map north" onClick={() => requestShift(0, -1)}>↑</button>
            <button type="button" className="ed-btn ed-btn-sm" style={{ flex: 1 }} aria-label="Shift map south" onClick={() => requestShift(0, 1)}>↓</button>
            <button type="button" className="ed-btn ed-btn-sm" style={{ flex: 1 }} aria-label="Shift map east" onClick={() => requestShift(1, 0)}>→</button>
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
          // Stable key={ti} so editing tr.id never remounts the input or drops focus
          <div key={ti} style={{ padding: 8, borderRadius: 6, background: '#12100e', border: '1px solid var(--ed-line)', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input className="ed-input ed-mono" aria-label={`Trigger ${ti + 1} ID`} value={tr.id} onChange={(e) => props.onUpdateQuest(updateTrigger(q, ti, { id: e.target.value }), `trig:${ti}:id`)} />
              <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" aria-label={`Delete trigger ${tr.id}`} onClick={() => props.onUpdateQuest(removeTrigger(q, ti))}>
                <EdIcon name="trash" size={12} />
              </button>
            </div>
            <div className="ed-field-row">
              <select
                className="ed-select"
                aria-label={`Trigger ${tr.id} condition`}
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
                <input className="ed-input ed-mono" aria-label="Trigger round" type="number" min={2} value={tr.when.n} onChange={(e) => props.onUpdateQuest(updateTrigger(q, ti, { when: { kind: 'round', n: Math.max(2, Number(e.target.value) || 2) } }), `trig:${ti}:n`)} />
              )}
              {tr.when.kind === 'sealed' && (
                <input className="ed-input ed-mono" aria-label="Sealed altars count" type="number" min={1} value={tr.when.count} onChange={(e) => props.onUpdateQuest(updateTrigger(q, ti, { when: { kind: 'sealed', count: Math.max(1, Number(e.target.value) || 1) } }), `trig:${ti}:cnt`)} />
              )}
              {tr.when.kind === 'every' && (
                <input className="ed-input ed-mono" aria-label="Repeat interval rounds" type="number" min={1} value={tr.when.n} onChange={(e) => props.onUpdateQuest(updateTrigger(q, ti, { when: { ...tr.when, kind: 'every', n: Math.max(1, Number(e.target.value) || 1) } }), `trig:${ti}:ev`)} />
              )}
            </div>
            {tr.when.kind === 'every' && (
              <label className="ed-field">
                <span className="ed-label">Start from round (≥ 2)</span>
                <input className="ed-input ed-mono" type="number" min={2} value={tr.when.from ?? tr.when.n} onChange={(e) => props.onUpdateQuest(updateTrigger(q, ti, { when: { kind: 'every', n: tr.when.kind === 'every' ? tr.when.n : 3, from: Math.max(2, Number(e.target.value) || 2) } }), `trig:${ti}:from`)} />
              </label>
            )}
            <label className="ed-field">
              <span className="ed-label">Message Key</span>
              <input className="ed-input ed-mono" value={tr.message ?? ''} placeholder="msg.wave1" onChange={(e) => props.onUpdateQuest(updateTrigger(q, ti, { message: e.target.value || undefined }), `trig:${ti}:msg`)} />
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
                  <input className="ed-input ed-mono" type="number" min={1} value={tr.flood.spread} onChange={(e) => props.onUpdateQuest(updateTrigger(q, ti, { flood: { ...tr.flood!, spread: Math.max(1, Number(e.target.value) || 1) } }), `trig:${ti}:spread`)} />
                </label>
                <label className="ed-field">
                  <span className="ed-label">Chill Dmg</span>
                  <input className="ed-input ed-mono" type="number" min={0} value={tr.flood.chill ?? 0} onChange={(e) => props.onUpdateQuest(updateTrigger(q, ti, { flood: { ...tr.flood!, chill: Math.max(0, Number(e.target.value) || 0) } }), `trig:${ti}:chill`)} />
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
                  <button type="button" className="ed-btn ed-btn-ghost ed-btn-sm" aria-label={`Remove spawn ${si + 1}`} onClick={() => props.onUpdateQuest(removeTriggerSpawn(q, ti, si))}>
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
            aria-label="Add side quest"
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
        {(q.sidequests ?? []).map((sq, si) => renderSidequestCard(sq, si))}
      </div>
    </>
  );

  const renderLocalePair = (
    label: string,
    val: LocaleText,
    onChange: (v: LocaleText) => void,
    multiline = false,
    onDelete?: () => void
  ) => {
    const frBad = hasFrenchTypographyIssue(val.fr);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
          <span className="ed-label">{label}</span>
          <div style={{ display: 'flex', gap: 4 }}>
            {frBad && (
              <button type="button" className="ed-btn ed-btn-sm" onClick={() => onChange({ ...val, fr: fixFrenchTypography(val.fr) })}>
                Fix FR
              </button>
            )}
            {onDelete && (
              <button type="button" className="ed-btn ed-btn-ghost ed-btn-sm ed-btn-icon" aria-label={`Delete key ${label}`} onClick={onDelete}>
                <EdIcon name="trash" size={11} />
              </button>
            )}
          </div>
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

  const renderKeySection = (
    title: string,
    placeholder: string,
    keyInput: string,
    setKeyInput: (v: string) => void,
    records: Record<string, LocaleText>,
    setRecords: (next: Record<string, LocaleText>, ck?: string) => void
  ) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, borderTop: '1px solid var(--ed-line)', paddingTop: 6 }}>
      <div className="ed-field-row" style={{ alignItems: 'end' }}>
        <input className="ed-input ed-mono" aria-label={title} placeholder={placeholder} value={keyInput} onChange={(e) => setKeyInput(e.target.value)} />
        <button
          type="button"
          className="ed-btn ed-btn-sm"
          disabled={!keyInput.trim() || keyInput.trim() in records}
          onClick={() => {
            const k = keyInput.trim();
            if (!k || k in records) return;
            setRecords({ ...records, [k]: { en: '', fr: '' } });
            setKeyInput('');
          }}
        >
          + {title}
        </button>
      </div>
      {Object.entries(records).map(([k, v]) => (
        <div key={k}>
          {renderLocalePair(
            k,
            v,
            (nv) => setRecords({ ...records, [k]: nv }, `i18n:${title}:${k}`),
            false,
            () => {
              const copy = { ...records };
              delete copy[k];
              setRecords(copy);
            }
          )}
        </div>
      ))}
    </div>
  );

  const renderScenarioTab = () => (
    <>
      <div className="ed-card">
        <div className="ed-card-title">Scenario Pack</div>
        <label className="ed-field">
          <span className="ed-label">Pack ID</span>
          <input className="ed-input ed-mono" value={pack.id} onChange={(e) => props.onUpdatePack({ ...pack, id: e.target.value.replace(/[^a-zA-Z0-9_-]/g, '_') }, 'pack:id')} />
        </label>
        {renderLocalePair(
          'Pack Title',
          pack.title,
          (title) => props.onUpdatePack({ ...pack, title }, 'pack:title')
        )}
        {renderLocalePair(
          'Description',
          pack.description,
          (description) => props.onUpdatePack({ ...pack, description }, 'pack:desc'),
          true
        )}
        <div className="ed-field-row">
          <label className="ed-field">
            <span className="ed-label">Author</span>
            <input className="ed-input" value={pack.author} placeholder="Your name" onChange={(e) => props.onUpdatePack({ ...pack, author: e.target.value }, 'pack:author')} />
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
              key={idx}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                padding: '4px 6px',
                borderRadius: 6,
                border: `1px solid ${idx === chapterIndex ? 'var(--ed-accent)' : 'var(--ed-line)'}`,
                background: idx === chapterIndex ? 'var(--ed-accent-soft)' : '#12100e',
              }}
            >
              <button
                type="button"
                className="ed-btn ed-btn-ghost ed-btn-sm"
                style={{ flex: 1, minWidth: 0, justifyContent: 'flex-start', padding: '2px 4px', gap: 6 }}
                onClick={() => props.onSelectChapter(idx)}
              >
                <span className="ed-mono" style={{ color: 'var(--ed-brass)', fontSize: 10.5 }}>#{idx + 1}</span>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 11.5 }}>
                  {ch.i18n.title.en || ch.quest.id}
                </span>
              </button>
              <button type="button" className="ed-btn ed-btn-ghost ed-btn-sm ed-btn-icon" aria-label="Move chapter up" title="Move chapter up" disabled={idx === 0} onClick={() => props.onMoveChapter(idx, -1)}>
                <EdIcon name="up" size={11} />
              </button>
              <button type="button" className="ed-btn ed-btn-ghost ed-btn-sm ed-btn-icon" aria-label="Move chapter down" title="Move chapter down" disabled={idx === pack.chapters.length - 1} onClick={() => props.onMoveChapter(idx, 1)}>
                <EdIcon name="down" size={11} />
              </button>
              <button type="button" className="ed-btn ed-btn-ghost ed-btn-sm ed-btn-icon" aria-label="Duplicate chapter" title="Duplicate chapter" onClick={() => props.onDuplicateChapter(idx)}>
                <EdIcon name="copy" size={11} />
              </button>
              <button type="button" className="ed-btn ed-btn-ghost ed-btn-sm ed-btn-icon" aria-label="Delete chapter" title="Delete chapter" disabled={pack.chapters.length <= 1} onClick={() => props.onDeleteChapter(idx)}>
                <EdIcon name="trash" size={11} />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="ed-card">
        <div className="ed-card-title">Chapter Story (EN / FR)</div>
        {renderLocalePair('Title', chapter.i18n.title, (title) => updateI18n((i) => ({ ...i, title }), 'i18n:title'))}
        {renderLocalePair('Briefing', chapter.i18n.brief, (brief) => updateI18n((i) => ({ ...i, brief }), 'i18n:brief'), true)}
        {renderLocalePair('Objective Goal', chapter.i18n.goal, (goal) => updateI18n((i) => ({ ...i, goal }), 'i18n:goal'))}
        <label className="ed-field">
          <span className="ed-label">Author Notes</span>
          <textarea className="ed-textarea" placeholder="Design notes, pacing reminders…" value={chapter.notes ?? ''} onChange={(e) => props.onUpdateChapter({ ...chapter, notes: e.target.value }, 'chapter:notes')} />
        </label>
      </div>

      <div className="ed-card">
        <div className="ed-card-title">Localization Keys (EN / FR)</div>
        {renderKeySection('Boss Key', 'boss.warden', newBossKey, setNewBossKey, chapter.i18n.bosses, (bosses, ck) => updateI18n((i) => ({ ...i, bosses }), ck))}
        {renderKeySection('Relic ID', 'ember_crown', newRelicKey, setNewRelicKey, chapter.i18n.relics, (relics, ck) => updateI18n((i) => ({ ...i, relics }), ck))}
        {renderKeySection('Msg Key', 'msg.ambush', newMsgKey, setNewMsgKey, chapter.i18n.messages, (messages, ck) => updateI18n((i) => ({ ...i, messages }), ck))}
        {renderKeySection('Captive ID', 'corwen', newCaptiveKey, setNewCaptiveKey, chapter.i18n.captives ?? {}, (captives, ck) => updateI18n((i) => ({ ...i, captives }), ck))}
        {renderKeySection('Champion ID', 'red_captain', newChampKey, setNewChampKey, chapter.i18n.champions ?? {}, (champions, ck) => updateI18n((i) => ({ ...i, champions }), ck))}
      </div>
    </>
  );

  return (
    <aside className="ed-right" aria-label="Inspector">
      <div className="ed-tabs" role="tablist">
        {(['inspect', 'quest', 'events', 'cast', 'scenario'] as InspectorTab[]).map((t) => (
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
        {tab === 'cast' && props.castPanel}
        {tab === 'scenario' && renderScenarioTab()}
      </div>
    </aside>
  );
}
