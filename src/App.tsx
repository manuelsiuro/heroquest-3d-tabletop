import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { learners, newCampaign, resolvePendingTrinket, type Campaign } from "./engine/campaign";
import { regionIn } from "./content/world/regions";
import { landScene } from "./ui/lands";
import { audio } from "./game/audio";
import { useSettings } from "./game/settings";
import { voice } from "./game/voice";
import { renderPortraits } from "./render/portraits";
import { SLOT_STORE, clearQuest, dailyStore, loadCampaign, loadDaily, questUnderWay } from "./game/saves";
import { onStorageError } from "./game/storage";
import { t, useLang } from "./i18n";
import { ErrorBoundary } from "./ui/components/ErrorBoundary";
import { SettingsPanel } from "./ui/screens/Settings";
import { Title } from "./ui/screens/Title";
import { dailyOf } from "./engine/daily";
import { recordEnd } from "./game/record";
import { earnDeed } from "./game/book";
import { deedOfWay } from "./content/deeds";
import { beginAgain, mayBeginAgain } from "./engine/reckoning";
import { stepsHarder } from "./content/reckoning";
import { ledgerOf, ledgerWaits, settleLedger } from "./engine/ending";
import { useAudioUnlock, useHoverSound, useSettingsAtWork } from "./ui/app/globalEffects";
import { UpdateBanner, useUpdate } from "./ui/app/UpdateBanner";
import { useSession, type Screen, type Session } from "./ui/app/useSession";
import { WaitingOnRoad } from "./ui/camp/Waiting";
import { TabsModal } from "./ui/components/TabsModal";
import { useTransient } from "./ui/components/hooks";
import { LandsScreen } from "./ui/screens/Lands";
import { PartySetup } from "./ui/screens/PartySetup";
import { CampaignScreen } from "./ui/screens/Campaign";
import { Market } from "./ui/screens/Market";
import { Results } from "./ui/screens/Results";
import { FigureGate } from "./ui/components/FigureGate";
import { questT } from "./ui/text";
import { gameFigures } from "./render/models";
import { questById } from "./content/quests";
import { MenuBackdrop } from "./ui/stage/MenuBackdrop";
import { parseDelveId } from "./content/delve/spec";
import { endingKey } from "./content/world/regions/keys";
import { fromMap } from "./engine/journey";
import { unread } from "./engine/logbook";
import type { GameState } from "./engine/types";

// Heavy secondary screens loaded on demand to keep initial App Shell fast
const Game = lazy(() => import("./ui/screens/Game").then((m) => ({ default: m.Game })));
const Help = lazy(() => import("./ui/screens/Help").then((m) => ({ default: m.Help })));
const DelveScreen = lazy(() => import("./ui/screens/Delve").then((m) => ({ default: m.DelveScreen })));
const DescendScreen = lazy(() => import("./ui/screens/Delve").then((m) => ({ default: m.DescendScreen })));
const Logbook = lazy(() => import("./ui/log/Logbook").then((m) => ({ default: m.Logbook })));
const JournalScreen = lazy(() => import("./ui/screens/Journal").then((m) => ({ default: m.JournalScreen })));
const ValeScreen = lazy(() => import("./ui/screens/Vale").then((m) => ({ default: m.ValeScreen })));
const OpeningScreen = lazy(() => import("./ui/screens/Opening").then((m) => ({ default: m.OpeningScreen })));
const EndingScreen = lazy(() => import("./ui/screens/Ending").then((m) => ({ default: m.EndingScreen })));
const NextReckoning = lazy(() => import("./ui/screens/NextReckoning").then((m) => ({ default: m.NextReckoning })));
const DailyScreen = lazy(() => import("./ui/screens/Daily").then((m) => ({ default: m.DailyScreen })));
const ScenarioPlay = lazy(() => import("./ui/screens/ScenarioPlay").then((m) => ({ default: m.ScenarioPlay })));

// the developer drawer: dev server only, absent from the production build
const DevTool = import.meta.env.DEV ? lazy(() => import("./dev/DevTool")) : null;

export default function App() {
  useLang();
  const settings = useSettings();
  const session = useSession();
  const { screen, setScreen, setCampaign } = session;
  const [overlay, setOverlay] = useState<null | "help" | "settings">(null);
  /** The logbook is open, with the quest under way if there is one. */
  const [log, setLog] = useState<{ quest: GameState | null } | null>(null);
  const openLog = useCallback((quest: GameState | null) => setLog({ quest }), []);
  const [storageWarn, setStorageWarn] = useTransient<number>(5000);
  const update = useUpdate();

  useEffect(() => onStorageError(() => setStorageWarn(Date.now())), [setStorageWarn]);
  useHoverSound();
  useSettingsAtWork(settings);
  // what the last screen was saying stops with it (a cleanup: it runs before the new screen speaks)
  useEffect(() => voice.stop, [screen.id]);
  // nor does the logbook of a quest stay open over its results
  useEffect(() => setLog(null), [screen.id]);

  // (the epilogue is told over the same map)
  const onVale = screen.id === "vale" || (screen.id === "ending" && session.campaign !== null && (screen.story !== undefined || ledgerOf(session.campaign) !== null));
  // the studs on the portraits' frames: the company's own, not those of today's vault nor of a scenario
  const own = screen.id !== "daily" && screen.id !== "custom" && !("day" in screen && screen.day);
  const studs = own && session.campaign ? stepsHarder(session.campaign) : 0;
  /** The land whose map is up. */
  const land = onVale ? ((screen.id === "ending" && session.campaign?.stories?.[screen.story ?? -1]) || session.campaign || {}).region : undefined;
  // outside a quest the title's background plays, or the land's song on its map (it starts once a tap or key lets audio run)
  const view = screen.id === "custom" ? screen.view : screen.id;
  const inQuest = view === "game" || view === "results" || view === "descend";
  useEffect(() => {
    if (!inQuest) audio.setScene(onVale ? landScene(land) : "title");
  }, [inQuest, onVale, land]);

  // hero portraits are rendered from the 3D models once, in the background
  useEffect(() => renderPortraits(), []);
  useAudioUnlock();

  return (
    <ErrorBoundary onReset={() => setScreen({ id: "title" })}>
      <div className="relative h-full w-full bg-ink" data-studs={studs || undefined}>
        {/* the 3D menu scene stays up between menu screens; the game and the vale's map have their own */}
        {view !== "game" && !onVale && <MenuBackdrop />}
        <Suspense fallback={null}>
          <div key={screen.id} className="anim-screen absolute inset-0">
            <CurrentScreen session={session} onLog={openLog} onHelp={() => setOverlay("help")} onSettings={() => setOverlay("settings")} />
          </div>
        </Suspense>
        {log && session.campaign && (
          <Suspense fallback={null}>
            <Logbook
              campaign={session.campaign}
              quest={log.quest}
              inside={screen.id === "game"}
              onRead={session.updateCampaign}
              onPlace={(to) => {
                setLog(null);
                setScreen({ id: "vale", to });
              }}
              onEnding={() => {
                setLog(null);
                setScreen({ id: "ending" });
              }}
              onCollection={screen.id === "camp" || screen.id === "vale" ? () => setScreen({ id: "journal", back: screen.id }) : undefined}
              onClose={() => setLog(null)}
            />
          </Suspense>
        )}
        {overlay === "help" && (
          <Suspense fallback={null}>
            <Help onClose={() => setOverlay(null)} />
          </Suspense>
        )}
        {overlay === "settings" && (
          <SettingsPanel
            onClose={() => setOverlay(null)}
            onReset={() => {
              setCampaign(loadCampaign());
              setScreen({ id: "title" });
            }}
          />
        )}
        {session.taken && <TabsModal onOurs={session.keepOurTable} onTheirs={session.takeTheirTable} />}
        {storageWarn !== null && (
          <div className="forge-ui f-plate anim-rise fixed bottom-4 left-1/2 z-[70] -translate-x-1/2 px-4 py-2 text-[0.88rem] text-[#ffb894]" role="alert">
            {t("err.storageFull")}
          </div>
        )}
        {update && view !== "game" && <UpdateBanner {...update} />}
        {DevTool && (
          <Suspense fallback={null}>
            <DevTool />
          </Suspense>
        )}
      </div>
    </ErrorBoundary>
  );
}

interface ScreenProps {
  session: Session;
  /** Opens the company's logbook. */
  onLog(quest: GameState | null): void;
  onHelp(): void;
  onSettings(): void;
}

/** The screen the session is on (its table and its results: below). */
function CurrentScreen({ session, onLog, onHelp, onSettings }: ScreenProps) {
  const { screen, setScreen, campaign, updateCampaign, startQuest, resumeQuest, playDaily } = session;
  const toTitle = () => setScreen({ id: "title" });
  switch (screen.id) {
    case "title":
      return (
        <Title
          campaign={campaign}
          slot={session.slot}
          onSelectSlot={session.selectSlot}
          onDeleteSlot={session.deleteSlot}
          onContinue={resumeQuest}
          onCampaign={() => setScreen({ id: "camp" })}
          onDelve={() => setScreen({ id: "delve" })}
          onVale={() => setScreen({ id: "vale" })}
          onCustom={() => setScreen({ id: "custom", view: "menu" })}
          onJournal={() => setScreen({ id: "journal" })}
          onDaily={() => setScreen({ id: "daily" })}
          onNew={() => setScreen({ id: "lands" })}
          onHelp={onHelp}
          onSettings={onSettings}
        />
      );
    case "lands":
      return <LandsScreen active={session.slot} chosen={screen.chosen} onNext={(region, slot) => setScreen({ id: "party", for: { region, slot } })} onBack={toTitle} />;
    case "party":
      return <PartySetup region={screen.for.region} onBack={() => setScreen({ id: "lands", chosen: screen.for })} onBegin={(c) => session.begin(c, screen.for.slot)} />;
    case "opening":
      // (Harrow Vale's story starts under its city's gate, by the camp; the others on the road)
      return campaign && <OpeningScreen key={campaign.started} campaign={campaign} onDone={() => setScreen({ id: campaign.region ? "vale" : "camp" })} />;
    case "camp": {
      if (!campaign) return null;
      // with a quest still under way the party that counts is the one down there: the road and the levels wait for it
      const quest = questUnderWay();
      const away = quest !== null;
      return (
        <>
          <CampaignScreen
            // (another campaign has other chapters)
            key={campaign.started}
            campaign={campaign}
            onStart={(id) => startQuest(id)}
            onMarket={(order) => setScreen({ id: "market", order })}
            onVale={(to) => setScreen({ id: "vale", to })}
            onEnding={() => setScreen({ id: "ending" })}
            onAgain={() => setScreen({ id: "again" })}
            onStory={(story) => setScreen({ id: "ending", story })}
            onCampaign={updateCampaign}
            onLevels={levelsTo(session, campaign, away)}
            log={{ unread: unread(campaign, quest?.facts), onOpen: () => onLog(quest) }}
            onBack={toTitle}
            onHelp={onHelp}
            onSettings={onSettings}
          />
          <CompanyWaiting session={session} campaign={campaign} away={away} />
        </>
      );
    }
    case "market":
      return campaign && <Market campaign={campaign} away={questUnderWay() !== null} order={screen.order} onChange={updateCampaign} onDone={() => setScreen({ id: screen.back ?? "camp" })} />;
    case "delve":
      return (
        <DelveScreen
          campaign={campaign}
          onCampaign={updateCampaign}
          onBegin={(id, mutators) => startQuest(id, mutators)}
          onMarket={campaign ? () => setScreen({ id: "market" }) : undefined}
          onBack={toTitle}
        />
      );
    case "vale": {
      if (!campaign) return null;
      const away = questUnderWay();
      return (
        <>
          <ValeScreen
            // (another campaign is another map)
            key={campaign.started}
            campaign={campaign}
            away={away}
            look={screen}
            log={{ unread: unread(campaign, away?.facts), onOpen: () => onLog(away) }}
            onCampaign={updateCampaign}
            onPlay={(id) => startQuest(id, undefined, true)}
            onResume={resumeQuest}
            onDrop={() => {
              clearQuest();
              setScreen({ id: "vale" });
            }}
            onMarket={() => setScreen({ id: "market", back: "vale" })}
            waiting={away === null && learners(campaign).length > 0}
            onBack={toTitle}
            onHelp={onHelp}
            onSettings={onSettings}
          />
          <CompanyWaiting session={session} campaign={campaign} away={away !== null} />
        </>
      );
    }
    case "ending":
      return (
        campaign && (
          <EndingScreen
            campaign={campaign}
            story={campaign.stories?.[screen.story ?? -1]}
            onDecide={(way) => {
              updateCampaign(settleLedger(campaign, way));
              const deed = deedOfWay(regionIn(campaign).ending.fact, way);
              if (deed) earnDeed(deed, Date.now());
            }}
            onLater={() => setScreen({ id: "camp" })}
            doors={[
              { id: "camp", icon: "candle", go: () => setScreen({ id: "camp" }) },
              { id: "again", icon: "scroll", go: () => setScreen({ id: "again" }) },
              { id: "vale", icon: "boots", go: () => setScreen({ id: "vale" }) },
              { id: "delve", icon: "door", go: () => setScreen({ id: "delve" }) },
            ]}
          />
        )
      );
    case "again":
      return (
        campaign &&
        mayBeginAgain(campaign) && (
          <NextReckoning
            campaign={campaign}
            away={questUnderWay() !== null}
            onBegin={(oaths, region) => {
              session.begin(beginAgain(campaign, oaths, Date.now(), region));
            }}
            onMarket={() => setScreen({ id: "market", back: "again" })}
            onBack={() => setScreen({ id: "camp" })}
          />
        )
      );
    case "journal":
      return <JournalScreen party={campaign?.party} onBack={() => setScreen({ id: screen.back ?? "title" })} />;
    case "daily":
      return <DailyScreen key={session.dailyAt} onPlay={(day) => playDaily(day)} onResume={(day) => playDaily(day, loadDaily(day))} onBack={toTitle} />;
    case "custom":
      return (
        <ScenarioPlay
          mine={campaign}
          onView={(view) => setScreen((s) => (s.id === "custom" && s.view !== view ? { ...s, view } : s))}
          onBack={toTitle}
          onHelp={onHelp}
          onSettings={onSettings}
        />
      );
    case "descend": {
      const d = parseDelveId(screen.questId);
      return (
        d && (
          <DescendScreen
            questId={screen.questId}
            floor={d.floor + 1}
            floors={d.floors}
            campaign={campaign ?? undefined}
            onCampaign={updateCampaign}
            onReady={() => startQuest(screen.questId, screen.mutators)}
          />
        )
      );
    }
    case "game":
      return <Table session={session} screen={screen} onLog={onLog} onHelp={onHelp} onSettings={onSettings} />;
    case "results":
      return <Ending session={session} screen={screen} />;
  }
}

/** What the button to the levels' choices put off does, while there are any. */
const levelsTo = (session: Session, campaign: Campaign, away: boolean) => (!away && learners(campaign).length ? () => session.setLevelsLater(false) : undefined);

function CompanyWaiting({ session, campaign, away }: { session: Session; campaign: Campaign; away: boolean }) {
  return <WaitingOnRoad campaign={campaign} away={away} later={session.levelsLater} onLater={() => session.setLevelsLater(true)} onChange={session.updateCampaign} />;
}

/** The quest on the table: the campaign's, a delve's, the vale's, or today's vault. */
function Table({ session, screen, onLog, onHelp, onSettings }: ScreenProps & { screen: Extract<Screen, { id: "game" }> }) {
  const { campaign, setCampaign, setScreen, setLevelsLater } = session;
  const { day } = screen;
  const party = screen.over?.before ?? (day ? { ...newCampaign(), party: dailyOf(day).party } : (campaign ?? newCampaign()));
  const home: Screen = { id: day ? "daily" : fromMap(party, screen.start.questId) ? "vale" : "title" };
  return (
    <FigureGate key={screen.key} ids={gameFigures(screen.start)} title={questT(screen.start.questId, "title")} onBack={() => setScreen(home)}>
      <Game
        key={screen.key}
        start={screen.start}
        campaign={party}
        resume={screen.resume}
        store={day ? dailyStore(day) : SLOT_STORE}
        onExit={() => setScreen(home)}
        onLog={campaign && !day ? onLog : undefined}
        onHelp={onHelp}
        onSettings={onSettings}
        onOver={(end) => {
          const { next, written } = recordEnd(party, end.state, { tally: end.tally, gold: end.stats.gold, day, now: Date.now() });
          if (!day) setCampaign(next);
          setScreen({ ...screen, over: { before: party, written } });
        }}
        onEnd={(end) => {
          setLevelsLater(false);
          // a walk through the village has no results: back on the map
          if (questById(end.state.questId).peaceful) return setScreen({ id: "vale" });
          setScreen({ id: "results", end, before: party, day, written: screen.over?.written });
        }}
      />
    </FigureGate>
  );
}

/** How that quest ended, and where to go from there. */
function Ending({ session, screen }: { session: Session; screen: Extract<Screen, { id: "results" }> }) {
  const { campaign, setScreen, updateCampaign, startQuest, playDaily } = session;
  const { day, end, before } = screen;
  const onMap = !day && fromMap(before, end.state.questId);
  // the last chapter is just won: the last word comes before anything else
  const ends = !day && end.won && campaign !== null && end.state.questId === regionIn(campaign).ending.chapter && ledgerWaits(campaign);
  return (
    <Results
      end={end}
      campaign={day ? before : (campaign ?? before)}
      to={ends ? endingKey(regionIn(campaign), "open") : undefined}
      onCamp={() => setScreen({ id: ends ? "ending" : day ? "daily" : onMap ? "vale" : "camp" })}
      onRetry={() => (day ? playDaily(day) : startQuest(end.state.questId, end.state.mutators, onMap))}
      onMarket={!day && !onMap && !ends ? () => setScreen({ id: "market" }) : undefined}
      before={before}
      onMap={onMap}
      custom={Boolean(day)}
      day={day}
      written={screen.written}
      onDescend={day ? undefined : session.descendFrom(end)}
      onCampaign={day ? undefined : updateCampaign}
      onPick={(pick) => {
        if (!day && campaign?.pendingTrinket) updateCampaign(resolvePendingTrinket(campaign, pick));
      }}
    />
  );
}
