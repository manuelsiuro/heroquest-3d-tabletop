import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { learners, learnTalent, newCampaign, resolvePendingTrinket, type Campaign } from "./engine/campaign";
import { devBridge } from "./dev/bridge";
import { audio } from "./game/audio";
import { getSettings, useSettings } from "./game/settings";
import { voice } from "./game/voice";
import { renderPortraits } from "./render/portraits";
import {
  SLOT_STORE,
  dailyStore,
  loadDaily,
  clearQuest,
  deleteSaveSlot,
  getActiveSlot,
  loadCampaign,
  loadQuest,
  keepOurs,
  onOtherTab,
  onStorageError,
  questUnderWay,
  takeTheirs,
  QuestSave,
  type Shared,
  saveCampaign,
  setActiveSlot,
} from "./game/storage";
import { activateCustomScenario, deactivateCustomScenario } from "./content/customScenarios";
import type { DelveMutator, GameState } from "./engine/types";
import { setLang, t, useLang } from "./i18n";
import { ErrorBoundary } from "./ui/components/ErrorBoundary";
import { SettingsPanel } from "./ui/screens/Settings";
import { Title } from "./ui/screens/Title";
import { RoadScene } from "./ui/camp/Road";
import { TalentChoice } from "./ui/camp/Talents";
import { menuStage } from "./ui/stage/menuStage";
import { dailyOf } from "./engine/daily";
import type { Written } from "./game/book";
import { recordEnd } from "./game/record";
import { Modal } from "./ui/components/Modal";
import { useTransient } from "./ui/components/hooks";
import { PartySetup } from "./ui/screens/PartySetup";
import { CampaignScreen } from "./ui/screens/Campaign";
import { Market } from "./ui/screens/Market";
import type { QuestEnd } from "./ui/screens/Game";
import { Results } from "./ui/screens/Results";
import { FigureGate } from "./ui/components/FigureGate";
import { TrinketOffer } from "./ui/hud/TrinketOffer";
import { questT } from "./ui/text";
import { gameFigures } from "./render/models";
import { questById } from "./content/quests";
import { MenuBackdrop } from "./ui/stage/MenuBackdrop";
import { createGame } from "./engine/state";
import { delveId, parseDelveId } from "./content/delve/spec";
import { isWorld } from "./content/world/ids";
import type { PlaceId } from "./content/world/places";
import { fromMap, setOutOn, villageSeed, worldOf } from "./engine/journey";

// Heavy secondary screens loaded on demand to keep initial App Shell fast
const Game = lazy(() => import("./ui/screens/Game").then((m) => ({ default: m.Game })));
const Help = lazy(() => import("./ui/screens/Help").then((m) => ({ default: m.Help })));
const DelveScreen = lazy(() => import("./ui/screens/Delve").then((m) => ({ default: m.DelveScreen })));
const DescendScreen = lazy(() => import("./ui/screens/Delve").then((m) => ({ default: m.DescendScreen })));
const JournalScreen = lazy(() => import("./ui/screens/Journal").then((m) => ({ default: m.JournalScreen })));
const ValeScreen = lazy(() => import("./ui/screens/Vale").then((m) => ({ default: m.ValeScreen })));
const DailyScreen = lazy(() => import("./ui/screens/Daily").then((m) => ({ default: m.DailyScreen })));
const CustomScenariosScreen = lazy(() => import("./ui/screens/CustomScenarios").then((m) => ({ default: m.CustomScenariosScreen })));

// the developer drawer: dev server only, absent from the production build
const DevTool = import.meta.env.DEV ? lazy(() => import("./dev/DevTool")) : null;

export type Screen =
  | { id: "title" }
  | { id: "party" }
  | { id: "camp" }
  /** `back`: where the traders stand, if not at the camp: a village on the map. */
  | { id: "market"; back?: "vale" }
  | { id: "delve" }
  /** `to`: the place to look at first. */
  | { id: "vale"; to?: PlaceId }
  | { id: "custom" }
  | { id: "descend"; questId: string; mutators?: DelveMutator[] }
  | { id: "journal" }
  | { id: "daily" }
  | { id: "game"; start: GameState; resume: QuestSave | null; key: number; custom?: boolean; day?: string; /** It is over and recorded, its last action still playing: the company as it set out. */ over?: { before: Campaign; written?: Written } }
  | { id: "results"; end: QuestEnd; before: Campaign; custom?: boolean; day?: string; written?: Written };

export default function App() {
  useLang();
  const settings = useSettings();
  const [screen, setScreen] = useState<Screen>({ id: "title" });
  const [slot, setSlot] = useState(() => getActiveSlot());
  const [campaign, setCampaign] = useState<Campaign | null>(() =>
    loadCampaign(),
  );
  const [overlay, setOverlay] = useState<null | "help" | "settings">(null);
  const [update, setUpdate] = useState<null | (() => void)>(null);
  /** The player tapped Reload: the banner shows the update under way until the page reloads. */
  const [updating, setUpdating] = useState(false);
  const [storageWarn, setStorageWarn] = useTransient<number>(5000);
  /** Another tab went on with the slot, or today's vault, of the quest on this one's table: the player chooses whose progress stays. */
  const [taken, setTaken] = useState(false);
  /** Counts the changes other tabs made to today's vault while its screen is up: it is read again. */
  const [dailyAt, setDailyAt] = useState(0);
  /** A road scene's outcome is on screen (the campaign has moved on already). */
  const [onRoad, setOnRoad] = useState(false);
  /** The talent choice was put off: the war table's button opens it again. */
  const [talentsLater, setTalentsLater] = useState(false);

  useEffect(() => onStorageError(() => setStorageWarn(Date.now())), [setStorageWarn]);

  // between quests everything is stored as it happens, so the other tab's progress is simply shown;
  // a quest on the table (or its results) would be lost
  const onTaken = useRef<(what: Shared) => void>(() => {});
  onTaken.current = (what) => {
    const onTable = (screen.id === "game" || screen.id === "results") && !screen.custom ? (screen.day ? "daily" : "slot") : null;
    if (onTable === what) setTaken(true);
    else if (what === "slot") setCampaign(takeTheirs());
    else setDailyAt((n) => n + 1);
  };
  useEffect(() => onOtherTab((what) => onTaken.current(what)), []);

  // a faint scrape when a mouse passes onto a forged control (not on touch: there is no hover)
  useEffect(() => {
    let last = 0;
    let current: Element | null = null;
    const on = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const el = (e.target as Element | null)?.closest?.(
        ".f-btn, .f-menu-item, .f-choice, .f-tab, .f-slot",
      );
      if (el === current) return;
      current = el ?? null;
      if (!el || (el as HTMLButtonElement).disabled) return;
      const now = performance.now();
      if (now - last < 70) return;
      last = now;
      audio.play("hover");
    };
    window.addEventListener("pointerover", on);
    return () => window.removeEventListener("pointerover", on);
  }, []);

  useEffect(() => {
    const on = (e: Event) =>
      setUpdate(
        () => (e as CustomEvent<{ restart: () => void }>).detail.restart,
      );
    window.addEventListener("ashen-update", on);
    return () => window.removeEventListener("ashen-update", on);
  }, []);

  // each setting's global effect runs only when that setting changes
  useEffect(() => setLang(settings.lang), [settings.lang]);
  useEffect(() => {
    audio.setVolumes(settings.music, settings.sfx, settings.muted);
  }, [settings.music, settings.sfx, settings.muted]);
  useEffect(() => {
    audio.setVoice(settings.voice);
    voice.enable(settings.voice > 0 && !settings.muted);
  }, [settings.voice, settings.muted]);
  // what the last screen was saying stops with it (a cleanup: it runs before the new screen speaks)
  useEffect(() => voice.stop, [screen.id]);
  useEffect(() => {
    document.documentElement.dataset.reducedMotion = String(
      settings.reducedMotion,
    );
  }, [settings.reducedMotion]);

  const onVale = screen.id === "vale";
  // outside a quest the title's background plays, or the road song on the vale's map (it starts once a tap or key lets audio run)
  const inQuest =
    screen.id === "game" || screen.id === "results" || screen.id === "descend";
  useEffect(() => {
    if (!inQuest) audio.setScene(onVale ? "vale" : "title");
  }, [inQuest, onVale]);

  // hero portraits are rendered from the 3D models once, in the background
  useEffect(() => renderPortraits(), []);

  // the first gesture unlocks audio
  useEffect(() => {
    const events = ["pointerup", "touchend", "click", "keydown"] as const;
    const unlock = () => {
      // stays on for the whole visit: the context can stop again later (a call, a hidden tab)
      if (audio.running) return;
      audio.unlock();
      const { music, sfx, muted } = getSettings();
      audio.setVolumes(music, sfx, muted);
    };
    // pointerup/touchend/click are user activations on touch screens (pointerdown is not),
    // so keep listening until the audio context is actually running
    for (const ev of events) window.addEventListener(ev, unlock);
    return () => {
      for (const ev of events) window.removeEventListener(ev, unlock);
    };
  }, []);

  const updateCampaign = useCallback((c: Campaign) => {
    setCampaign(c);
    saveCampaign(c);
  }, []);

  /** A new game of a quest with the company (its creatures and loot are drawn here, before their models load). */
  const newGame = (questId: string, mutators?: DelveMutator[], custom?: boolean) => {
    const c = campaign ?? newCampaign();
    const quest = questById(questId);
    const seed = (import.meta.env.DEV ? devBridge.takeSeed() : null) ?? (quest.peaceful ? villageSeed(c, questId) : (Date.now() & 0x7fffffff) ^ 0x5bd1e995);
    const start = createGame(quest, c.party, seed, { difficulty: c.difficulty, mutators, blessing: custom ? undefined : c.blessing, ...(isWorld(questId) ? { facts: worldOf(c).facts, hour: worldOf(c).watch } : {}) });
    setScreen({ id: "game", start, resume: null, key: Date.now(), custom });
  };

  /** Today's vault, from the start or where it was left. */
  const playDaily = (day: string, resume: QuestSave | null = null) => {
    const d = dailyOf(day);
    if (!resume) {
      // (a new start is the player's own choice: it goes over what another tab stored, which is then told)
      loadDaily(day);
      dailyStore(day).clear();
    }
    setScreen({ id: "game", start: resume?.state ?? createGame(questById(d.questId), d.party, d.seed, { mutators: d.mutators }), resume, key: Date.now(), day });
  };

  /** `onMap`: set out from the vale's map, and back to it after. */
  const startQuest = (questId: string, mutators?: DelveMutator[], onMap = false) => {
    clearQuest();
    if (campaign) updateCampaign(setOutOn(campaign, questId, onMap));
    newGame(questId, mutators);
  };

  /** Back to the quest under way (the camp if there is none). */
  const resumeQuest = () => {
    const q = loadQuest();
    if (q) setScreen({ id: "game", start: q.state, resume: q, key: Date.now() });
    else setScreen({ id: "camp" });
  };

  /** A delve floor won with floors still below: the way down (the stair's short screen, then the next floor). */
  const descendFrom = (end: { won: boolean; state: { questId: string; mutators?: DelveMutator[] } }) => {
    const d = parseDelveId(end.state.questId);
    if (!end.won || !d || d.floor >= d.floors - 1) return undefined;
    return () => setScreen({ id: "descend", questId: delveId({ ...d, floor: d.floor + 1 }), mutators: end.state.mutators });
  };

  // the developer drawer reaches the campaign and quest start through the bridge
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    devBridge.app = {
      screen: () => screen.id,
      campaign: () => campaign,
      setCampaign: updateCampaign,
      startQuest: (id, seed) => {
        devBridge.nextSeed = seed ?? null;
        startQuest(id);
      },
      newCampaign: () => {
        clearQuest();
        updateCampaign(newCampaign());
        setScreen({ id: "camp" });
      },
    };
    devBridge.changed();
  });

  // the campaign screen without a campaign (none yet, or progress just reset): a new company first
  const campless = screen.id === "camp" && !campaign;
  useEffect(() => {
    if (campless) setScreen({ id: "party" });
  }, [campless]);

  const openHelp = () => setOverlay("help");
  const openSettings = () => setOverlay("settings");

  /** What waits for the company between quests, at the camp and on the map alike: the road's scene, a talent to learn, a trinket. */
  const waiting = (c: Campaign, away: boolean) => (
    <>
      {!c.pendingTrinket && ((c.road && !away) || onRoad) && (
        <RoadScene
          campaign={c}
          onChange={(next) => {
            setOnRoad(true);
            updateCampaign(next);
          }}
          onDone={() => setOnRoad(false)}
        />
      )}
      {!away && !c.pendingTrinket && !c.road && !onRoad && !talentsLater && learners(c)[0] && (
        <TalentChoice
          key={`${learners(c)[0]}${c.party.find((p) => p.cls === learners(c)[0])!.talents?.length ?? 0}`}
          hero={c.party.find((p) => p.cls === learners(c)[0])!}
          won={c.completed.length}
          onPick={(cls, id) => {
            audio.play("raise");
            menuStage.play(cls, "cheer");
            updateCampaign(learnTalent(c, cls, id));
          }}
          onLater={() => setTalentsLater(true)}
        />
      )}
      {c.pendingTrinket && (
        <TrinketOffer
          offer={c.pendingTrinket}
          worn={c.party.find((p) => p.cls === c.pendingTrinket!.hero)?.trinket}
          onPick={(pick) => updateCampaign(resolvePendingTrinket(c, pick))}
        />
      )}
    </>
  );

  /** The day of today's vault on the table or in the results. */
  const tableDay = screen.id === "game" || screen.id === "results" ? screen.day : undefined;

  let body: React.ReactNode = null;
  switch (screen.id) {
    case "title":
      body = (
        <Title
          campaign={campaign}
          slot={slot}
          onSelectSlot={(n) => {
            const next = setActiveSlot(n);
            setSlot(next);
            setCampaign(loadCampaign(next));
            setTalentsLater(false);
          }}
          onDeleteSlot={(n) => {
            deleteSaveSlot(n);
            if (n === slot) setCampaign(null);
          }}
          onContinue={resumeQuest}
          onCampaign={() => setScreen({ id: "camp" })}
          onDelve={() => setScreen({ id: "delve" })}
          onVale={() => setScreen({ id: "vale" })}
          onCustom={() => setScreen({ id: "custom" })}
          onJournal={() => setScreen({ id: "journal" })}
          onDaily={() => setScreen({ id: "daily" })}
          onNew={() => setScreen({ id: "party" })}
          onHelp={openHelp}
          onSettings={openSettings}
        />
      );
      break;
    case "party":
      body = (
        <PartySetup
          onBack={() => setScreen({ id: "title" })}
          onBegin={(c) => {
            clearQuest();
            updateCampaign(c);
            setScreen({ id: "camp" });
          }}
        />
      );
      break;
    case "camp": {
      // with a quest still under way the party that counts is the one down there: the road and the talents wait for it
      const away = questUnderWay() !== null;
      body = campaign ? (
        <>
          <CampaignScreen
            campaign={campaign}
            onStart={(id) => startQuest(id)}
            onMarket={() => setScreen({ id: "market" })}
            onVale={(to) => setScreen({ id: "vale", to })}
            onCampaign={updateCampaign}
            onTalents={!away && learners(campaign).length ? () => setTalentsLater(false) : undefined}
            onBack={() => setScreen({ id: "title" })}
            onHelp={openHelp}
            onSettings={openSettings}
          />
          {waiting(campaign, away)}
        </>
      ) : null;
      break;
    }
    case "market":
      body = campaign ? (
        <Market
          campaign={campaign}
          away={questUnderWay() !== null}
          onChange={updateCampaign}
          onDone={() => setScreen({ id: screen.back ?? "camp" })}
        />
      ) : null;
      break;
    case "delve":
      body = (
        <DelveScreen
          campaign={campaign}
          onCampaign={updateCampaign}
          onBegin={(id, mutators) => startQuest(id, mutators)}
          onMarket={campaign ? () => setScreen({ id: "market" }) : undefined}
          onBack={() => setScreen({ id: "title" })}
        />
      );
      break;
    case "vale": {
      const away = questUnderWay();
      body = campaign ? (
        <>
          <ValeScreen
            campaign={campaign}
            away={away}
            to={screen.to}
            onCampaign={updateCampaign}
            onPlay={(id) => startQuest(id, undefined, true)}
            onResume={resumeQuest}
            onDrop={() => {
              clearQuest();
              setScreen({ id: "vale" });
            }}
            onMarket={() => setScreen({ id: "market", back: "vale" })}
            onTalents={!away && learners(campaign).length ? () => setTalentsLater(false) : undefined}
            onBack={() => setScreen({ id: "title" })}
            onHelp={openHelp}
            onSettings={openSettings}
          />
          {waiting(campaign, away !== null)}
        </>
      ) : null;
      break;
    }
    case "journal":
      body = <JournalScreen onBack={() => setScreen({ id: "title" })} />;
      break;
    case "daily":
      body = <DailyScreen key={dailyAt} onPlay={(day) => playDaily(day)} onResume={(day) => playDaily(day, loadDaily(day))} onBack={() => setScreen({ id: "title" })} />;
      break;
    case "custom":
      body = (
        <CustomScenariosScreen
          onPlay={(pack) => newGame(activateCustomScenario(pack), undefined, true)}
          onBack={() => setScreen({ id: "title" })}
        />
      );
      break;
    case "descend": {
      const d = parseDelveId(screen.questId);
      const next = screen.questId;
      const mutators = screen.mutators;
      body = d ? (
        <DescendScreen
          questId={next}
          floor={d.floor + 1}
          floors={d.floors}
          campaign={campaign ?? undefined}
          onCampaign={updateCampaign}
          onReady={() => startQuest(next, mutators)}
        />
      ) : null;
      break;
    }
    case "game": {
      const { custom, day } = screen;
      const party = screen.over?.before ?? (day ? { ...newCampaign(), party: dailyOf(day).party } : (campaign ?? newCampaign()));
      const home: Screen = { id: custom ? "custom" : day ? "daily" : fromMap(party, screen.start.questId) ? "vale" : "title" };
      body = (
        <FigureGate
          key={screen.key}
          ids={gameFigures(screen.start)}
          title={questT(screen.start.questId, "title")}
          onBack={() => {
            if (custom) deactivateCustomScenario(screen.start.questId);
            setScreen(home);
          }}
        >
          <Game
            key={screen.key}
            start={screen.start}
            campaign={party}
            resume={screen.resume}
            store={custom ? null : day ? dailyStore(day) : SLOT_STORE}
            onExit={() => {
              if (custom) deactivateCustomScenario(screen.start.questId);
              setScreen(home);
            }}
            onHelp={openHelp}
            onSettings={openSettings}
            onOver={(end) => {
              // a scenario of the library changes neither the campaign nor the company's book
              if (custom) return;
              const { next, written } = recordEnd(party, end.state, { tally: end.tally, gold: end.stats.gold, day, now: Date.now() });
              if (!day) setCampaign(next);
              setScreen({ ...screen, over: { before: party, written } });
            }}
            onEnd={(end) => {
              setTalentsLater(false);
              // a walk through the village has no results: back on the map
              if (questById(end.state.questId).peaceful) return setScreen({ id: "vale" });
              setScreen({ id: "results", end, before: party, custom, day, written: screen.over?.written });
            }}
          />
        </FigureGate>
      );
      break;
    }
    case "results": {
      const activeCamp = screen.day ? screen.before : (campaign ?? screen.before);
      const onMap = !screen.custom && !screen.day && fromMap(screen.before, screen.end.state.questId);
      body = (
        <Results
          end={screen.end}
          campaign={activeCamp}
          onCamp={() => {
            if (screen.custom) {
              deactivateCustomScenario(screen.end.state.questId);
              setScreen({ id: "custom" });
            } else if (screen.day) setScreen({ id: "daily" });
            else setScreen({ id: onMap ? "vale" : "camp" });
          }}
          onRetry={() => {
            if (screen.day) playDaily(screen.day);
            else if (screen.custom) newGame(screen.end.state.questId, undefined, true);
            else startQuest(screen.end.state.questId, screen.end.state.mutators, onMap);
          }}
          onMarket={!screen.custom && !screen.day && !onMap ? () => setScreen({ id: "market" }) : undefined}
          before={screen.before}
          onMap={onMap}
          custom={screen.custom || Boolean(screen.day)}
          day={screen.day}
          written={screen.written}
          onDescend={screen.custom || screen.day ? undefined : descendFrom(screen.end)}
          onPick={(pick) => {
            if (screen.custom || screen.day) return;
            if (campaign?.pendingTrinket) updateCampaign(resolvePendingTrinket(campaign, pick));
          }}
        />
      );
      break;
    }
  }

  return (
    <ErrorBoundary onReset={() => setScreen({ id: "title" })}>
      <div className="relative h-full w-full bg-ink">
        {/* the 3D menu scene stays up between menu screens; the game and the vale's map have their own */}
        {screen.id !== "game" && screen.id !== "vale" && <MenuBackdrop />}
        <Suspense fallback={null}>
          <div key={screen.id} className="anim-screen absolute inset-0">
            {body}
          </div>
        </Suspense>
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
        {taken && (
          <Modal
            title={t("tabs.title")}
            footer={
              <>
                <button
                  className="f-btn"
                  onClick={() => {
                    keepOurs(tableDay ? "daily" : "slot");
                    setTaken(false);
                  }}
                >
                  {t("tabs.ours")}
                </button>
                <button
                  className="f-btn f-btn-ember"
                  data-autofocus
                  onClick={() => {
                    setTaken(false);
                    if (tableDay) {
                      const theirs = loadDaily(tableDay);
                      if (theirs) playDaily(tableDay, theirs);
                      else setScreen({ id: "daily" });
                      return;
                    }
                    setCampaign(takeTheirs());
                    resumeQuest();
                  }}
                >
                  {t("tabs.theirs")}
                </button>
              </>
            }
          >
            <p>{t("tabs.text")}</p>
          </Modal>
        )}
        {storageWarn !== null && (
          <div className="forge-ui f-plate anim-rise fixed bottom-4 left-1/2 z-[70] -translate-x-1/2 px-4 py-2 text-[0.88rem] text-[#ffb894]" role="alert">
            {t("err.storageFull")}
          </div>
        )}
      {update && screen.id !== "game" && (
        <div
          className="forge-ui f-plate anim-rise fixed top-3 left-1/2 z-[60] flex w-max max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-3 py-1.5 pr-1.5 pl-4 text-[0.95rem] text-[#eadbbf]"
          role="status"
        >
          {updating ? (
            // tapped: the new version takes over and the page reloads (a second or two)
            <span className="flex min-h-10 items-center gap-2.5 pr-3" aria-live="polite">
              <span
                className="size-5 rounded-full border-2 border-[#ffb35c]/25 border-t-[#ffb35c] motion-safe:animate-spin"
                aria-hidden="true"
              />
              {t("misc.updating")}
            </span>
          ) : (
            <>
              {t("misc.updateReady")}
              <button
                className="f-btn f-btn-ember !min-h-10 !px-4"
                onClick={() => {
                  setUpdating(true);
                  update();
                }}
              >
                {t("misc.reload")}
              </button>
            </>
          )}
        </div>
      )}
        {DevTool && (
          <Suspense fallback={null}>
            <DevTool />
          </Suspense>
        )}
      </div>
    </ErrorBoundary>
  );
}
