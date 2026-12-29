// The end of the campaign: the last choice (once), the epilogue that it and everything before it made,
// and the closing page with the ways on. Read again from the camp, it begins at the epilogue.
import { lazy, Suspense, useMemo, useRef, useState, type ComponentProps } from 'react';
import { placeOf } from '../../content/world/places';
import { chaptersOf, regionIn } from '../../content/world/regions';
import type { Campaign } from '../../engine/campaign';
import { endingFacts, epilogue, ledgerOf } from '../../engine/ending';
import { worldOf } from '../../engine/journey';
import type { PastStory } from '../../engine/reckoning';
import { Closing, type Door } from '../ending/Closing';
import { Epilogue } from '../ending/Epilogue';
import { LastChoice } from '../ending/LastChoice';
import { useDevice } from '../components/device';
import { deedsDone } from '../lands';

const LandBehind = lazy(() => import('../ending/ValeBackdrop').then((m) => ({ default: m.ValeBackdrop })));
/** (a phone beside a shared screen draws no land: it is on the wall) */
function ValeBackdrop(props: ComponentProps<typeof LandBehind>) {
  const none = <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_60%_40%,#3a1c0c_0%,#0b0a09_70%)]" aria-hidden="true" />;
  if (useDevice() === 'hand') return none;
  return (
    <Suspense fallback={none}>
      <LandBehind {...props} />
    </Suspense>
  );
}

/** `story`: the ending of one before this one, read again: its epilogue only. */
export function EndingScreen({ campaign, story, doors, onDecide, onLater }: { campaign: Campaign; story?: PastStory; doors: readonly Door[]; onDecide(way: string): void; onLater(): void }) {
  const way = ledgerOf(campaign);
  if (story) return <PastPages story={story} onDone={onLater} />;
  return way ? <LastPages campaign={campaign} way={way} doors={doors} /> : <LastChoice land={regionIn(campaign)} onDecide={onDecide} onLater={onLater} />;
}

function PastPages({ story, onDone }: { story: PastStory; onDone(): void }) {
  const pages = useMemo(() => epilogue(story.facts, story.region), [story]);
  const [n, setN] = useState(0);
  const panel = useRef<HTMLElement>(null);
  const { at, card } = pages[n];
  return (
    <>
      <ValeBackdrop region={story.region} at={at} watch={card.watch} all={false} facts={story.facts} panel={panel} />
      <Epilogue pages={pages} n={n} onTurn={(to) => (to < pages.length ? setN(to) : onDone())} panel={panel} />
    </>
  );
}

function LastPages({ campaign, way, doors }: { campaign: Campaign; way: string; doors: readonly Door[] }) {
  const facts = useMemo(() => endingFacts(campaign), [campaign]);
  const shown = useMemo(() => [...facts, ...deedsDone(worldOf(campaign))], [facts, campaign]);
  const pages = useMemo(() => epilogue(facts, campaign.region), [facts, campaign.region]);
  const [n, setN] = useState(0);
  const panel = useRef<HTMLElement>(null);
  const closed = n >= pages.length;
  const { at, card } = pages[Math.min(n, pages.length - 1)];
  return (
    <>
      <ValeBackdrop region={campaign.region} at={closed ? placeOf(chaptersOf(campaign)[0].id)! : at} watch={closed ? 0 : card.watch} all={closed} facts={shown} panel={panel} />
      {closed ? <Closing campaign={campaign} way={way} doors={doors} panel={panel} /> : <Epilogue pages={pages} n={n} onTurn={setN} panel={panel} />}
    </>
  );
}
