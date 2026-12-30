// The company's book (game/book.ts): the creatures met, each on a turning stand; the finds; the
// deeds; and the best of every quest. One book for all the save slots.
import { useEffect, useMemo, useRef, useState } from 'react';
import { DEED_IDS } from '../../content/deeds';
import { FIND_IDS, type FindId } from '../../content/finds/finds';
import { gradeOf } from '../../content/finds/grades';
import { isAwake } from '../../content/finds/sum';
import { MONSTERS } from '../../content/monsters';
import { leavesAlways, trophyOf } from '../../content/trophies';
import { REGION_LIST } from '../../content/world/regions';
import type { MonsterType, PartyHero } from '../../engine/types';
import { audio } from '../../game/audio';
import { kindsIn, loadBook, slainIn, type Book } from '../../game/book';
import { useSettings } from '../../game/settings';
import { getLang, t } from '../../i18n';
import { useLang } from '../useLang';
import { createFigureStand, type FigureStand } from '../../render/figureStand';
import { DEED_ICON } from '../camp/deedIcons';
import { foeBehaviour } from '../contentText';
import { NewMark } from '../forge/grade';
import { Icon, type IconName } from '../forge/icons';
import { FindArt, PartArt } from '../forge/itemArt';
import { partName } from '../orders/parts';
import { ScreenHeader, StatSocket } from '../forge/screen';
import { FindLines } from '../finds/FindLines';
import { landName, storyName } from '../lands';
import { RelicShelf, SetShelf } from './journal/shelves';
import { useMenuStage, useShort } from '../stage/menuStage';
import { cap, questT } from '../text';

const TABS = ['foes', 'finds', 'deeds', 'records'] as const;
type Tab = (typeof TABS)[number];
const TAB_ICON: Record<Tab, IconName> = { foes: 'skull', finds: 'bag', deeds: 'crown', records: 'hourglass' };

const KINDS = Object.keys(MONSTERS) as MonsterType[];

/** The creature on its stand: drag to turn it, tap to see it strike. */
function Stand({ type }: { type: MonsterType }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stand = useRef<FigureStand | null>(null);
  const { reducedMotion } = useSettings();
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  useEffect(() => {
    try {
      stand.current = createFigureStand(canvas.current!, { reducedMotion });
    } catch {
      setState('failed');
      return;
    }
    const ro = new ResizeObserver(() => stand.current?.resize());
    ro.observe(canvas.current!);
    return () => {
      ro.disconnect();
      stand.current?.dispose();
      stand.current = null;
    };
  }, [reducedMotion]);
  useEffect(() => {
    let live = true;
    setState('loading');
    stand.current?.show(type).then(
      () => live && setState('ready'),
      () => live && setState('failed')
    );
    return () => {
      live = false;
    };
  }, [type, reducedMotion]);
  const drag = useRef<{ x: number; moved: number } | null>(null);
  return (
    <div className="relative min-h-0 w-full flex-1">
      <canvas
        key={String(reducedMotion)}
        ref={canvas}
        className="absolute inset-0 h-full w-full cursor-grab touch-pan-y"
        role="img"
        aria-label={cap(t(`monster.${type}`))}
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, moved: 0 };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          stand.current?.turn((e.clientX - d.x) * 0.012);
          d.moved += Math.abs(e.clientX - d.x);
          d.x = e.clientX;
        }}
        onPointerUp={() => {
          if (drag.current && drag.current.moved < 6) stand.current?.strike();
          drag.current = null;
        }}
        onPointerCancel={() => (drag.current = null)}
      />
      {state !== 'ready' && <p className="absolute inset-0 flex items-center justify-center text-[0.86rem] text-[#a8977a] italic">{t(state === 'loading' ? 'misc.loadingFigures' : 'journal.noFigure')}</p>}
    </div>
  );
}

/** A list on the left and the chosen entry on the right; on a phone upright, one above the other. */
function Split({ list, page }: { list: React.ReactNode; page: React.ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col-reverse gap-3 sm:flex-row [@media(max-height:520px)]:flex-row">
      <div className="scroll-y min-h-0 flex-1 pr-1 sm:max-w-[46%] [@media(max-height:520px)]:max-w-[46%]">{list}</div>
      <div className="flex min-h-0 basis-[50%] flex-col sm:flex-1 sm:basis-0 [@media(max-height:520px)]:flex-1 [@media(max-height:520px)]:basis-0">{page}</div>
    </div>
  );
}

function Foes({ book, met }: { book: Book; met: readonly MonsterType[] }) {
  const first = met[0];
  const known = useMemo(
    () => KINDS.filter((m) => book.foes[m] !== undefined).sort((a, b) => t(`monster.${a}`).localeCompare(t(`monster.${b}`), getLang())),
    [book]
  );
  const [sel, setSel] = useState<MonsterType | null>(first ?? known[0] ?? null);
  // the page opens on the first of those just met: the list shows it too
  const into = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    into.current?.scrollIntoView({ block: 'nearest' });
  }, []);
  if (!sel) return <Nothing text={t('journal.noFoes')} />;
  const m = MONSTERS[sel];
  return (
    <Split
      list={
        <>
          <Progress n={known.length} of={KINDS.length} text={t('journal.foesMet', { n: known.length, of: KINDS.length })} />
          <ul className="grid gap-1 [@media(min-width:1000px)]:grid-cols-2">
            {known.map((k) => (
              <li key={k}>
                <button ref={k === first ? into : undefined} className={`f-choice flex min-h-11 w-full items-center gap-2 px-3 py-1 text-left ${k === sel ? 'is-on' : ''}`} aria-pressed={k === sel} onClick={() => { audio.play('page'); setSel(k); }}>
                  <span className="min-w-0 flex-1 font-display text-[0.84rem] leading-tight font-bold text-[#f0dcb4]">{cap(t(`monster.${k}`))} {met.includes(k) && <NewMark />}</span>
                  <span className="f-num flex shrink-0 items-center gap-1 text-[0.74rem] text-[#b8a582]">
                    <Icon name="skull" size={11} />
                    {book.foes[k]}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      }
      page={
        <article className="f-socket flex min-h-0 flex-1 flex-col gap-1.5 !px-5 !pt-3 !pb-5">
          <Stand type={sel} />
          <div className="scroll-y max-h-[46%] shrink-0 [@media(max-height:520px)]:max-h-[56%]">
            <h2 className="f-title text-[1.1rem] leading-tight">{cap(t(`monster.${sel}`))}</h2>
            <p className="my-1 flex flex-wrap gap-x-3 border-y border-white/10 py-1 font-display text-[0.74rem] tracking-[0.04em] text-[#d6c4a1]">
              <span>{t('stat.body')} {m.body}</span>
              <span>{t('stat.abbr.attack')} {m.atk}</span>
              <span>{t('stat.abbr.defence')} {m.def}</span>
              <span>{t('stat.abbr.mind')} {m.mind}</span>
              <span>{t('stat.abbr.speed')} {m.speed}</span>
            </p>
            <p className="my-1.5 flex items-center gap-2 text-[0.84rem] leading-tight text-[#e8c27a]">
              <PartArt id={trophyOf(sel)} size={30} />
              {t(leavesAlways(sel) ? 'journal.leaves.always' : 'journal.leaves', { trophy: partName(trophyOf(sel)) })}
            </p>
            <p className="text-[0.86rem] leading-snug text-[#e3d3b4]">{foeBehaviour(sel)}</p>
            <p className="mt-1 text-[0.8rem] text-[#a8977a] italic">{t('journal.felled', { n: book.foes[sel]! })}</p>
          </div>
        </article>
      }
    />
  );
}

const VIEWS = ['all', 'sets', 'relics'] as const;
type View = (typeof VIEWS)[number];

/** Every find brought home, or by its set, or the relics alone. */
function Finds({ book, party }: { book: Book; party: readonly PartyHero[] }) {
  const [view, setView] = useState<View>('all');
  const found = useMemo(() => new Set(book.finds), [book]);
  return (
    <>
      <div className="mb-2.5 flex shrink-0 gap-1.5" role="group" aria-label={t('find.show')}>
        {VIEWS.map((v) => (
          <button key={v} className={`f-choice min-h-11 flex-1 px-2 text-center font-display text-[0.8rem] font-bold sm:flex-none sm:px-5 ${v === view ? 'is-on' : ''}`} aria-pressed={v === view} onClick={() => { audio.play('click'); setView(v); }}>
            {t(`journal.show.${v}`)}
          </button>
        ))}
      </div>
      {view === 'all' && <EveryFind book={book} party={party} />}
      {view === 'sets' && <SetShelf found={found} party={party} />}
      {view === 'relics' && <RelicShelf found={found} party={party} />}
    </>
  );
}

function EveryFind({ book, party }: { book: Book; party: readonly PartyHero[] }) {
  const awake = (id: FindId) => party.some((h) => isAwake(h, id));
  const known = useMemo(() => FIND_IDS.filter((id) => book.finds.includes(id)), [book]);
  const [sel, setSel] = useState<FindId | null>(known[0] ?? null);
  if (!sel) return <Nothing text={t('journal.noFinds')} />;
  return (
    <Split
      list={
        <>
          <Progress n={known.length} of={FIND_IDS.length} text={t('journal.findsMet', { n: known.length, of: FIND_IDS.length })} />
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(56px,1fr))] gap-1.5">
            {known.map((id) => (
              <li key={id}>
                <button className={`f-choice flex aspect-square w-full items-center justify-center p-0 ${id === sel ? 'is-on' : ''}`} aria-pressed={id === sel} aria-label={t('grade.named', { item: t(`item.${id}.name`), grade: t(`grade.${gradeOf(id)}`) })} title={t(`item.${id}.name`)} onClick={() => { audio.play('click'); setSel(id); }}>
                  <FindArt id={id} size={46} awake={awake(id)} />
                </button>
              </li>
            ))}
          </ul>
        </>
      }
      page={
        <article className="f-socket scroll-y flex min-h-0 flex-1 flex-col items-center gap-3 px-4 py-4 text-center">
          <FindArt id={sel} size={96} awake={awake(sel)} />
          <h2 className="f-title text-[1.15rem] leading-tight">{t(`item.${sel}.name`)}</h2>
          <div className="flex max-w-sm flex-col items-center gap-2">
            <FindLines key={sel} id={sel} party={party} />
          </div>
        </article>
      }
    />
  );
}

function Deeds({ book }: { book: Book }) {
  const earned = DEED_IDS.filter((id) => book.deeds[id] !== undefined);
  return (
    <div className="scroll-y min-h-0 flex-1 pr-1">
      <Progress n={earned.length} of={DEED_IDS.length} text={t('journal.deedsDone', { n: earned.length, of: DEED_IDS.length })} />
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {[...earned, ...DEED_IDS.filter((id) => book.deeds[id] === undefined)].map((id) => {
          const at = book.deeds[id];
          return (
            <li key={id} className={`f-socket flex items-center gap-3 px-3 py-2.5 ${at === undefined ? 'opacity-75 saturate-50' : ''}`}>
              <Icon name={at === undefined ? 'lock' : DEED_ICON[id]} size={26} className={`shrink-0 ${at === undefined ? 'text-[#7d6f5d]' : 'text-[#ffcf7a]'}`} />
              <span className="min-w-0">
                <span className="block font-display text-[0.92rem] leading-tight font-bold text-[#f0dcb4]">{t(`deed.${id}`)}</span>
                <span className="block text-[0.82rem] leading-snug text-[#cdbb98]">{t(`deed.${id}.desc`)}</span>
                {at !== undefined && <span className="block text-[0.72rem] text-[#a8977a] italic">{new Date(at).toLocaleDateString(getLang(), { day: 'numeric', month: 'long', year: 'numeric' })}</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Records({ book }: { book: Book }) {
  const days = Object.entries(book.days).sort(([a], [b]) => (a < b ? 1 : -1));
  const delves = Object.values(book.delves).reduce((n, k) => n + k, 0);
  return (
    <div className="scroll-y min-h-0 flex-1 pr-1">
      <dl className="mb-4 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        <StatSocket label={t('result.slain')} value={slainIn(book)} />
        <StatSocket label={t('journal.kinds')} value={kindsIn(book)} />
        <StatSocket label={t('journal.bosses')} value={book.bosses} />
        <StatSocket label={t('journal.delves')} value={delves} />
      </dl>
      {/* each land's story: Harrow Vale's always, another's once something of it is won */}
      {REGION_LIST.filter((r) => r.id === 'vale' || r.chapters.some((q) => book.quests[q.id])).map(({ id, chapters }) => (
        <section key={id}>
          <h2 className="f-kicker mb-1.5">{id === 'vale' ? t('campaign.title') : `${landName(id)} · ${storyName(id)}`}</h2>
          <ul className="mb-4 grid gap-1.5 sm:grid-cols-2">
            {chapters.map((q) => {
              const r = book.quests[q.id];
              return (
                <li key={q.id} className={`f-socket flex items-center gap-2 px-3 py-2 text-[0.84rem] ${r ? '' : 'opacity-75'}`}>
                  <span className="min-w-0 flex-1 font-display leading-tight font-bold text-[#f0dcb4]">{questT(q.id, 'title')}</span>
                  {r ? (
                    <span className="f-num flex shrink-0 gap-3 text-[#d6c4a1]">
                      <span title={t('journal.bestRounds')} className="flex items-center gap-1"><Icon name="hourglass" size={12} label={t('journal.bestRounds')} />{r.rounds}</span>
                      <span title={t('journal.bestFalls')} className="flex items-center gap-1"><Icon name="heart" size={12} label={t('journal.bestFalls')} />{r.falls}</span>
                    </span>
                  ) : (
                    <span className="text-[#a8977a]">—</span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <h2 className="f-kicker mb-1.5">{t('daily.title')}</h2>
      {days.length ? (
        <ul className="grid gap-1.5 sm:grid-cols-2">
          {days.slice(0, 30).map(([day, d]) => (
            <li key={day} className="f-socket flex items-center gap-2 px-3 py-2 text-[0.84rem]">
              <span className="min-w-0 flex-1 text-[#e3d3b4]">{new Date(`${day}T12:00`).toLocaleDateString(getLang(), { weekday: 'short', day: 'numeric', month: 'long' })}</span>
              {d.won && <Icon name="check" size={14} className="text-[#d9a35a]" label={t('campaign.done')} />}
              <span className="f-num font-bold text-[#ffcf7a]">{d.best}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[0.88rem] text-[#cdbb98] italic">{t('journal.noDays')}</p>
      )}
    </div>
  );
}

const Nothing = ({ text }: { text: string }) => <p className="flex flex-1 items-center justify-center px-6 text-center text-[0.98rem] text-balance text-[#cdbb98] italic">{text}</p>;

function Progress({ n, of, text }: { n: number; of: number; text: string }) {
  return (
    <div className="mb-2.5">
      <p className="mb-1 text-[0.82rem] text-[#cdbb98]">{text}</p>
      <span className="block h-1.5 overflow-hidden bg-black/70 shadow-[inset_0_1px_2px_#000]" aria-hidden="true">
        <span className="block h-full bg-[linear-gradient(180deg,#ffe9a0,#b8862a)]" style={{ width: `${(100 * n) / of}%` }} />
      </span>
    </div>
  );
}

/** `met`: the creatures just met, marked new, the first of them open; `party`: the company of the campaign, whose sets and deeds are shown; `back`: where its back button leads, when it is not the menu. */
export function JournalScreen({ onBack, met = [], party = [], back }: { onBack(): void; met?: readonly MonsterType[]; party?: readonly PartyHero[]; back?: string }) {
  useLang();
  useMenuStage('gate');
  const short = useShort();
  const [book] = useState(loadBook);
  const [tab, setTab] = useState<Tab>('foes');
  return (
    <div className="forge-ui relative flex h-full w-full flex-col">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_40%,rgba(8,6,5,0.6)_15%,rgba(8,6,5,0.92)_85%)]" />
      <div className={`relative px-4 ${short ? 'flex items-center justify-between gap-3' : ''}`}>
        <ScreenHeader kicker={t('journal.kicker')} title={t('journal.title')} onBack={onBack} back={back} />
        <div role="tablist" aria-label={t('journal.title')} className={`grid grid-cols-4 gap-1.5 ${short ? 'pt-3' : 'mx-auto mt-3 max-w-3xl'}`}>
          {TABS.map((id) => (
            <button key={id} role="tab" aria-selected={tab === id} className={`f-choice flex min-h-11 items-center justify-center gap-1.5 px-1 font-display text-[0.78rem] font-bold max-[430px]:text-[0.7rem] max-[430px]:tracking-tight sm:px-4 sm:text-[0.86rem] ${tab === id ? 'is-on' : ''}`} onClick={() => { audio.play('page'); setTab(id); }}>
              <Icon name={TAB_ICON[id]} size={15} className={short ? 'hidden' : 'max-[430px]:hidden'} />
              {t(`journal.tab.${id}`)}
            </button>
          ))}
        </div>
      </div>
      <div className="relative mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col px-4 pt-3" style={{ paddingBottom: 'calc(var(--safe-bottom) + 12px)' }}>
        {tab === 'foes' && <Foes book={book} met={met} />}
        {tab === 'finds' && <Finds book={book} party={party} />}
        {tab === 'deeds' && <Deeds book={book} />}
        {tab === 'records' && <Records book={book} />}
      </div>
    </div>
  );
}
