// The end of the campaign: the last choice (once), the epilogue that it and everything before it made,
// and the closing page with the ways on. Read again from the camp, it begins at the epilogue.
import { useMemo, useRef, useState } from 'react';
import type { LedgerWay } from '../../content/ending';
import type { Campaign } from '../../engine/campaign';
import { endingFacts, epilogue, ledgerOf } from '../../engine/ending';
import type { PastStory } from '../../engine/reckoning';
import { Closing, type Door } from '../ending/Closing';
import { Epilogue } from '../ending/Epilogue';
import { LastChoice } from '../ending/LastChoice';
import { ValeBackdrop } from '../ending/ValeBackdrop';

/** `story`: the ending of one before this one, read again: its epilogue only. */
export function EndingScreen({ campaign, story, doors, onDecide, onLater }: { campaign: Campaign; story?: PastStory; doors: readonly Door[]; onDecide(way: LedgerWay): void; onLater(): void }) {
  const way = ledgerOf(campaign);
  if (story) return <PastPages story={story} onDone={onLater} />;
  return way ? <LastPages campaign={campaign} way={way as LedgerWay} doors={doors} /> : <LastChoice onDecide={onDecide} onLater={onLater} />;
}

function PastPages({ story, onDone }: { story: PastStory; onDone(): void }) {
  const pages = useMemo(() => epilogue(story.facts), [story]);
  const [n, setN] = useState(0);
  const panel = useRef<HTMLElement>(null);
  const { at, card } = pages[n];
  return (
    <>
      <ValeBackdrop at={at} watch={card.watch} all={false} facts={story.facts} panel={panel} />
      <Epilogue pages={pages} n={n} onTurn={(to) => (to < pages.length ? setN(to) : onDone())} panel={panel} />
    </>
  );
}

function LastPages({ campaign, way, doors }: { campaign: Campaign; way: LedgerWay; doors: readonly Door[] }) {
  const facts = useMemo(() => endingFacts(campaign), [campaign]);
  const pages = useMemo(() => epilogue(facts), [facts]);
  const [n, setN] = useState(0);
  const panel = useRef<HTMLElement>(null);
  const closed = n >= pages.length;
  const { at, card } = pages[Math.min(n, pages.length - 1)];
  return (
    <>
      <ValeBackdrop at={closed ? 'ashgate' : at} watch={closed ? 0 : card.watch} all={closed} facts={facts} panel={panel} />
      {closed ? <Closing campaign={campaign} way={way} doors={doors} panel={panel} /> : <Epilogue pages={pages} n={n} onTurn={setN} panel={panel} />}
    </>
  );
}
