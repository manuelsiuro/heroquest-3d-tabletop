import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { finishQuest, newCampaign, type Campaign } from "./engine/campaign";
import { devBridge } from "./dev/bridge";
import { audio } from "./game/audio";
import { getSettings, useSettings } from "./game/settings";
import { renderPortraits } from "./render/portraits";
import {
  clearQuest,
  loadCampaign,
  loadQuest,
  QuestSave,
  saveCampaign,
} from "./game/storage";
import { setLang, t, useLang } from "./i18n";
import { Help } from "./ui/screens/Help";
import { ErrorBoundary } from "./ui/components/ErrorBoundary";
import { SettingsPanel } from "./ui/screens/Settings";
import { Title } from "./ui/screens/Title";
import { PartySetup } from "./ui/screens/PartySetup";
import { CampaignScreen } from "./ui/screens/Campaign";
import { Armory } from "./ui/screens/Armory";
import { Game, QuestEnd } from "./ui/screens/Game";
import { Results } from "./ui/screens/Results";
import { FigureGate } from "./ui/components/FigureGate";
import { questFigures } from "./render/models";
import { questById } from "./content/quests";
import { MenuBackdrop } from "./ui/stage/MenuBackdrop";
import { DelveScreen, DescendScreen } from "./ui/screens/Delve";
import { delveId, parseDelveId } from "./content/delve/spec";

// the developer drawer: dev server only, absent from the production build
const DevTool = import.meta.env.DEV ? lazy(() => import("./dev/DevTool")) : null;

export type Screen =
  | { id: "title" }
  | { id: "party" }
  | { id: "camp" }
  | { id: "armory" }
  | { id: "delve" }
  | { id: "descend"; questId: string }
  | { id: "game"; questId: string; resume: QuestSave | null; key: number }
  | { id: "results"; end: QuestEnd; before: Campaign };

export default function App() {
  useLang();
  const settings = useSettings();
  const [screen, setScreen] = useState<Screen>({ id: "title" });
  const [campaign, setCampaign] = useState<Campaign | null>(() =>
    loadCampaign(),
  );
  const [overlay, setOverlay] = useState<null | "help" | "settings">(null);
  const [update, setUpdate] = useState<null | (() => void)>(null);
  /** The player tapped Reload: the banner shows the update under way until the page reloads. */
  const [updating, setUpdating] = useState(false);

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
    document.documentElement.dataset.reducedMotion = String(
      settings.reducedMotion,
    );
  }, [settings.reducedMotion]);

  // outside a quest the title's background plays (it starts once a tap or key lets audio run)
  const inQuest =
    screen.id === "game" || screen.id === "results" || screen.id === "descend";
  useEffect(() => {
    if (!inQuest) audio.setScene("title");
  }, [inQuest]);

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

  const startQuest = (questId: string, resume: QuestSave | null = null) => {
    if (!resume) clearQuest();
    setScreen({ id: "game", questId, resume, key: Date.now() });
  };

  /** A delve floor won with floors still below: the way down (the stair's short screen, then the next floor). */
  const descendFrom = (end: { won: boolean; state: { questId: string } }) => {
    const d = parseDelveId(end.state.questId);
    if (!end.won || !d || d.floor >= d.floors - 1) return undefined;
    return () => setScreen({ id: "descend", questId: delveId({ ...d, floor: d.floor + 1 }) });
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

  let body: React.ReactNode = null;
  switch (screen.id) {
    case "title":
      body = (
        <Title
          campaign={campaign}
          onContinue={() => {
            const q = loadQuest();
            if (q) startQuest(q.state.questId, q);
            else setScreen({ id: "camp" });
          }}
          onCampaign={() => setScreen({ id: "camp" })}
          onDelve={() => setScreen({ id: "delve" })}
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
    case "camp":
      body = campaign ? (
        <CampaignScreen
          campaign={campaign}
          onStart={(id) => startQuest(id)}
          onArmory={() => setScreen({ id: "armory" })}
          onBack={() => setScreen({ id: "title" })}
          onHelp={openHelp}
          onSettings={openSettings}
        />
      ) : null;
      break;
    case "armory":
      body = campaign ? (
        <Armory
          campaign={campaign}
          onChange={updateCampaign}
          onDone={() => setScreen({ id: "camp" })}
        />
      ) : null;
      break;
    case "delve":
      body = (
        <DelveScreen
          onBegin={(id) => startQuest(id)}
          onBack={() => setScreen({ id: "title" })}
        />
      );
      break;
    case "descend": {
      const d = parseDelveId(screen.questId);
      const next = screen.questId;
      body = d ? (
        <DescendScreen
          questId={next}
          floor={d.floor + 1}
          floors={d.floors}
          onReady={() => startQuest(next)}
        />
      ) : null;
      break;
    }
    case "game":
      body = campaign ? (
        <FigureGate
          key={screen.key}
          ids={questFigures(
            questById(screen.questId),
            campaign.party.map((h) => h.cls),
          )}
          onBack={() => setScreen({ id: "title" })}
        >
          <Game
            key={screen.key}
            questId={screen.questId}
            campaign={campaign}
            resume={screen.resume}
            onExit={() => setScreen({ id: "title" })}
            onHelp={openHelp}
            onSettings={openSettings}
            onEnd={(end, next) => {
              const before = campaign;
              updateCampaign(next);
              setScreen({ id: "results", end, before });
            }}
          />
        </FigureGate>
      ) : null;
      break;
    case "results":
      body = campaign ? (
        <Results
          end={screen.end}
          campaign={campaign}
          onCamp={() => setScreen({ id: "camp" })}
          onRetry={() => startQuest(screen.end.state.questId)}
          onDescend={descendFrom(screen.end)}
          onPick={(pick) =>
            // the quest's end folded again from the campaign it began with, now with the trinket chosen
            updateCampaign(
              finishQuest(
                screen.before,
                screen.end.state,
                questById(screen.end.state.questId).reward,
                pick,
              ),
            )
          }
        />
      ) : null;
      break;
  }

  return (
    <div className="relative h-full w-full bg-ink">
      {/* the 3D menu scene stays up between menu screens; the game has its own */}
      {screen.id !== "game" && <MenuBackdrop />}
      <ErrorBoundary onReset={() => setScreen({ id: "title" })}>
        <div key={screen.id} className="anim-screen absolute inset-0">
          {body}
        </div>
      </ErrorBoundary>
      {overlay === "help" && <Help onClose={() => setOverlay(null)} />}
      {overlay === "settings" && (
        <SettingsPanel
          onClose={() => setOverlay(null)}
          onReset={() => {
            setCampaign(null);
            setScreen({ id: "title" });
          }}
        />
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
  );
}
