import { useEffect, useRef, useState } from 'react';
import type { OrderId } from '../../content/orders';
import { cycleOf } from '../../content/reckoning';
import type { PlaceId } from '../../content/world/places';
import { regionIn } from '../../content/world/regions';
import { Campaign, unlockedQuests } from '../../engine/campaign';
import { audio } from '../../game/audio';
import { t, useLang } from '../../i18n';
import type { QuestMark } from '../../render/title';
import { BlessingChip } from '../camp/BlessingChip';
import { CampCompany } from '../camp/CampCompany';
import { CampfireButton } from '../camp/Campfire';
import { LessonsChip } from '../camp/LessonsChip';
import { ChoicesButton } from '../camp/ChoicesButton';
import { QuestChips, QuestList } from '../camp/QuestPicker';
import { QuestSheet } from '../camp/QuestSheet';
import { untried } from '../camp/untried';
import { inFieldOrDialog, useWindowKeys } from '../components/hooks';
import { Icon } from '../forge/icons';
import { ScreenHeader } from '../forge/screen';
import { landName, storyKicker, storyName } from '../lands';
import { LogButton, type LogOpener } from '../log/LogButton';
import { SpellBookButton } from '../market/SpellBook';
import { PouchChip } from '../orders/PouchChip';
import { ReckoningButton } from '../reckoning/ReckoningButton';
import { useMenuStage, useShort } from '../stage/menuStage';
import { companyTitle } from '../text';

/** The war table: the campaign's land drawn on a map, one marker per chapter. */
export function CampaignScreen(props: {
  campaign: Campaign;
  onStart(id: string): void;
  /** `order`: to that order, at its trader. */
  onMarket(order?: OrderId): void;
  /** Out onto the land's map (`to`: looking at this place). */
  onVale(to?: PlaceId): void;
  /** The last choice once the king has fallen, and the ending to read again. */
  onEnding(): void;
  /** Setting out again, harder, once all is ended; and the ending of the nth story before this one. */
  onAgain(): void;
  onStory(n: number): void;
  onCampaign(c: Campaign): void;
  /** Opens the levels' choices, while any waits. */
  onLevels?(): void;
  log: LogOpener;
  onBack(): void;
  onHelp(): void;
  onSettings(): void;
}) {
  useLang();
  const c = props.campaign;
  const fresh = untried(c);
  const { id: land, chapters } = regionIn(c);
  const unlocked = unlockedQuests(c);
  const firstOpen = chapters.find((q) => !c.completed.includes(q.id))?.id ?? chapters[chapters.length - 1].id;
  const [sel, setSel] = useState(firstOpen);
  const idx = chapters.findIndex((qq) => qq.id === sel);
  const q = chapters[idx];
  const mark = (id: string): QuestMark => (c.completed.includes(id) ? 'done' : unlocked.includes(id) ? 'open' : 'locked');
  const tall = useMenuStage('map', { quest: idx, marks: chapters.map((qq) => mark(qq.id)), land, wide: [-0.04, 0.03], tall: [0, -0.3] });

  const short = useShort();
  const sideways = short && !tall;
  // the chosen one scrolls into view in the side list (landscape phones show a few at a time)
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    listRef.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }, [sel]);
  const choose = (id: string) => {
    if (id === sel) return;
    audio.play('page');
    setSel(id);
  };
  useWindowKeys((e) => {
    if (inFieldOrDialog(e)) return;
    const d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    choose(chapters[Math.min(chapters.length - 1, Math.max(0, idx + d))].id);
  });

  const tools = (
    // (a narrow phone has no room for all four beside the title: two by two)
    <div className={`pointer-events-auto flex shrink-0 gap-2 ${sideways ? '' : 'max-[430px]:grid max-[430px]:grid-cols-2'}`} style={{ paddingTop: 'calc(var(--safe-top) + 12px)' }}>
      {sideways && !fresh && (
        <button className="f-btn" onClick={() => props.onMarket()}>
          <Icon name="coin" size={18} />
          {t('campaign.market')}
        </button>
      )}
      {sideways && !fresh && <SpellBookButton icon campaign={c} onChange={props.onCampaign} />}
      {sideways && !fresh && <CampfireButton icon campaign={c} onChange={props.onCampaign} />}
      {!fresh && (
        <>
          <button className={`f-btn ${sideways ? 'f-btn-icon' : 'max-sm:w-[2.875rem] max-sm:!px-0'}`} onClick={() => props.onVale()} aria-label={landName(land)} title={landName(land)}>
            <Icon name="boots" size={18} />
            {!sideways && <span className="max-sm:hidden">{landName(land)}</span>}
          </button>
          <LogButton {...props.log} />
        </>
      )}
      <button className="f-btn f-btn-icon" onClick={props.onHelp} aria-label={t('menu.help')}>
        <Icon name="book" size={20} />
      </button>
      <button className="f-btn f-btn-icon" onClick={props.onSettings} aria-label={t('menu.settings')}>
        <Icon name="cog" size={20} />
      </button>
    </div>
  );

  const carried = (c.blessing || c.pouch || c.lessons) && (
    <>
      {c.lessons && <LessonsChip n={c.lessons} />}
      {c.blessing && <BlessingChip id={c.blessing} />}
      <PouchChip campaign={c} onOrders={props.onMarket} />
    </>
  );
  const again = cycleOf(c) > 1 && <ReckoningButton campaign={c} onCampaign={props.onCampaign} onStory={props.onStory} />;
  const waits = Boolean(props.onLevels || again || (carried && !tall && !short));
  const waiting = (
    <div className="pointer-events-auto flex flex-wrap justify-center gap-2">
      {again}
      {props.onLevels && <ChoicesButton campaign={c} onClick={props.onLevels} />}
      {!tall && !short && carried}
    </div>
  );

  const company = <CampCompany campaign={c} tall={tall} onMarket={() => props.onMarket()} onCampaign={props.onCampaign} />;
  const detail = <QuestSheet key={sel} campaign={c} quest={q} mark={mark(sel)} sideways={sideways} onStart={props.onStart} onVale={props.onVale} onCampaign={props.onCampaign} onEnding={props.onEnding} onAgain={props.onAgain} />;

  if (tall)
    return (
      <div className="forge-ui pointer-events-none relative flex h-full w-full flex-col">
        <div className="f-wash-b absolute inset-x-0 bottom-0 h-[74%]" />
        <div className="relative flex items-start justify-between gap-2 px-4">
          {/* what rests on the company hangs under the title: the bottom is full */}
          <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
            <ScreenHeader kicker={storyKicker(land)} title={storyName(land)} onBack={props.onBack} />
            <div className="flex flex-wrap gap-2">{carried}</div>
          </div>
          {tools}
        </div>
        <div className="flex-1" />
        <div className="relative flex max-h-[74%] flex-col gap-2 px-3" style={{ paddingBottom: 'calc(var(--safe-bottom) + 10px)' }}>
          <QuestChips chapters={chapters} label={storyName(land)} sel={sel} mark={mark} onPick={choose} />
          {detail}
          {waits && waiting}
          <div className="flex justify-center">{company}</div>
        </div>
      </div>
    );

  return (
    <div className="forge-ui pointer-events-none relative h-full w-full">
      <div className="f-wash-l absolute inset-y-0 left-0 w-[34%]" />
      <div className="f-wash-r absolute inset-y-0 right-0 w-[40%]" />
      <div
        className={`absolute top-0 bottom-0 left-0 flex flex-col pl-6 ${short ? 'w-[min(20.625rem,33%)] gap-1' : 'w-[min(20.625rem,28%)] gap-4'}`}
        style={{ paddingBottom: 'calc(var(--safe-bottom) + 18px)' }}
      >
        {/* (the name may stand out over the table: it is wider than the list) */}
        <div className={short ? '' : 'w-max max-w-[46vw]'}>
          <ScreenHeader kicker={companyTitle(cycleOf(c)) ?? storyKicker(land)} title={storyName(land)} onBack={props.onBack} />
        </div>
        <div className="scroll-y min-h-0 flex-1"><QuestList chapters={chapters} label={storyName(land)} list={listRef} sel={sel} mark={mark} short={short} onPick={choose} /></div>
      </div>
      {short && carried && <div className="absolute left-[35%] flex gap-2" style={{ bottom: 'calc(var(--safe-bottom) + 10px)' }}>{carried}</div>}
      {!short && (
        <div className="absolute right-0 bottom-0 left-0 flex justify-center px-2" style={{ paddingBottom: 'calc(var(--safe-bottom) + 18px)' }}>
          <div className="mr-[min(440px,36%)] ml-[min(330px,28%)] flex flex-col items-center gap-3">
            {waits && waiting}
            {company}
          </div>
        </div>
      )}
      <div className={`absolute top-0 right-0 bottom-0 flex flex-col ${sideways ? 'w-[43%] gap-2 pr-3' : 'w-[min(27.5rem,36%)] gap-3 pr-5'}`} style={{ paddingBottom: `calc(var(--safe-bottom) + ${sideways ? 10 : 18}px)` }}>
        <div className="flex justify-end">{tools}</div>
        {short && waits && waiting}
        <div className="flex min-h-0 flex-1 flex-col justify-center">{detail}</div>
      </div>
    </div>
  );
}
