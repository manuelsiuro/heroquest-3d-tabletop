// Pickers for the long lists: 300 monsters, 243 finds. Only the rows on screen are built, and so
// only their pictures are loaded.

import { itemPath } from '../../src/content/catalogue';
import { GradePips } from '../../src/ui/forge/grade';
import { uiScale } from '../../src/ui/forge/rem';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { HABITAT_IDS, type HabitatId } from '../../src/content/bestiary/habitats';
import type { FindId } from '../../src/content/finds/finds';
import { GRADE_COLOR, gradeOf, GRADES, type Grade } from '../../src/content/finds/grades';
import { figureKind, isCreature } from '../../src/content/monsters';
import type { MonsterType } from '../../src/engine/types';
import { catalogueUrl } from '../../src/lib/catalogueUrl';
import { findText } from '../../src/ui/findText';
import {
  filterFinds,
  filterMonsters,
  FIND_CATALOG,
  FIND_CATEGORY_LABELS,
  HABITAT_LABELS,
  MONSTER_CATALOG,
  type FindCategory,
  type MonsterFilter,
  type MonsterMeta,
} from '../core/catalog';
import { EN } from '../core/gameText';
import { EdIcon } from './icons';

/** A creature's picture: the first of its five views in the sheets Blender made (dev server only, as the editor). */
const creatureSheet = (type: MonsterType): string =>
  `${import.meta.env.BASE_URL}blender/previews/${isCreature(type) ? `catalogue/${type}` : figureKind(type)}.jpg`;

export function CreaturePicture({ type, size = 32 }: { type: MonsterType; size?: number }) {
  const m = MONSTER_CATALOG[type];
  return (
    <span className="ed-picture" style={{ width: size, height: size, borderColor: m.color, backgroundImage: `url("${creatureSheet(type)}")` }} />
  );
}

export function FindPicture({ id, size = 32 }: { id: FindId; size?: number }) {
  return <img className="ed-picture" src={catalogueUrl(`${itemPath(id)}.webp`)} alt="" width={size} height={size} draggable={false} style={{ borderColor: GRADE_COLOR[gradeOf(id)], borderWidth: 2 }} />;
}

export function TierBadge({ tier }: { tier: number }) {
  return tier ? (
    <span className="ed-tier" title={`Tier ${tier} of 5`}>
      T{tier}
    </span>
  ) : null;
}

const num = (n: number) => (n < 10 ? n.toFixed(1) : String(Math.round(n)));

/** "Body 3 · A4 D2 · strength 18". */
const monsterLine = ({ stats, threat }: MonsterMeta): string =>
  `Body ${stats.body} · A${stats.atk} D${stats.def}${stats.ranged ? ` R${stats.ranged.range}` : ''} · strength ${num(threat)}`;

/** A scrolling list that builds only the rows in view. */
export function WindowedList<T extends { id: string }>({ items, rowHeight: drawn, current, filter = items, empty = 'Nothing matches these filters.', style, children }: {
  items: readonly T[];
  /** At the 16px root. */
  rowHeight: number;
  current?: string;
  /** What the list was made for: when it changes, the list scrolls back. Default: any new list. */
  filter?: unknown;
  empty?: string;
  style?: CSSProperties;
  children(item: T): ReactNode;
}) {
  const rowHeight = drawn * uiScale();
  const box = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(0);
  const [height, setHeight] = useState(300);
  useEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setHeight(el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // a new filter starts from the top, or from the row in use
  useEffect(() => {
    const at = items.findIndex((i) => i.id === current);
    box.current!.scrollTop = Math.max(0, (at - 1) * rowHeight);
  }, [filter]);
  const from = Math.max(0, Math.floor(top / rowHeight) - 3);
  const to = Math.min(items.length, Math.ceil((top + height) / rowHeight) + 3);
  return (
    <div ref={box} className="ed-windowed" style={style} role="listbox" onScroll={(e) => setTop(e.currentTarget.scrollTop)}>
      <div style={{ height: items.length * rowHeight, position: 'relative' }}>
        {items.slice(from, to).map((item, i) => (
          <div key={item.id} style={{ position: 'absolute', top: (from + i) * rowHeight, left: 0, right: 0, height: rowHeight - 4 }}>
            {children(item)}
          </div>
        ))}
      </div>
      {items.length === 0 && <div className="ed-hint">{empty}</div>}
    </div>
  );
}

/** `grades`: of finds, whose tiers the game names. */
function TierChips({ value, onChange, grades }: { value: number; onChange(t: number): void; grades?: boolean }) {
  return (
    <div className="ed-segmented" role="group" aria-label={grades ? 'Filter by grade' : 'Filter by tier'} style={{ width: '100%' }}>
      {[0, 1, 2, 3, 4, 5].map((t) => (
        <button key={t} type="button" style={{ flex: 1, padding: 0 }} className={value === t ? 'is-active' : ''} title={grades ? (t ? `Grade ${t}: ${EN[`grade.${t}`]}` : 'Every grade') : t ? `Tier ${t}` : 'Every tier'} onClick={() => onChange(t)}>
          {t || 'All'}
        </button>
      ))}
    </div>
  );
}

const NO_FILTER: MonsterFilter = { text: '', habitat: '', tier: 0, rank: '' };

export function MonsterPicker({ value, onChange, style }: { value: MonsterType; onChange(t: MonsterType): void; style?: CSSProperties }) {
  const [f, setF] = useState(NO_FILTER);
  const list = useMemo(() => filterMonsters(f), [f]);
  const patch = (p: Partial<MonsterFilter>) => setF((cur) => ({ ...cur, ...p }));
  return (
    <div className="ed-picker" style={style}>
      <input
        type="search"
        className="ed-input"
        placeholder="Search in English or French…"
        aria-label="Search monsters"
        value={f.text}
        onChange={(e) => patch({ text: e.target.value })}
      />
      <div className="ed-field-row">
        <select className="ed-select" aria-label="Filter by kind" value={f.rank} onChange={(e) => patch({ rank: e.target.value as MonsterFilter['rank'], habitat: '' })}>
          <option value="">Every kind</option>
          <option value="base">Base</option>
          <option value="common">Of a habitat</option>
          <option value="named">Named foes</option>
          <option value="lord">Lords</option>
        </select>
        <select className="ed-select" aria-label="Filter by habitat" value={f.habitat} onChange={(e) => patch({ habitat: e.target.value as HabitatId | '', rank: '' })}>
          <option value="">Any habitat</option>
          {HABITAT_IDS.map((h) => (
            <option key={h} value={h}>{HABITAT_LABELS[h]}</option>
          ))}
        </select>
      </div>
      <TierChips value={f.tier} onChange={(tier) => patch({ tier })} />
      <div className="ed-hint">{list.length} of {Object.keys(MONSTER_CATALOG).length}</div>
      <WindowedList items={list} rowHeight={48} current={value} style={{ flex: '1 1 15rem', minHeight: '12.5rem' }}>
        {(m) => (
          <button
            type="button"
            role="option"
            aria-selected={value === m.id}
            className={`ed-palette-card ${value === m.id ? 'is-on' : ''}`}
            style={{ height: '100%' }}
            title={`${m.label} · ${m.labelFr}${m.habitat ? `\n${HABITAT_LABELS[m.habitat]}` : ''}`}
            onClick={() => onChange(m.id)}
          >
            <CreaturePicture type={m.id} />
            <span style={{ minWidth: 0, flex: 1 }}>
              <span className="ed-row-title">
                <span className="ed-ellipsis">{m.label}</span>
                <TierBadge tier={m.tier} />
                {m.rank === 'named' && <span className="ed-badge ed-badge-info ed-badge-xs">named</span>}
                {m.rank === 'lord' && <span className="ed-badge ed-badge-brass ed-badge-xs">lord</span>}
              </span>
              <span className="ed-palette-card-meta" style={{ display: 'block' }}>{monsterLine(m)}</span>
            </span>
          </button>
        )}
      </WindowedList>
    </div>
  );
}

/** Shows a monster; a click opens the picker below it. */
export function MonsterSelect({ value, label, onChange }: { value: MonsterType; label: string; onChange(t: MonsterType): void }) {
  const [open, setOpen] = useState(false);
  const m = MONSTER_CATALOG[value];
  return (
    <div className="ed-field" style={{ flex: 1, minWidth: 0 }}>
      <button type="button" className="ed-palette-card" aria-label={label} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <CreaturePicture type={value} size={26} />
        <span style={{ minWidth: 0, flex: 1 }}>
          <span className="ed-row-title">
            <span className="ed-ellipsis">{m.label}</span>
            <TierBadge tier={m.tier} />
          </span>
          <span className="ed-palette-card-meta" style={{ display: 'block' }}>{monsterLine(m)}</span>
        </span>
        <EdIcon name={open ? 'up' : 'down'} size={11} />
      </button>
      {open && (
        <MonsterPicker
          value={value}
          style={{ height: '20.625rem' }}
          onChange={(t) => {
            onChange(t);
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}

/** A find's grade as the game shows it: its pips and its name. */
export function GradeBadge({ grade }: { grade: Grade }) {
  return (
    <span className="ed-grade" style={{ color: GRADE_COLOR[grade] }} title={`Grade ${grade} of ${GRADES.length}`}>
      <GradePips grade={grade} size={7} />
      {EN[`grade.${grade}`]}
    </span>
  );
}

export function FindRow({ id }: { id: FindId }) {
  const f = FIND_CATALOG[id];
  return (
    <>
      <FindPicture id={id} />
      <span style={{ minWidth: 0, flex: 1 }}>
        <span className="ed-row-title">
          <span className="ed-ellipsis">{f.label}</span>
          <GradeBadge grade={gradeOf(id)} />
          <span className="ed-palette-card-meta">{[FIND_CATEGORY_LABELS[f.category], f.relic && 'Relic', f.set].filter(Boolean).join(' · ')}</span>
        </span>
        <span className="ed-find-rule">{findText(id)}</span>
      </span>
    </>
  );
}

export function FindPicker({ onPick }: { onPick(id: FindId): void }) {
  const [text, setText] = useState('');
  const [category, setCategory] = useState<FindCategory | ''>('');
  const [tier, setTier] = useState(0);
  const list = useMemo(() => filterFinds(text, category, tier), [text, category, tier]);
  return (
    <div className="ed-picker" style={{ height: '21.25rem' }}>
      <input type="search" className="ed-input" placeholder="Search in English or French…" aria-label="Search finds" value={text} onChange={(e) => setText(e.target.value)} />
      <select className="ed-select" aria-label="Filter by category" value={category} onChange={(e) => setCategory(e.target.value as FindCategory | '')}>
        <option value="">Every category</option>
        {(Object.keys(FIND_CATEGORY_LABELS) as FindCategory[]).map((c) => (
          <option key={c} value={c}>{FIND_CATEGORY_LABELS[c]}</option>
        ))}
      </select>
      <TierChips value={tier} onChange={setTier} grades />
      <div className="ed-hint">{list.length} of {Object.keys(FIND_CATALOG).length}</div>
      <WindowedList items={list} rowHeight={62} style={{ flex: '1 1 12.5rem', minHeight: '10rem' }}>
        {(f) => (
          <button
            type="button"
            role="option"
            aria-selected={false}
            className="ed-palette-card"
            style={{ height: '100%' }}
            title={`${f.label} · ${f.labelFr}\n${findText(f.id)}`}
            onClick={() => onPick(f.id)}
          >
            <FindRow id={f.id} />
          </button>
        )}
      </WindowedList>
    </div>
  );
}
