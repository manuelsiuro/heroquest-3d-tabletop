// The company's logbook (engine/logbook.ts), a dialog over the camp, the map or a quest: what to do now,
// the story so far, the promises and what the company was told of. The player's book for all their
// companies is another thing: the collection (screens/Journal.tsx).
import { useEffect, useState, type ReactNode } from 'react';
import type { PairId } from '../../content/bonds';
import { questById } from '../../content/quests';
import type { TaleKind } from '../../content/world/log';
import type { PlaceId } from '../../content/world/places';
import { regionIn, regionNaming } from '../../content/world/regions';
import { endingKey } from '../../content/world/regions/keys';
import type { Campaign } from '../../engine/campaign';
import { ledgerWaits } from '../../engine/ending';
import type { Errand } from '../../engine/journey';
import { heldWith, pouchOf } from '../../engine/orders';
import { allRead, logbookOf, type LeadLine, type Logbook as Book, type PromiseLine, type TaleLine } from '../../engine/logbook';
import type { GameState } from '../../engine/types';
import { audio } from '../../game/audio';
import { landKey, t, useLang } from '../../i18n';
import { Modal } from '../components/Modal';
import { Icon, type IconName } from '../forge/icons';
import { keyOf } from '../hud/keys';
import { TraderPortrait } from '../market/Trader';
import { objectiveProgress } from '../objective';
import { orderWords } from '../orders/parts';
import { useShort } from '../stage/menuStage';
import { chapterName, pairName, questT } from '../text';
import { errandTitle, errandWords, questNamed, storyOver } from '../vale/Errands';
import { newsAnywhere } from '../vale/guide';

const TABS = ['tales', 'promises', 'leads'] as const;
type Tab = (typeof TABS)[number];

const KIND_ICON: Record<TaleKind, IconName> = { chapter: 'flame', victory: 'swords', choice: 'hand', kept: 'heart', meeting: 'speech', work: 'shield', echo: 'forward', back: 'skull', bond: 'flame', relic: 'spark' };

/** The words of a fact's line (`won:flour`: `tale.won.flour`). */
const wordsOf = (kind: 'tale' | 'todo', fact: string) => t(`${kind}.${fact.replaceAll(':', '.')}`);

/** What stands over a line of the story: the quest it was, or its sort. */
function headOf({ id, kind }: TaleLine): string {
  const name = id.slice(id.indexOf(':') + 1);
  if (kind === 'chapter') return `${chapterName(name)} · ${questT(name, 'title')}`;
  const sort = t(`logbook.kind.${kind}`);
  if (kind === 'bond') return `${sort} · ${pairName(name as PairId)}`;
  return kind === 'victory' || kind === 'back' ? `${sort} · ${questT(questNamed(name), 'title')}` : sort;
}

function rewardWords({ reward }: PromiseLine): string {
  if (!reward) return t('logbook.reward.none');
  const items = [...new Set(reward.items)].map((it) => {
    const n = reward.items.filter((x) => x === it).length;
    return `${t(`item.${it}.name`)}${n > 1 ? ` ×${n}` : ''}`;
  });
  return t('logbook.reward', { what: [...(reward.gold ? [t('talk.gold', { n: reward.gold })] : []), ...items].join(' · ') });
}

const New = ({ dark }: { dark?: boolean }) => (
  <span className={`f-num mr-1 inline-block rounded-sm px-1.5 align-middle text-[0.66rem] leading-[1.5] font-bold ${dark ? 'bg-[#7a2a0c] text-[#ffe9c8]' : 'bg-[#ff8a3a] text-[#1c0d04]'}`}>{t('logbook.new')}</span>
);

/** A line that shows its place on the map with a tap, where there is one to show. */
function Row({ at, onPlace, done, face, children }: { at?: PlaceId; onPlace?(p: PlaceId): void; done?: boolean; face: ReactNode; children: ReactNode }) {
  const body = (
    <>
      {face}
      <span className="min-w-0 flex-1 text-[0.92rem] leading-snug text-[#e3d3b4]">{children}</span>
    </>
  );
  const look = `flex min-h-12 w-full items-start gap-3 px-3 py-2 text-left ${done ? 'opacity-75' : ''}`;
  if (!at || !onPlace || done) return <div className={`f-socket ${look}`}>{body}</div>;
  const show = t('logbook.show', { place: t(`place.${at}.name`) });
  return (
    <button className={`f-choice ${look}`} title={show} onClick={() => onPlace(at)}>
      {body}
      <Icon name="map" size={17} label={show} className="mt-1 shrink-0 text-[#d9a35a]" />
    </button>
  );
}

const Heading = ({ children }: { children: ReactNode }) => <h3 className="f-kicker mt-3 mb-1.5 !text-[0.7rem]">{children}</h3>;
const Blank = ({ text }: { text: string }) => <p className="px-4 py-8 text-center text-[0.95rem] text-balance text-[#cdbb98] italic">{text}</p>;

function Tales({ tales }: { tales: TaleLine[] }) {
  // (an old campaign opened for the first time: nothing stands out when all of it is new)
  const some = tales.some((x) => !x.fresh);
  if (!tales.length) return <Blank text={t('logbook.noTales')} />;
  return (
    <ol className="f-sheet flex flex-col gap-3.5 px-5 py-5">
      {tales.map((x) => (
        <li key={x.id} className="flex items-start gap-3">
          <Icon name={KIND_ICON[x.kind]} size={17} className="mt-0.5 shrink-0 text-[#7a2a0c]" />
          <div className="min-w-0 flex-1">
            <p className="flex items-baseline gap-2 font-display text-[0.78rem] leading-tight font-bold tracking-[0.04em] text-[#7a2a0c]">
              <span className="min-w-0 flex-1">
                {headOf(x)}
                {some && x.fresh && <> <New dark /></>}
              </span>
              {x.day > 0 && <span className="shrink-0 font-normal">{t('vale.day', { n: x.day })}</span>}
            </p>
            <p className="mt-0.5 text-[1rem] leading-snug">{wordsOf('tale', x.id)}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

function PromiseRow({ p, onPlace }: { p: PromiseLine; onPlace?(at: PlaceId): void }) {
  const folk = t(`folk.${p.folk}.name`);
  const place = p.at && t(`place.${p.at}.name`);
  const settled = p.state === 'settled';
  return (
    <Row at={p.at} onPlace={onPlace} done={settled} face={<TraderPortrait id={p.folk} size={40} />}>
      <span className="block font-display text-[0.92rem] leading-tight font-bold text-[#f0dcb4]">
        {settled && <Icon name="check" size={13} className="mr-1.5 inline-block text-[#d9a35a]" />}
        {errandTitle(p.quest)}
        {p.fresh && <> <New /></>}
      </span>
      <span className="block text-[0.82rem] text-[#a8977a]">
        {t(p.later ? landKey('vale.promise.later', regionNaming(p.quest)?.id) : 'vale.promise.open', { folk })}
        {place && ` · ${place}`}
      </span>
      {!settled && (
        <>
          <span className="mt-0.5 block">{p.state === 'due' ? t('vale.promise.pay', { folk, place: place ?? '' }) : p.step ? wordsOf('todo', p.step) : questT(questNamed(p.quest), 'goal')}</span>
          <span className="block text-[0.84rem] text-[#e8c27a]">{rewardWords(p)}</span>
        </>
      )}
    </Row>
  );
}

function LeadRow({ l, onPlace }: { l: LeadLine; onPlace?(at: PlaceId): void }) {
  return (
    <Row at={l.at} onPlace={onPlace} done={l.struck} face={l.who ? <TraderPortrait id={l.who} size={36} /> : <Icon name="search" size={20} className="m-2 shrink-0 text-[#d9a35a]" />}>
      {l.struck ? <s className="decoration-[#d9a35a]">{t(`lead.${l.id}`)}</s> : t(`lead.${l.id}`)}
      {l.fresh && !l.struck && <> <New /></>}
      {l.at && !l.struck && <span className="block text-[0.82rem] text-[#a8977a]">{t(`place.${l.at}.name`)}</span>}
    </Row>
  );
}

/** What to do now: the quest under way, else the story's next chapter and a promise that is nearer; and the order the company works towards. */
function Now({ campaign, book, quest, inside, short, onPlace, onEnding }: { campaign: Campaign; book: Book; quest: GameState | null; inside: boolean; short: boolean; onPlace?(at: PlaceId): void; /** To the last choice. */ onEnding?(): void }) {
  const { story, aside } = book;
  const ledger = ledgerWaits(campaign);
  const pouch = pouchOf(campaign);
  const { goal } = pouch;
  const under = quest && !questById(quest.questId).peaceful ? quest : null;
  const line = (icon: IconName, head: string, words?: string, at?: PlaceId, act = at && onPlace && { go: () => onPlace(at), icon: 'map' as IconName, label: t('logbook.show', { place: t(`place.${at}.name`) }) }) => {
    const body = (
      <>
        <Icon name={icon} size={18} className="mt-0.5 shrink-0 text-[#ff9a4a]" />
        <span className="min-w-0 flex-1 leading-snug">
          <span className="block font-display text-[0.9rem] leading-tight font-bold text-[#ffe2ac]">{head}</span>
          {words && <span className={`block text-[0.88rem] text-[#e3d3b4] ${short ? 'line-clamp-2' : ''}`}>{words}</span>}
        </span>
      </>
    );
    const look = 'flex min-h-11 w-full items-start gap-2.5 px-3 py-1.5 text-left';
    return act ? (
      <button className={`f-choice ${look}`} title={act.label} onClick={act.go}>
        {body}
        <Icon name={act.icon} size={16} label={act.label} className="mt-1 shrink-0 text-[#d9a35a]" />
      </button>
    ) : (
      <div className={look}>{body}</div>
    );
  };
  const chapter = (e: Errand) => line('flame', errandWords(e), `${errandTitle(e.quest)}. ${questT(e.quest, 'goal')}`, e.at);
  return (
    <section className="f-socket min-w-0 flex-1 px-1.5 py-1.5">
      <h3 className="f-kicker mt-1 mb-0.5 px-3 !text-[0.68rem] !text-[#ff9a4a]">{t('logbook.now')}</h3>
      {under && line('swords', `${t(inside ? 'logbook.quest' : 'vale.away')} · ${questT(under.questId, 'title')}`, objectiveProgress(under) ?? questT(under.questId, 'goal'))}
      {story ? story.quest !== under?.questId && !(under && short) && chapter(story) : !under && line('flame', t(ledger ? endingKey(regionIn(campaign), 'open') : 'vale.story'), storyOver(campaign), undefined, ledger && onEnding ? { go: onEnding, icon: 'forward', label: t('ending.decideNow') } : undefined)}
      {goal && !(under && short) && line('hand', `${t('order.isGoal')} · ${t(`item.${goal}.name`)}`, orderWords(goal, heldWith(pouch, quest?.hunt?.got)))}
      {aside && !under && !short && line('forward', `${t('logbook.aside')} · ${errandTitle(aside.quest)}`, undefined, aside.at)}
    </section>
  );
}

export function Logbook(props: {
  campaign: Campaign;
  /** The quest under way, if any: what was said in it counts already. */
  quest: GameState | null;
  /** The logbook is open over that quest. */
  inside: boolean;
  /** Everything in it was read. */
  onRead(c: Campaign): void;
  /** Shows a place on the land's map. */
  onPlace(p: PlaceId): void;
  /** To the last choice, while it waits. */
  onEnding(): void;
  /** To the player's book for all their companies (not from the middle of a quest). */
  onCollection?(): void;
  onClose(): void;
}) {
  useLang();
  const short = useShort();
  // the page as it was opened: reading it takes the marks off the quill, not off the lines
  const [book] = useState(() => logbookOf(props.campaign, props.quest?.facts));
  const [tab, setTab] = useState<Tab>(() => TABS.find((id) => book[id].some((x) => x.fresh)) ?? 'tales');
  useEffect(() => {
    const read = allRead(props.campaign, props.quest?.facts);
    if (read !== props.campaign) props.onRead(read);
    // once, as it opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // the map waits for a quest to be over
  const onPlace = props.quest ? undefined : props.onPlace;
  const owed = book.promises.filter((p) => p.state !== 'settled');
  const settled = book.promises.filter((p) => p.state === 'settled');
  const open = book.leads.filter((l) => !l.struck);
  const struck = book.leads.filter((l) => l.struck);
  const count: Record<Tab, number> = { tales: 0, promises: owed.length, leads: open.length };

  const tabs = (
    <div role="tablist" aria-label={t('logbook.title')} className={`grid grid-cols-3 gap-1.5 ${short ? 'w-[52%] shrink-0' : 'mt-2'}`}>
      {TABS.map((id) => (
        <button
          key={id}
          role="tab"
          aria-selected={tab === id}
          className={`f-choice relative flex min-h-11 items-center justify-center gap-1 px-1 text-center font-display text-[0.8rem] leading-tight font-bold max-[430px]:text-[0.72rem] max-[430px]:tracking-tight ${tab === id ? 'is-on' : ''}`}
          onClick={() => {
            audio.play('page');
            setTab(id);
          }}
        >
          {t(`logbook.tab.${id}`)}
          {count[id] > 0 && <span className="f-num text-[#ffcf7a]">{count[id]}</span>}
          {book[id].some((x) => x.fresh) && <span className="absolute top-1.5 right-1.5 h-[0.45rem] w-[0.45rem] rotate-45 bg-[#ff8a3a]" role="img" aria-label={t('logbook.new')} />}
        </button>
      ))}
    </div>
  );

  return (
    <Modal
      wide
      title={t('logbook.title')}
      kicker={short ? undefined : t('logbook.kicker')}
      onClose={props.onClose}
      closeKey={keyOf('log')}
      top={
        <div className={short ? 'flex items-center gap-2' : ''}>
          <Now campaign={props.campaign} book={book} quest={props.quest} inside={props.inside} short={short} onPlace={onPlace} onEnding={props.quest ? undefined : props.onEnding} />
          {tabs}
        </div>
      }
    >
      <div role="tabpanel" aria-label={t(`logbook.tab.${tab}`)} className="min-h-[34dvh]">
        {tab === 'tales' && <Tales tales={book.tales} />}
        {tab === 'promises' && (
          <>
            {owed.length ? <ul className="flex flex-col gap-1.5">{owed.map((p) => <li key={p.quest}><PromiseRow p={p} onPlace={onPlace} /></li>)}</ul> : <Blank text={t(newsAnywhere(props.campaign) ? landKey('vale.promise.none', props.campaign.region) : 'vale.promise.quiet')} />}
            {settled.length > 0 && <Heading>{t('logbook.settled')}</Heading>}
            <ul className="flex flex-col gap-1.5">{settled.map((p) => <li key={p.quest}><PromiseRow p={p} /></li>)}</ul>
          </>
        )}
        {tab === 'leads' && (
          <>
            {!book.leads.length && <Blank text={t('logbook.noLeads')} />}
            <ul className="flex flex-col gap-1.5">{open.map((l) => <li key={l.id}><LeadRow l={l} onPlace={onPlace} /></li>)}</ul>
            {struck.length > 0 && <Heading>{t('logbook.struck')}</Heading>}
            <ul className="flex flex-col gap-1.5">{struck.map((l) => <li key={l.id}><LeadRow l={l} /></li>)}</ul>
          </>
        )}
        {!onPlace && tab !== 'tales' && (owed.length > 0 || open.length > 0) && <p className="mt-3 text-[0.82rem] text-[#a8977a] italic">{t('logbook.busy')}</p>}
        {props.onCollection && (
          <button className="f-ghost mt-4 flex min-h-11 !w-auto items-center gap-2 px-3 text-[0.86rem]" onClick={props.onCollection}>
            <Icon name="skull" size={15} />
            {t('logbook.collection')}
          </button>
        )}
      </div>
    </Modal>
  );
}
