import { useCallback, useEffect, useState } from "react";
import type { Campaign } from "./engine/campaign";
import { audio } from "./game/audio";
import { useSettings } from "./game/settings";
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

export type Screen =
  | { id: "title" }
  | { id: "party" }
  | { id: "camp" }
  | { id: "armory" }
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

  useEffect(() => {
    const on = (e: Event) =>
      setUpdate(
        () => (e as CustomEvent<{ restart: () => void }>).detail.restart,
      );
    window.addEventListener("ashen-update", on);
    return () => window.removeEventListener("ashen-update", on);
  }, []);

  useEffect(() => {
    setLang(settings.lang);
    audio.setVolumes(settings.music, settings.sfx, settings.muted);
    document.documentElement.dataset.reducedMotion = String(
      settings.reducedMotion,
    );
  }, [settings]);

  // outside a quest the title's background plays (it starts once a tap or key lets audio run)
  const inQuest = screen.id === "game" || screen.id === "results";
  useEffect(() => {
    if (inQuest) return;
    audio.setIntensity(0);
    audio.startMusic("title");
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
      audio.setVolumes(settings.music, settings.sfx, settings.muted);
    };
    // pointerup/touchend/click are user activations on touch screens (pointerdown is not),
    // so keep listening until the audio context is actually running
    for (const ev of events) window.addEventListener(ev, unlock);
    return () => {
      for (const ev of events) window.removeEventListener(ev, unlock);
    };
  }, [settings.music, settings.sfx, settings.muted]);

  const updateCampaign = useCallback((c: Campaign) => {
    setCampaign(c);
    saveCampaign(c);
  }, []);

  const startQuest = (questId: string, resume: QuestSave | null = null) => {
    if (!resume) clearQuest();
    setScreen({ id: "game", questId, resume, key: Date.now() });
  };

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
      if (!campaign) queueMicrotask(() => setScreen({ id: "party" }));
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
        />
      ) : null;
      break;
  }

  return (
    <div className="relative h-full w-full">
      <ErrorBoundary onReset={() => setScreen({ id: "title" })}>
        {body}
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
          className="panel anim-rise fixed top-3 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-3 py-1.5 pr-1.5 pl-4 text-sm"
          role="status"
        >
          {t("misc.updateReady")}
          <button className="btn btn-primary h-9 min-h-9" onClick={update}>
            {t("misc.reload")}
          </button>
        </div>
      )}
    </div>
  );
}
