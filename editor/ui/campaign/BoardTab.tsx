// The campaign's chapters as cards along a line, in the order they are played: those with a condition stand off it.

import { useMemo, useRef, useState } from 'react';
import { BIOME_CATALOG, OBJECTIVE_CATALOG } from '../../core/catalog';
import { campaignOf, levelsByPosition, setCondition, setLevel, TOP_LEVEL } from '../../core/chapters';
import { chapterTitle, checkConditions, factLabel, type ConditionCheck } from '../../core/conditions';
import { chapterStats } from '../../core/stats';
import type { LocaleText, ScenarioChapter, ScenarioPack } from '../../core/types';
import { diagnoseChapter } from '../../core/validate';
import { EdIcon } from '../icons';
import type { ChapterActions } from '../inspector/ScenarioTab';
import { ConditionEditor } from './ConditionEditor';
import { MiniMap } from './MiniMap';

export interface BoardProps {
  pack: ScenarioPack;
  current: number;
  chapters: ChapterActions;
  editPack(change: (p: ScenarioPack) => ScenarioPack, coalesceKey?: string): boolean;
  onOpen(i: number): void;
  onPlay(i: number): void;
}

const LEVEL_HELP =
  'Level 0 to 9: how rich its chests and traders are, how strong its elites and, with habitats, which creatures come and how hardened they are. It stays with the chapter when you move it.';

const issuesOf = new WeakMap<ScenarioChapter, { errors: number; warnings: number }>();
function countIssues(c: ScenarioChapter) {
  let n = issuesOf.get(c);
  if (!n) {
    const all = diagnoseChapter(c);
    const errors = all.filter((x) => x.severity === 'error').length;
    issuesOf.set(c, (n = { errors, warnings: all.length - errors }));
  }
  return n;
}

export function BoardTab({ pack, current, chapters, editPack, onOpen, onPlay }: BoardProps) {
  const checks = useMemo(() => checkConditions(pack), [pack]);
  const listRef = useRef<HTMLOListElement>(null);
  /** The chapter held by the pointer, and the place it would take. */
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  const [said, setSaid] = useState('');
  const n = pack.chapters.length;

  const move = (from: number, to: number) => {
    if (to < 0 || to >= n || from === to) return;
    chapters.onMoveTo(from, to);
    setSaid(`${chapterTitle(pack.chapters[from])} is now chapter ${to + 1} of ${n}.`);
  };
  /** Where a card let go at this height would come to stand. */
  const placeAt = (y: number, from: number) => {
    const cards = [...(listRef.current?.children ?? [])].map((el) => el.getBoundingClientRect());
    const gap = cards.filter((r) => y > r.top + r.height / 2).length;
    return gap > from ? gap - 1 : gap;
  };

  return (
    <div className="ed-board">
      <div className="ed-board-main">
        <div className="ed-board-tools">
          <button type="button" className="ed-btn ed-btn-primary" onClick={() => onPlay(0)}>
            <EdIcon name="play" size={12} /> Play the whole campaign
          </button>
          <button type="button" className="ed-btn" onClick={chapters.onAdd}>
            <EdIcon name="plus" size={12} /> Add a chapter
          </button>
          <button type="button" className="ed-btn" title="Gives the chapters levels 0, 1, 2… in their order, as in the game’s own campaign" onClick={() => editPack(levelsByPosition)}>
            Levels by position
          </button>
        </div>
        <ol ref={listRef} className="ed-line" aria-label="Chapters in order">
          {pack.chapters.map((c, i) => (
            <Card
              // a moved card stays the same one, and keeps the keyboard's focus
              key={`${c.quest.id}:${pack.chapters.slice(0, i).filter((x) => x.quest.id === c.quest.id).length}`}
              pack={pack}
              i={i}
              check={checks[i]}
              isCurrent={i === current}
              isHeld={drag?.from === i}
              drop={drag && drag.to === i && drag.to !== drag.from ? (drag.to > drag.from ? 'after' : 'before') : null}
              edit={(change) => editPack((p) => ({ ...p, chapters: p.chapters.map((x, j) => (j === i ? change(x) : x)) }))}
              chapters={chapters}
              onMove={(to) => move(i, to)}
              onOpen={() => onOpen(i)}
              onPlay={() => onPlay(i)}
              grip={{
                onPointerDown: (e) => {
                  if (e.button !== 0) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setDrag({ from: i, to: i });
                },
                onPointerMove: (e) => drag && setDrag({ from: drag.from, to: placeAt(e.clientY, drag.from) }),
                onPointerUp: () => {
                  if (drag) move(drag.from, drag.to);
                  setDrag(null);
                },
                onPointerCancel: () => setDrag(null),
              }}
            />
          ))}
        </ol>
        <p className="ed-sr" role="status">{said}</p>
      </div>
      <Settings pack={pack} editPack={editPack} />
    </div>
  );
}

interface CardProps {
  pack: ScenarioPack;
  i: number;
  check: ConditionCheck;
  isCurrent: boolean;
  isHeld: boolean;
  drop: 'before' | 'after' | null;
  grip: Pick<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel'>;
  chapters: ChapterActions;
  edit(change: (c: ScenarioChapter) => ScenarioChapter): boolean;
  onMove(to: number): void;
  onOpen(): void;
  onPlay(): void;
}

function Card({ pack, i, check, isCurrent, isHeld, drop, grip, chapters, edit, onMove, onOpen, onPlay }: CardProps) {
  const c = pack.chapters[i];
  const s = chapterStats(c);
  const { errors, warnings } = countIssues(c);
  const title = chapterTitle(c);
  const branch = Boolean(c.when);
  const faults = check.problems.length > 0;
  const [open, setOpen] = useState(false);
  return (
    <li className={`ed-chapter ${branch ? 'is-branch' : ''} ${isCurrent ? 'is-current' : ''} ${isHeld ? 'is-held' : ''} ${drop ? `is-drop-${drop}` : ''}`}>
      <span className="ed-chapter-knot" aria-hidden="true">{i + 1}</span>
      <article className="ed-chapter-card" aria-label={`Chapter ${i + 1}: ${title}`}>
        <button
          type="button"
          className="ed-chapter-grip"
          aria-label={`Move ${title}: drag it, or use the up and down arrow keys`}
          title="Drag to move, or use the arrow keys"
          {...grip}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
            e.preventDefault();
            onMove(e.key === 'ArrowUp' ? i - 1 : i + 1);
          }}
        >
          <EdIcon name="grip" size={14} />
        </button>
        <button type="button" className="ed-chapter-map" aria-label={`Open ${title} in the editor`} onClick={onOpen}>
          <MiniMap quest={c.quest} />
        </button>
        <div className="ed-chapter-body">
          <h3>{title}</h3>
          <p className="ed-chapter-line">
            {BIOME_CATALOG[s.biome].label} · {OBJECTIVE_CATALOG[s.goal].label} · {s.w} × {s.h}
          </p>
          <dl className="ed-chapter-facts">
            <div><dt>Foes</dt><dd>{s.foes}</dd></div>
            <div><dt>Threat</dt><dd>{Math.round(s.threat)}</dd></div>
            <div><dt>Gold</dt><dd>{s.gold}</dd></div>
            <div><dt>Finds</dt><dd>{s.finds.toFixed(1)}{s.prize ? ' + prize' : ''}</dd></div>
            <div><dt>Rounds</dt><dd>~{s.rounds}</dd></div>
          </dl>
          <div className="ed-chapter-tags">
            {errors > 0 && <span className="ed-badge ed-badge-fail">{errors} {errors === 1 ? 'error' : 'errors'}</span>}
            {warnings > 0 && <span className="ed-badge ed-badge-warn">{warnings} {warnings === 1 ? 'warning' : 'warnings'}</span>}
            {errors + warnings === 0 && <span className="ed-badge ed-badge-ok">No issues</span>}
            <button type="button" className={`ed-badge ${faults ? 'ed-badge-fail' : branch ? 'ed-badge-info' : 'ed-badge-brass'}`} aria-expanded={open} onClick={() => setOpen(!open)}>
              {branch ? conditionText(pack, c) : 'Always played'} <EdIcon name={open ? 'up' : 'down'} size={10} />
            </button>
          </div>
        </div>
        <div className="ed-chapter-side">
          <label className="ed-chapter-level" title={LEVEL_HELP}>
            <span className="ed-label">Level</span>
            <select className="ed-select" value={c.quest.order} onChange={(e) => edit((x) => setLevel(x, Number(e.target.value)))}>
              {Array.from({ length: Math.max(TOP_LEVEL, c.quest.order) + 1 }, (_, k) => (
                <option key={k} value={k}>{k}</option>
              ))}
            </select>
          </label>
          <div className="ed-chapter-buttons">
            <button type="button" className="ed-btn ed-btn-sm" onClick={onOpen}>Open</button>
            <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" aria-label={`Play from ${title}`} title="Play from here" onClick={onPlay}>
              <EdIcon name="play" size={11} />
            </button>
            <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" aria-label={`Duplicate ${title}`} title="Duplicate" onClick={() => chapters.onDuplicate(i)}>
              <EdIcon name="copy" size={11} />
            </button>
            <button type="button" className="ed-btn ed-btn-sm ed-btn-icon ed-btn-danger" aria-label={`Delete ${title}`} title="Delete" disabled={pack.chapters.length < 2} onClick={() => chapters.onDelete(i)}>
              <EdIcon name="trash" size={11} />
            </button>
          </div>
        </div>
        {open && <ConditionEditor pack={pack} chapter={i} check={check} onChange={(when) => edit((x) => setCondition(x, when))} />}
        {!open && faults && <p className="ed-note is-error ed-chapter-fault"><EdIcon name="warn" size={12} /> {check.problems[0].message}</p>}
      </article>
    </li>
  );
}

function conditionText(pack: ScenarioPack, { when }: ScenarioChapter): string {
  const has = (when?.has ?? []).map((f) => factLabel(pack, f)).join(' and ');
  const not = (when?.not ?? []).map((f) => factLabel(pack, f)).join(' or ');
  return [has && `If ${has}`, not && `${has ? 'but not' : 'Unless'} ${not}`].filter(Boolean).join(', ');
}

function Settings({ pack, editPack }: Pick<BoardProps, 'pack' | 'editPack'>) {
  const s = campaignOf(pack);
  const patch = (p: Partial<typeof s>, key?: string) => editPack((x) => ({ ...x, campaign: { ...campaignOf(x), ...p } }), key);
  return (
    <section className="ed-board-side" aria-label="Campaign settings">
      <div className="ed-card">
        <h3 className="ed-card-title">Between the chapters</h3>
        <label className="ed-check">
          <span>A camp, with its traders</span>
          <input type="checkbox" checked={s.camp} onChange={(e) => patch({ camp: e.target.checked })} />
        </label>
      </div>
      <Tale label="Prologue" hint="Told before the first chapter" value={s.prologue} onChange={(prologue) => patch({ prologue }, 'campaign:prologue')} />
      <Tale label="Epilogue" hint="Told after the last one" value={s.epilogue} onChange={(epilogue) => patch({ epilogue }, 'campaign:epilogue')} />
    </section>
  );
}

function Tale({ label, hint, value, onChange }: { label: string; hint: string; value: LocaleText; onChange(v: LocaleText): void }) {
  return (
    <div className="ed-card">
      <h3 className="ed-card-title">{label}</h3>
      <p className="ed-hint">{hint}</p>
      {(['en', 'fr'] as const).map((lang) => (
        <textarea key={lang} className="ed-textarea" rows={4} lang={lang} aria-label={`${label} (${lang.toUpperCase()})`} placeholder={lang === 'en' ? 'English…' : 'Français…'} value={value[lang]} onChange={(e) => onChange({ ...value, [lang]: e.target.value })} />
      ))}
    </div>
  );
}
