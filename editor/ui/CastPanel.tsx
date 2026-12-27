// The Cast tab: what one game of the quest would draw (foes, chest finds, prize, traders' stock),
// shown on the map too, and what turns up over fifty games.

import { useEffect, useState, type ReactNode } from 'react';
import { HAUNT } from '../../src/content/bestiary/haunting';
import type { FindId } from '../../src/content/finds/finds';
import { gradeOf } from '../../src/content/finds/grades';
import { questDepth } from '../../src/content/depth';
import { isStoryFoe, type Cast } from '../../src/engine/casting';
import type { MonsterType, QuestDef } from '../../src/engine/types';
import { FIND_CATALOG, goodsLabel, HABITAT_LABELS, MONSTER_CATALOG, TRADER_CATALOG } from '../core/catalog';
import { castReport, catalogueModels, type CastReport, type Tally } from '../core/cast';
import { CreaturePicture, FindPicture, GradeBadge, TierBadge } from './Pickers';
import { EdIcon } from './icons';

const GAMES = 50;

interface CastPanelProps {
  quest: QuestDef;
  /** The seed's draw; null while the map is broken. */
  cast: Cast | null;
  seed: number;
  shown: boolean;
  onSeed(seed: number): void;
  onShown(v: boolean): void;
  onPlaytest(seed: number): void;
  onFocusTile(x: number, y: number): void;
}

function Row({ picture, name, badge, note, onClick }: { picture: ReactNode; name: string; badge?: ReactNode; note: string; onClick?(): void }) {
  const inner = (
    <>
      {picture}
      <span className="ed-ellipsis" style={{ flex: 1 }}>{name}</span>
      {badge}
      <span className="ed-palette-card-meta">{note}</span>
    </>
  );
  return onClick ? (
    <button type="button" className="ed-cast-row" onClick={onClick}>{inner}</button>
  ) : (
    <div className="ed-cast-row">{inner}</div>
  );
}

const foeRow = (type: MonsterType, note: string, key: string, onClick?: () => void) => (
  <Row key={key} picture={<CreaturePicture type={type} size={22} />} name={MONSTER_CATALOG[type].label} badge={<TierBadge tier={MONSTER_CATALOG[type].tier} />} note={note} onClick={onClick} />
);
const findRow = (id: FindId, note: string, key: string, onClick?: () => void) => (
  <Row key={key} picture={<FindPicture id={id} size={22} />} name={FIND_CATALOG[id].label} badge={<GradeBadge grade={gradeOf(id)} />} note={note} onClick={onClick} />
);

function Tallies<T extends string>({ title, list, games, row }: { title: string; list: Tally<T>; games: number; row(id: T, note: string, key: string): ReactNode }) {
  const [all, setAll] = useState(false);
  if (!list.length) return null;
  return (
    <div>
      <div className="ed-section-label">{title} ({list.length})</div>
      {(all ? list : list.slice(0, 8)).map((t) => row(t.id, `${Math.round((t.games / games) * 100)}%`, t.id))}
      {list.length > 8 && (
        <button type="button" className="ed-btn ed-btn-ghost ed-btn-sm" onClick={() => setAll((a) => !a)}>
          {all ? 'Show fewer' : `Show all ${list.length}`}
        </button>
      )}
    </div>
  );
}

export function CastPanel({ quest, cast, seed, shown, onSeed, onShown, onPlaytest, onFocusTile }: CastPanelProps) {
  const [report, setReport] = useState<CastReport | null>(null);
  // a report is about the quest as it was
  useEffect(() => setReport(null), [quest]);

  if (!cast) return <div className="ed-card">Some monsters stand off the map: fix them first.</div>;
  const story = new Set(quest.monsters.filter(isStoryFoe).map((m) => `${m.x},${m.y}`));
  const models = catalogueModels(quest, cast);
  const removed = quest.monsters.length - cast.monsters.length;

  return (
    <>
      <div className="ed-card">
        <div className="ed-card-head">
          <span className="ed-card-title">Cast preview</span>
          <button type="button" className={`ed-btn ed-btn-sm ${shown ? 'is-on' : ''}`} aria-pressed={shown} onClick={() => onShown(!shown)}>
            <EdIcon name="eye" size={12} /> {shown ? 'On the map' : 'Show on map'}
          </button>
        </div>
        <div className="ed-hint">
          What the game of this seed draws. The playtest and the balance simulator meet the same for the same seed.
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          <button type="button" className="ed-btn ed-btn-sm" aria-label="Previous seed" disabled={seed <= 1} onClick={() => onSeed(seed - 1)}>−</button>
          <input className="ed-input ed-mono" aria-label="Cast seed" type="number" min={1} value={seed} onChange={(e) => onSeed(Math.max(1, Math.floor(Number(e.target.value)) || 1))} />
          <button type="button" className="ed-btn ed-btn-sm" aria-label="Next seed" onClick={() => onSeed(seed + 1)}>+</button>
          <button type="button" className="ed-btn ed-btn-sm" title="A seed at random" aria-label="Random seed" onClick={() => onSeed(1 + Math.floor(Math.random() * 99999))}>
            <EdIcon name="cast" size={12} />
          </button>
          <button type="button" className="ed-btn ed-btn-sm" title="Playtest this seed" onClick={() => onPlaytest(seed)}>
            <EdIcon name="play" size={10} /> Play
          </button>
        </div>
        <div className="ed-hint">
          Depth {questDepth(quest)} · {cast.habitats.length ? `held by: ${cast.habitats.map((h) => HABITAT_LABELS[h]).join(', ')}` : 'no habitats: every foe is as placed'}
        </div>
        <div className="ed-hint" style={models > HAUNT.figures ? { color: 'var(--ed-warn)' } : undefined}>
          {models} catalogue model{models === 1 ? '' : 's'} to load
        </div>
      </div>

      <div className="ed-card">
        <div className="ed-section-label">Foes ({cast.monsters.length}{removed > 0 ? `, ${removed} fewer than placed` : ''})</div>
        {cast.monsters.map((m, i) => foeRow(m.type, story.has(`${m.x},${m.y}`) ? 'story' : `${m.x},${m.y}`, String(i), () => onFocusTile(m.x, m.y)))}
        {foeRow(cast.wanderer, 'wanderer', 'wanderer')}
      </div>

      <div className="ed-card">
        <div className="ed-section-label">Finds in chests</div>
        {cast.chests.flatMap((c, i) => (c.finds ?? []).map((id, j) => findRow(id, `${c.x},${c.y}`, `${i}:${j}`, () => onFocusTile(c.x, c.y))))}
        {!cast.chests.some((c) => c.finds?.length) && <div className="ed-hint">None this time.</div>}
        <div className="ed-section-label">Prize</div>
        {cast.prize ? findRow(cast.prize, 'prize', 'prize') : <div className="ed-hint">No prize.</div>}
      </div>

      {cast.traders.map((t) => (
        <div key={t.id} className="ed-card">
          <div className="ed-section-label">{TRADER_CATALOG[t.trader].label} ({t.x},{t.y})</div>
          {t.stock.map((o, i) =>
            'find' in o.goods ? (
              findRow(o.goods.find, `${o.price}g`, String(i))
            ) : (
              <Row key={i} picture={null} name={goodsLabel(o.goods)} note={`${o.price}g`} />
            )
          )}
        </div>
      ))}

      <div className="ed-card">
        <div className="ed-card-head">
          <span className="ed-card-title">Over {GAMES} games</span>
          <button type="button" className="ed-btn ed-btn-sm" onClick={() => setReport(castReport(quest, GAMES))}>
            <EdIcon name="refresh" size={12} /> Report
          </button>
        </div>
        {!report && <div className="ed-hint">Draws seeds 1 to {GAMES} and says what may turn up.</div>}
        {report && (
          <>
            <div style={{ fontSize: '0.71875rem' }}>
              Catalogue models a game: {report.models.min} to {report.models.max}, {report.models.mean.toFixed(1)} on average.
            </div>
            {report.models.over.length > 0 ? (
              <div role="alert" style={{ fontSize: '0.71875rem', color: 'var(--ed-warn)' }}>
                {report.models.over.length} of {report.games} games need more than {report.models.limit} models, which is heavy for a phone
                (seeds {report.models.over.slice(0, 6).join(', ')}{report.models.over.length > 6 ? '…' : ''}). Use fewer kinds of story foes or trigger spawns.
              </div>
            ) : (
              <div className="ed-hint">Never above {report.models.limit}, the most a phone should hold.</div>
            )}
            <div style={{ fontSize: '0.71875rem' }}>Finds in chests a game: {report.findsPerGame.toFixed(1)}</div>
            <Tallies title="Foes met" list={report.foes} games={report.games} row={foeRow} />
            <Tallies title="Wanderers" list={report.wanderers} games={report.games} row={foeRow} />
            <Tallies title="Chest finds" list={report.finds} games={report.games} row={findRow} />
            <Tallies title="Prizes" list={report.prizes} games={report.games} row={findRow} />
            <Tallies title="Finds for sale" list={report.stock} games={report.games} row={findRow} />
          </>
        )}
      </div>
    </>
  );
}
