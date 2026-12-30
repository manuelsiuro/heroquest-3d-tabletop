// The game's own screens at a table of several: the same as alone, with the company's doings asked of the
// host and everybody's told.
import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react';
import { regionIn } from '../../content/world/regions';
import { endingKey } from '../../content/world/regions/keys';
import { parseDelveId } from '../../content/delve/spec';
import { learners, newCampaign, type Campaign } from '../../engine/campaign';
import { ledgerWaits } from '../../engine/ending';
import { fromMap } from '../../engine/journey';
import { unread } from '../../engine/logbook';
import { onBoard } from '../../engine/queries';
import { mayBeginAgain } from '../../engine/reckoning';
import type { GameState } from '../../engine/types';
import { t } from '../../i18n';
import { hasCamp, isCampaign } from '../../scenario/run';
import { chapterNow } from '../../table/plays';
import type { Shown } from '../../table/protocol';
import { stairs } from '../../table/room';
import { COMPANION, companionsAct, companionsOf, keeperOf, playerOf } from '../../table/seats';
import type { PlayerId, Room } from '../../table/types';
import { RoadScene } from '../camp/Road';
import { Waiting } from '../camp/Waiting';
import { useDevice } from '../components/device';
import { CampaignScreen } from '../screens/Campaign';
import type { RemoteQuest } from '../screens/game/remote';
import { Market } from '../screens/Market';
import { Results } from '../screens/Results';
import { ScenarioCamp } from '../scenario/ScenarioCamp';
import { StoryPage } from '../scenario/StoryPage';
import { SettingsPanel } from '../screens/Settings';
import { COLOUR } from './parts';
import type { LanSession, QuestUp, View } from './session';
import { Tales } from './Tales';
import { nameOf } from './words';

// (a phone beside a shared screen never loads the 3D: these two are its own)
const Quest3d = lazy(() => import('./Quest3d').then((m) => ({ default: m.Quest3d })));
const PadQuest = lazy(() => import('./pad/Pad').then((m) => ({ default: m.PadQuest })));
const PadVale = lazy(() => import('./pad/Pad').then((m) => ({ default: m.PadVale })));
const Help = lazy(() => import('../screens/Help').then((m) => ({ default: m.Help })));
const Logbook = lazy(() => import('../log/Logbook').then((m) => ({ default: m.Logbook })));
const JournalScreen = lazy(() => import('../screens/Journal').then((m) => ({ default: m.JournalScreen })));
const Vale3d = lazy(() => import('../screens/Vale3d').then((m) => ({ default: m.Vale3d })));
const OpeningScreen = lazy(() => import('../screens/Opening').then((m) => ({ default: m.OpeningScreen })));
const EndingScreen = lazy(() => import('../screens/Ending').then((m) => ({ default: m.EndingScreen })));
const DelveScreen = lazy(() => import('../screens/Delve').then((m) => ({ default: m.DelveScreen })));
const DescendScreen = lazy(() => import('../screens/Delve').then((m) => ({ default: m.DescendScreen })));
const DailyScreen = lazy(() => import('../screens/Daily').then((m) => ({ default: m.DailyScreen })));
const NextReckoning = lazy(() => import('../screens/NextReckoning').then((m) => ({ default: m.NextReckoning })));

interface Props {
  session: LanSession;
  view: View;
  room: Shown;
  you: PlayerId;
  /** The next tap on the board shows the others that place. */
  marking: boolean;
  onMarked(): void;
}

export function Play(props: Props) {
  const { session, view } = props;
  const { screen } = view;
  // (today's vault and the scenarios ask for no company of the table's own)
  const campaign = useMemo(() => view.campaign ?? newCampaign(), [view.campaign]);
  const [overlay, setOverlay] = useState<null | 'help' | 'settings'>(null);
  /** The logbook is open, with the quest under way if there is one. */
  const [log, setLog] = useState<{ quest: GameState | null } | null>(null);
  return (
    <Suspense fallback={null}>
      <Up {...props} campaign={campaign} onLog={(quest) => setLog({ quest })} onHelp={() => setOverlay('help')} onSettings={() => setOverlay('settings')} />
      {log && (
        <Logbook
          campaign={campaign}
          quest={log.quest}
          inside={screen.id === 'quest'}
          onRead={() => session.act({ t: 'read', facts: log.quest?.facts })}
          onPlace={(to) => {
            setLog(null);
            session.go({ id: 'vale', to });
          }}
          onEnding={() => session.go({ id: 'ending' })}
          onCollection={screen.id === 'camp' || screen.id === 'vale' ? () => session.go({ id: 'journal', back: screen.id }) : undefined}
          onClose={() => setLog(null)}
        />
      )}
      {overlay === 'help' && <Help onClose={() => setOverlay(null)} />}
      {overlay === 'settings' && <SettingsPanel onClose={() => setOverlay(null)} />}
    </Suspense>
  );
}

function Up({ campaign, onLog, onHelp, onSettings, ...props }: Props & { campaign: Campaign; onLog(quest: GameState | null): void; onHelp(): void; onSettings(): void }) {
  const { session, view, room } = props;
  const { screen, mapKey } = view;
  const { act, go, order } = session;
  const { mine } = session;
  const ValeScreen = useDevice() === 'hand' ? PadVale : Vale3d;
  const away = room.quest?.state ?? null;
  const learning = !away && learners(campaign).some((h) => mine.includes(h));
  const follow = useMemo(() => session.follow, [session, mapKey]);
  const toTable = () => go({ id: 'table' });
  const setOut = (quest: string, onMap = false) => void order({ o: 'setOut', quest, ...(onMap ? { onMap } : {}) });
  const waiting = <TableWaits {...props} campaign={campaign} away={away !== null} later={view.later} onLater={() => session.putOff(true)} />;
  const logOpener = { unread: unread(campaign, away?.facts), onOpen: () => onLog(away) };
  switch (screen.id) {
    case 'quest':
      return <Board {...props} key={screen.quest.id} quest={screen.quest} onLog={onLog} onHelp={onHelp} onSettings={onSettings} />;
    case 'opening':
      return <OpeningScreen key={campaign.started} campaign={campaign} onDone={() => go({ id: campaign.region ? 'vale' : 'camp' })} />;
    case 'camp':
      return (
        <>
          <CampaignScreen
            key={campaign.started}
            campaign={campaign}
            onStart={(id) => setOut(id)}
            onMarket={(id) => go({ id: 'market', order: id })}
            onVale={(to) => go({ id: 'vale', to })}
            onEnding={() => go({ id: 'ending' })}
            onAgain={() => go({ id: 'again' })}
            onStory={(story) => go({ id: 'ending', story })}
            act={act}
            onLevels={learning ? () => session.putOff(false) : undefined}
            log={logOpener}
            onBack={toTable}
            onHelp={onHelp}
            onSettings={onSettings}
          />
          {waiting}
        </>
      );
    case 'market':
      return <Market campaign={campaign} away={away !== null} order={screen.order} first={mine[0]} act={act} onDone={() => go({ id: screen.back ?? 'camp' })} />;
    case 'vale':
      return (
        <>
          <ValeScreen
            key={`${campaign.started}.${mapKey}`}
            campaign={campaign}
            away={away}
            look={screen}
            log={logOpener}
            act={act}
            follow={follow}
            onPlay={(id) => setOut(id, true)}
            onResume={session.goOn}
            onDrop={() => void order({ o: 'abandon' })}
            onMarket={() => go({ id: 'market', back: 'vale' })}
            waiting={learning}
            first={mine[0]}
            onBack={toTable}
            onHelp={onHelp}
            onSettings={onSettings}
          />
          {waiting}
        </>
      );
    case 'ending':
      return (
        <EndingScreen
          campaign={campaign}
          story={campaign.stories?.[screen.story ?? -1]}
          onDecide={(way) => void act({ t: 'ledger', way })}
          onLater={() => go({ id: 'camp' })}
          doors={[
            { id: 'camp', icon: 'candle', go: () => go({ id: 'camp' }) },
            { id: 'again', icon: 'scroll', go: () => go({ id: 'again' }) },
            { id: 'vale', icon: 'boots', go: () => go({ id: 'vale' }) },
            { id: 'delve', icon: 'door', go: () => go({ id: 'delve' }) },
          ]}
        />
      );
    case 'again':
      return (
        mayBeginAgain(campaign) && (
          <NextReckoning campaign={campaign} away={away !== null} onBegin={(oaths, region) => void order({ o: 'again', oaths: [...oaths], region: region ?? 'vale' })} onMarket={() => go({ id: 'market', back: 'again' })} onBack={() => go({ id: 'camp' })} />
        )
      );
    case 'journal':
      return <JournalScreen party={campaign.party} onBack={() => go({ id: screen.back })} />;
    case 'delve':
      return (
        <DelveScreen
          campaign={campaign}
          act={act}
          onBegin={(quest, mutators) => void order({ o: 'setOut', quest, ...(mutators ? { mutators } : {}) })}
          onMarket={() => go({ id: 'market', back: 'delve' })}
          onBack={toTable}
        />
      );
    case 'descend': {
      const next = stairs(room)?.quest;
      const d = next ? parseDelveId(next) : null;
      return next && d && <DescendScreen questId={next} floor={d.floor + 1} floors={d.floors} campaign={campaign} act={act} first={mine[0]} onReady={() => setOut(next)} onBack={toTable} />;
    }
    case 'daily':
      return <DailyScreen onPlay={(day) => void order({ o: 'daily', day })} onResume={() => {}} onBack={toTable} />;
    case 'tales':
      return <Tales session={session} room={room} packs={view.link.packs} />;
    case 'prologue':
    case 'epilogue': {
      const last = screen.id === 'epilogue';
      return room.pack && room.run && <StoryPage pack={room.pack} run={room.run} part={screen.id} onOn={() => (last ? go({ id: 'tales' }) : void order({ o: 'chapter' }))} onBack={toTable} />;
    }
    case 'rest':
      return (
        room.at === 'tale' &&
        chapterNow(room) >= 0 && (
          <ScenarioCamp
            pack={room.pack!}
            run={{ ...room.run!, campaign }}
            act={act}
            mine={mine}
            waiting={(later, onLater) => <TableWaits {...props} campaign={campaign} away={away !== null} later={later} onLater={onLater} />}
            onStart={() => void order({ o: 'chapter' })}
            onBack={toTable}
          />
        )
      );
    case 'results': {
      const { end, before, of } = screen;
      if (of.day) return <Results end={end} campaign={before} before={before} written={screen.written} custom day={of.day} onCamp={() => go({ id: 'daily' })} onRetry={() => void order({ o: 'daily', day: of.day! })} onPick={() => {}} />;
      if (of.tale) return <ChapterResults {...props} screen={screen} waiting={waiting} />;
      const id = end.state.questId;
      const onMap = fromMap(before, id);
      const ends = end.won && id === regionIn(campaign).ending.chapter && ledgerWaits(campaign);
      return (
        <Results
          end={end}
          campaign={campaign}
          before={before}
          written={screen.written}
          onMap={onMap}
          to={ends ? endingKey(regionIn(campaign), 'open') : undefined}
          onCamp={() => (ends ? go({ id: 'ending' }) : session.after(before, id))}
          onRetry={() => void order({ o: 'setOut', quest: id, ...(onMap ? { onMap } : {}), ...(end.state.mutators ? { mutators: end.state.mutators } : {}) })}
          onDescend={stairs(room) && parseDelveId(id) ? () => go({ id: 'descend' }) : undefined}
          onMarket={!onMap && !ends ? () => go({ id: 'market' }) : undefined}
          act={act}
          mine={mine}
          onPick={(pick) => campaign.pendingTrinket && act({ t: 'trinket', hero: campaign.pendingTrinket.hero, pick })}
        />
      );
    }
    default:
      return null;
  }
}

/** How a chapter of the scenario ended (screens/ScenarioPlay.tsx, for several). */
function ChapterResults({ session, room, screen, waiting }: Props & { screen: View['screen'] & { id: 'results' }; waiting: ReactNode }) {
  const { end, before } = screen;
  const { pack, run } = room;
  if (!pack || !run) return null;
  const several = isCampaign(pack);
  const goesOn = several && room.at === 'tale';
  const toCamp = hasCamp(pack) && run.done.length > 0;
  const toTable = () => session.go({ id: 'table' });
  return (
    <>
      <Results
        end={end}
        campaign={several ? run.campaign : before}
        before={before}
        custom={!several}
        onCamp={() => (several && !end.won && !toCamp ? toTable() : session.afterTale())}
        to={!several ? 'menu.customScenarios' : run.over ? 'scenario.toEnd' : toCamp ? 'result.toCampaign' : end.won ? 'scenario.nextChapter' : 'lan.toTable'}
        onLeave={goesOn && (end.won || toCamp) ? toTable : undefined}
        onRetry={() => void session.order(several ? { o: 'chapter' } : { o: 'tale', pack: pack.id })}
        act={goesOn ? session.act : undefined}
        mine={session.mine}
        onPick={(pick) => goesOn && run.campaign.pendingTrinket && session.act({ t: 'trinket', hero: run.campaign.pendingTrinket.hero, pick })}
      />
      {goesOn && !toCamp && !run.campaign.pendingTrinket && waiting}
    </>
  );
}

/** What waits between two quests: the road's scene for everybody, a trinket and the levels for whose they are. */
function TableWaits({ session, view, room, campaign, away, later, onLater }: Props & { campaign: Campaign; away: boolean; later: boolean; onLater(): void }) {
  const { road } = view;
  const { act, mine } = session;
  const { pendingTrinket: offer } = campaign;
  if (offer && !mine.includes(offer.hero))
    return (
      <p className="forge-ui f-plate pointer-events-none fixed left-1/2 z-40 w-max max-w-[calc(100vw-24px)] -translate-x-1/2 px-4 py-2 text-[#f0dcb4]" style={{ bottom: 'calc(var(--safe-bottom) + 16px)' }} role="status">
        {t('lan.told.trinket', { name: nameOf(room, keeperOf(room, offer.hero)) })}
      </p>
    );
  if (!offer && (road || (campaign.road && !away))) return <RoadScene key="road" campaign={road?.before ?? campaign} act={act} told={road?.told ?? null} onDone={session.roadRead} />;
  return <Waiting campaign={campaign} who={mine} later={later || away} onLater={onLater} act={act} />;
}

/** The quest on the board. */
function Board({ session, view, room, you, quest, marking, onMarked, onLog, onHelp, onSettings }: Props & { quest: QuestUp; onLog(quest: GameState): void; onHelp(): void; onSettings(): void }) {
  const { mine } = session;
  const { mark } = view;
  const Quest = useDevice() === 'hand' ? PadQuest : Quest3d;
  const by = (id: PlayerId | null) => {
    if (id === COMPANION) return { name: t('lan.companion'), colour: '#b9ad98' };
    const p = room.players.find((x) => x.id === id);
    return p && { name: p.name, colour: COLOUR[p.colour] };
  };
  const remote: RemoteQuest = {
    you,
    mine,
    feed: quest.feed,
    tally: quest.resume.tally!,
    startGold: quest.startGold,
    mayUndo: room.quest?.undo === you,
    travelling: Boolean(room.quest?.travel),
    ahead: (s) => {
      const theirs = companionsOf(room);
      const waits = s.heroes.filter((h) => theirs.includes(h.id) && onBoard(h) && !h.turn.done);
      // (they go by themselves once the players have had their turns)
      if (!waits.length || !mine.length || room.quest?.ahead === s.round || companionsAct(room as Room)) return null;
      return () => void session.order({ o: 'ahead' });
    },
    send: session.link.send.bind(session.link),
    ready: session.ready,
    shown: session.shown,
    owner: (id) => (mine.includes(id) ? null : (by(playerOf(room, id)) ?? null)),
    marking,
    onMark: (x, y) => {
      onMarked();
      void session.order({ o: 'mark', at: { x, y } });
    },
    mark: mark ? { id: mark.id, ...mark.at, name: '', colour: '#ffd25a', ...by(mark.by) } : null,
    onTalk: (talk) => session.link.say({ m: 'talk', talk }),
    talk: view.link.talk,
    waitsFor: (s) => {
      const due = new Set(s.heroes.filter((h) => onBoard(h) && !h.turn.done && !mine.includes(h.id)).map((h) => playerOf(room, h.id)));
      // (the companions wait for the players, not the other way round)
      if (due.size > 1) due.delete(COMPANION);
      const names = new Set([...due].map((id) => nameOf(room, id)));
      return names.size ? t('lan.waitFor', { names: [...names].join(', ') }) : t('lan.waitTable');
    },
  };
  return (
    <Quest start={quest.start} campaign={quest.campaign} resume={quest.fresh ? null : quest.resume} store={null} remote={remote} onExit={() => session.go({ id: 'table' })} onLog={quest.of.tale || quest.of.day ? undefined : onLog} onHelp={onHelp} onSettings={onSettings} onEnd={session.ended} />
  );
}
