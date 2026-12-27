// The real game over the whole screen, in a sandbox: what is played here is not saved.

import { useCallback, useEffect, useState, type ComponentType } from 'react';
import { audio } from '../../src/game/audio';
import { getSettings } from '../../src/game/settings';
import { renderPortraits } from '../../src/render/portraits';
import { ErrorBoundary } from '../../src/ui/components/ErrorBoundary';
import { Game } from '../../src/ui/screens/Game';
import { Help } from '../../src/ui/screens/Help';
import { SettingsPanel } from '../../src/ui/screens/Settings';
import { PlaytestBar } from './playtest/PlaytestBar';
import { PlaytestEnd } from './playtest/PlaytestEnd';
import { usePlaytest, type PlaytestStart } from './playtest/usePlaytest';

/** The game's sound, which a browser lets start at the first gesture only. */
function useGameSound() {
  useEffect(() => {
    const events = ['pointerup', 'touchend', 'click', 'keydown'] as const;
    const unlock = () => {
      if (audio.running) return;
      audio.unlock();
      const s = getSettings();
      audio.setVolumes(s.music, s.sfx, s.muted);
    };
    for (const ev of events) addEventListener(ev, unlock);
    return () => {
      for (const ev of events) removeEventListener(ev, unlock);
      audio.stopMusic();
    };
  }, []);
}

/** The game's own developer drawer, on the dev server only. */
function useDevDrawer(): ComponentType | null {
  const [drawer, setDrawer] = useState<ComponentType | null>(null);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    let alive = true;
    void import('../../src/dev/DevTool')
      .then((mod) => alive && setDrawer(() => mod.default))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return drawer;
}

export function PlaytestModal({ onClose, ...start }: PlaytestStart & { onClose(): void }) {
  const play = usePlaytest(start);
  const { game, error, ended } = play;
  const [tale, setTale] = useState(() => (start.run?.chain && !start.run.done.length && play.campaignSet?.prologue.en) || '');
  const [panel, setPanel] = useState<'help' | 'settings' | null>(null);
  const DevDrawer = useDevDrawer();
  useGameSound();
  useEffect(() => renderPortraits(), []);

  const exit = useCallback(() => {
    audio.stopMusic();
    onClose();
  }, [onClose]);

  // Escape is the game's own while it is played
  const playing = !error && game !== null && !ended;
  useEffect(() => {
    if (playing || panel) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      exit();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [playing, panel, exit]);

  const stage = () => {
    if (error)
      return (
        <div className="ed-viewport-overlay">
          <div style={{ color: 'var(--ed-fail)', fontFamily: 'var(--ed-display)', fontSize: '1rem' }}>Playtest Error</div>
          <div>{error}</div>
          <button type="button" className="ed-btn" onClick={exit}>Back to Editor</button>
        </div>
      );
    if (tale)
      return (
        <div className="ed-viewport-overlay ed-tale">
          <p>{tale}</p>
          <button type="button" className="ed-btn ed-btn-primary" onClick={() => setTale('')}>Set out</button>
        </div>
      );
    if (!game)
      return (
        <div className="ed-viewport-overlay">
          <div style={{ color: 'var(--ed-brass)', fontFamily: 'var(--ed-display)', fontSize: '1rem' }}>Preparing Playtest…</div>
          <div style={{ fontSize: '0.75rem' }}>Loading 3D miniature rigs and registering scenario in sandbox.</div>
        </div>
      );
    if (ended) return <PlaytestEnd play={play} ended={ended} onExit={exit} />;
    return (
      <ErrorBoundary onReset={exit}>
        <Game
          key={`${game.start.questId}-${play.runKey}`}
          start={game.start}
          campaign={game.campaign}
          resume={null}
          store={null}
          onExit={exit}
          onEnd={play.setEnded}
          onHelp={() => setPanel('help')}
          onSettings={() => setPanel('settings')}
        />
      </ErrorBoundary>
    );
  };

  return (
    // not role="dialog": the game's keys (src/ui/screens/game/useGameKeys.ts) stop while one is open
    <div className="ed-playtest" role="region" aria-label="Playtest">
      <PlaytestBar play={play} onExit={exit} />
      <div className="ed-playtest-stage">
        {stage()}
        {DevDrawer && playing && <DevDrawer />}
        {panel === 'help' && <Help onClose={() => setPanel(null)} />}
        {panel === 'settings' && <SettingsPanel onClose={() => setPanel(null)} onReset={() => {}} />}
      </div>
    </div>
  );
}
