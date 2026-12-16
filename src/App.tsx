import { useCallback, useEffect, useState } from 'react';
import type { Campaign } from './engine/campaign';
import { audio } from './game/audio';
import { useSettings } from './game/settings';
import { clearQuest, loadCampaign, loadQuest, QuestSave, saveCampaign } from './game/storage';
import { setLang, useLang } from './i18n';
import { Help } from './ui/screens/Help';
import { SettingsPanel } from './ui/screens/Settings';
import { Title } from './ui/screens/Title';
import { PartySetup } from './ui/screens/PartySetup';
import { CampaignScreen } from './ui/screens/Campaign';
import { Armory } from './ui/screens/Armory';
import { Game, QuestEnd } from './ui/screens/Game';
import { Results } from './ui/screens/Results';

export type Screen =
  | { id: 'title' }
  | { id: 'party' }
  | { id: 'camp' }
  | { id: 'armory' }
  | { id: 'game'; questId: string; resume: QuestSave | null; key: number }
  | { id: 'results'; end: QuestEnd; before: Campaign };

export default function App() {
  useLang();
  const settings = useSettings();
  const [screen, setScreen] = useState<Screen>({ id: 'title' });
  const [campaign, setCampaign] = useState<Campaign | null>(() => loadCampaign());
  const [overlay, setOverlay] = useState<null | 'help' | 'settings'>(null);

  useEffect(() => {
    setLang(settings.lang);
    audio.setVolumes(settings.music, settings.sfx, settings.muted);
    document.documentElement.dataset.reducedMotion = String(settings.reducedMotion);
  }, [settings]);

  // the first gesture unlocks audio
  useEffect(() => {
    const unlock = () => {
      audio.unlock();
      audio.setVolumes(settings.music, settings.sfx, settings.muted);
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [settings.music, settings.sfx, settings.muted]);

  const updateCampaign = useCallback((c: Campaign) => {
    setCampaign(c);
    saveCampaign(c);
  }, []);

  const startQuest = (questId: string, resume: QuestSave | null = null) => {
    if (!resume) clearQuest();
    setScreen({ id: 'game', questId, resume, key: Date.now() });
  };

  const openHelp = () => setOverlay('help');
  const openSettings = () => setOverlay('settings');

  let body: React.ReactNode = null;
  switch (screen.id) {
    case 'title':
      body = (
        <Title
          campaign={campaign}
          onContinue={() => {
            const q = loadQuest();
            if (q) startQuest(q.state.questId, q);
            else setScreen({ id: 'camp' });
          }}
          onCampaign={() => setScreen({ id: 'camp' })}
          onNew={() => setScreen({ id: 'party' })}
          onHelp={openHelp}
          onSettings={openSettings}
        />
      );
      break;
    case 'party':
      body = (
        <PartySetup
          onBack={() => setScreen({ id: 'title' })}
          onBegin={(c) => {
            clearQuest();
            updateCampaign(c);
            setScreen({ id: 'camp' });
          }}
        />
      );
      break;
    case 'camp':
      body = campaign ? (
        <CampaignScreen
          campaign={campaign}
          onStart={(id) => startQuest(id)}
          onArmory={() => setScreen({ id: 'armory' })}
          onBack={() => setScreen({ id: 'title' })}
          onHelp={openHelp}
          onSettings={openSettings}
        />
      ) : null;
      if (!campaign) queueMicrotask(() => setScreen({ id: 'party' }));
      break;
    case 'armory':
      body = campaign ? <Armory campaign={campaign} onChange={updateCampaign} onDone={() => setScreen({ id: 'camp' })} /> : null;
      break;
    case 'game':
      body = campaign ? (
        <Game
          key={screen.key}
          questId={screen.questId}
          campaign={campaign}
          resume={screen.resume}
          onExit={() => setScreen({ id: 'title' })}
          onHelp={openHelp}
          onSettings={openSettings}
          onEnd={(end, next) => {
            const before = campaign;
            updateCampaign(next);
            setScreen({ id: 'results', end, before });
          }}
        />
      ) : null;
      break;
    case 'results':
      body = campaign ? (
        <Results
          end={screen.end}
          campaign={campaign}
          onCamp={() => setScreen({ id: 'camp' })}
          onRetry={() => startQuest(screen.end.state.questId)}
        />
      ) : null;
      break;
  }

  return (
    <div className="relative h-full w-full">
      {body}
      {overlay === 'help' && <Help onClose={() => setOverlay(null)} />}
      {overlay === 'settings' && <SettingsPanel onClose={() => setOverlay(null)} onReset={() => {
        setCampaign(null);
        setScreen({ id: 'title' });
      }} />}
      <div aria-live="polite" className="sr-only" id="live" />
    </div>
  );
}
