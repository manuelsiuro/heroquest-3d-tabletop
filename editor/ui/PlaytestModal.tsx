// Fullscreen live Playtest Modal wrapping the REAL <Game> component inside sandbox mode.

import { type ComponentType, useCallback, useEffect, useRef, useState } from 'react';
import { newCampaign, type Campaign } from '../../src/engine/campaign';
import { createGame } from '../../src/engine/state';
import type { GameState } from '../../src/engine/types';
import { audio } from '../../src/game/audio';
import { getSettings } from '../../src/game/settings';
import { setSandbox } from '../../src/game/storage';
import { loadFigures, gameFigures } from '../../src/render/models';
import { renderPortraits } from '../../src/render/portraits';
import { ErrorBoundary } from '../../src/ui/components/ErrorBoundary';
import { Game, type QuestEnd } from '../../src/ui/screens/Game';
import { Help } from '../../src/ui/screens/Help';
import { SettingsPanel } from '../../src/ui/screens/Settings';
import { t } from '../../src/i18n';
import { aftermath } from '../../src/ui/text';
import { questDepth } from '../../src/content/depth';
import { wonFact } from '../core/conditions';
import type { PartyPreset, ScenarioChapter } from '../core/types';
import { afterWin, comeTo } from '../runtime/campaignSimulator';
import { startingAt, type PlaytestRun } from '../runtime/playtestRun';
import { registerEditorQuest, type RegisteredQuest } from '../runtime/questRegistry';
import { partyForPreset } from '../runtime/simulator';
import { EdIcon } from './icons';

export function PlaytestModal({
  chapter: first,
  run,
  defaultPreset,
  initialSeed = 42,
  initialFinds = true,
  facts,
  onClose,
}: {
  chapter: ScenarioChapter;
  /** Its own company or start, and whether the next chapters follow. */
  run?: PlaytestRun;
  defaultPreset: PartyPreset;
  initialSeed?: number;
  /** The heroes keep the finds of their kit, as in the balance simulator. */
  initialFinds?: boolean;
  /** What the company may know from the chapters before this one. */
  facts: readonly string[];
  onClose(): void;
}) {
  /** The chapter being played, and what the company brings to it. */
  const [leg, setLeg] = useState({ chapter: first, company: run?.company, facts: run?.facts ?? [], done: run?.done ?? [], from: run?.from });
  const { chapter } = leg;
  const campaignSet = run?.chain?.campaign;
  const [tale, setTale] = useState(() => (run?.chain && !run.done.length && campaignSet?.prologue.en) || '');
  const [preset, setPreset] = useState<PartyPreset>(defaultPreset);
  const [seed, setSeed] = useState(initialSeed);
  const [finds, setFinds] = useState(initialFinds);
  const [knows, setKnows] = useState(true);
  const [runKey, setRunKey] = useState(0);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ended, setEnded] = useState<QuestEnd | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [DevDrawer, setDevDrawer] = useState<ComponentType | null>(null);
  const regRef = useRef<RegisteredQuest | null>(null);
  const seedRef = useRef(seed);
  seedRef.current = seed;
  const [start, setStart] = useState<GameState | null>(null);
  const [campaign, setCampaign] = useState<Campaign>(newCampaign);

  const exitToEditor = useCallback(() => {
    audio.stopMusic();
    onClose();
  }, [onClose]);

  // Pre-render hero portraits once & unlock audio on first gesture inside playtest
  useEffect(() => {
    renderPortraits();
    const events = ['pointerup', 'touchend', 'click', 'keydown'] as const;
    const unlock = () => {
      if (audio.running) return;
      audio.unlock();
      const s = getSettings();
      audio.setVolumes(s.music, s.sfx, s.muted);
    };
    for (const ev of events) window.addEventListener(ev, unlock);
    return () => {
      for (const ev of events) window.removeEventListener(ev, unlock);
      audio.stopMusic();
    };
  }, []);

  // Load real DevTool drawer when running on Vite dev server
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    let alive = true;
    void import('../../src/dev/DevTool')
      .then((mod) => {
        if (alive) setDevDrawer(() => mod.default);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // Allow Escape to exit from loading, error, or end screens
  useEffect(() => {
    if (!error && ready && !ended) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !showHelp && !showSettings) {
        e.preventDefault();
        exitToEditor();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [error, ready, ended, showHelp, showSettings, exitToEditor]);

  // Activate sandbox + register quest + preload figures
  useEffect(() => {
    setSandbox(true);
    let cancelled = false;
    setReady(false);
    setEnded(null);
    setError(null);

    const reg = registerEditorQuest(leg.from ? { ...chapter, quest: startingAt(chapter.quest, leg.from) } : chapter);
    regRef.current = reg;
    const begin = async () => {
      const company = leg.company ?? { ...newCampaign(), party: partyForPreset(preset, chapter.quest.order, seedRef.current, finds) };
      const game = createGame(reg.quest, company.party, seedRef.current, { blessing: company.blessing, facts: run ? leg.facts : knows ? [...facts] : [] });
      setStart(game);
      setCampaign(company);
      await loadFigures(gameFigures(game));
    };
    begin()
      .then(() => {
        if (!cancelled) setReady(true);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'The quest cannot start.');
      });

    return () => {
      cancelled = true;
      reg.dispose();
      regRef.current = null;
      setSandbox(false);
    };
  }, [leg, chapter, preset, finds, facts, knows, runKey]);

  /** The chapter after a victory, or null at the end; what the game's people said counts too. */
  const nextLeg = () => {
    if (!run?.chain || !ended?.won) return null;
    const facts = [...new Set([...leg.facts, ...(ended.state.facts ?? []), wonFact(chapter.quest.id)])];
    const done = [...leg.done, chapter.quest.id];
    const i = comeTo(run.chain, done, facts);
    return i < 0 ? null : { chapter: run.chain.chapters[i], facts, done };
  };
  const next = nextLeg();
  const goOn = () => {
    if (!next || !ended) return;
    const company = afterWin(campaign, ended.state, chapter.quest.reward, campaignSet?.camp !== false ? { depth: questDepth(next.chapter.quest) } : null);
    setLeg({ ...next, company, from: undefined });
  };

  const spoken = ended && aftermath(ended.state.questId);

  const restart = () => {
    setRunKey((k) => k + 1);
  };

  const restartRandom = () => {
    setSeed(Math.max(1, Math.floor(Math.random() * 99999)));
    setRunKey((k) => k + 1);
  };

  return (
    // IMPORTANT: Do NOT set role="dialog" here — src/ui/screens/game/useGameKeys.ts ignores all hotkeys when any [role="dialog"] exists.
    <div className="ed-playtest" role="region" aria-label="Playtest">
      <header className="ed-playtest-bar">
        <button type="button" className="ed-btn ed-btn-sm" onClick={exitToEditor}>
          <EdIcon name="close" size={13} /> Return to Editor
        </button>
        <div className="ed-divider" />
        <span className="ed-badge ed-badge-warn">SANDBOX · NOT SAVED</span>
        <span style={{ fontWeight: 600, fontSize: '0.75rem', color: 'var(--ed-text)' }}>
          {chapter.i18n.title.en || chapter.quest.id}
        </span>
        {import.meta.env.DEV && (
          <span className="ed-badge ed-badge-brass" title="Press backtick (`) to toggle the game DevTool drawer">
            ` Dev Drawer
          </span>
        )}
        <span style={{ flex: 1 }} />
        {!leg.company && <select
          className="ed-select"
          aria-label="Playtest party preset"
          style={{ width: '8.25rem', minHeight: '1.625rem', fontSize: '0.71875rem' }}
          value={preset}
          onChange={(e) => {
            setPreset(e.target.value as PartyPreset);
            setRunKey((k) => k + 1);
          }}
        >
          <option value="fresh">Fresh Party</option>
          <option value="chapter">By Chapter ({chapter.quest.order})</option>
          <option value="mid">Mid-Campaign</option>
          <option value="veteran">Veteran</option>
        </select>}
        {!leg.company && <label className="ed-check" style={{ fontSize: '0.6875rem' }} title="The heroes keep the finds of their kit: another company's for each seed">
          Finds
          <input type="checkbox" checked={finds} onChange={(e) => setFinds(e.target.checked)} />
        </label>}
        {!run && facts.length > 0 && (chapter.quest.folk || chapter.quest.talks) && (
          <label className="ed-check" style={{ fontSize: '0.6875rem' }} title="On: every chapter before this one is won, and all that can be said there was said. Off: nothing was.">
            Past known
            <input type="checkbox" checked={knows} onChange={(e) => setKnows(e.target.checked)} />
          </label>
        )}
        <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.6875rem', color: 'var(--ed-text-3)' }}>
          Seed
          <input
            className="ed-input ed-mono"
            type="number"
            min={1}
            aria-label="Playtest RNG seed"
            style={{ width: '4.25rem', minHeight: '1.625rem', fontSize: '0.71875rem' }}
            value={seed}
            onChange={(e) => setSeed(Math.max(1, Math.floor(Number(e.target.value)) || 1))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') restart();
            }}
            title="The game's seed (restart to apply); the Cast tab shows what it draws"
          />
        </label>
        <button type="button" className="ed-btn ed-btn-sm ed-btn-primary" onClick={restart}>
          <EdIcon name="refresh" size={12} /> Restart
        </button>
      </header>

      <div className="ed-playtest-stage">
        {error ? (
          <div className="ed-viewport-overlay">
            <div style={{ color: 'var(--ed-fail)', fontFamily: 'var(--ed-display)', fontSize: '1rem' }}>Playtest Error</div>
            <div>{error}</div>
            <button type="button" className="ed-btn" onClick={exitToEditor}>Back to Editor</button>
          </div>
        ) : tale ? (
          <div className="ed-viewport-overlay ed-tale">
            <p>{tale}</p>
            <button type="button" className="ed-btn ed-btn-primary" onClick={() => setTale('')}>Set out</button>
          </div>
        ) : !ready || !start ? (
          <div className="ed-viewport-overlay">
            <div style={{ color: 'var(--ed-brass)', fontFamily: 'var(--ed-display)', fontSize: '1rem' }}>Preparing Playtest…</div>
            <div style={{ fontSize: '0.75rem' }}>Loading 3D miniature rigs and registering scenario in sandbox.</div>
          </div>
        ) : ended ? (
          <div className="ed-viewport-overlay">
            <div style={{ fontFamily: 'var(--ed-display)', fontSize: '1.75rem', color: ended.won ? 'var(--ed-ok)' : 'var(--ed-fail)' }}>
              {ended.won ? 'Victory' : 'Defeat'}
            </div>
            {ended.won && spoken && <p style={{ maxWidth: '30rem', textAlign: 'center', fontStyle: 'italic' }}>{t(spoken)}</p>}
            <div className="ed-mono" style={{ display: 'flex', gap: 16, fontSize: '0.8125rem' }}>
              <span>Seed: {seed}</span>
              <span>Rounds: {ended.stats.rounds}</span>
              <span>Slain: {ended.stats.slain}</span>
              <span>Fallen: {ended.stats.fallen}</span>
              <span>Gold: {ended.stats.gold}</span>
            </div>
            {run?.chain && ended.won && (
              <div className="ed-tale">
                {next ? (
                  <>
                    <p>Next: {next.chapter.i18n.title.en || next.chapter.quest.id}.{campaignSet?.camp !== false && ' At the camp, the bot sells, buys and learns for the company.'}</p>
                    <button type="button" className="ed-btn ed-btn-primary" onClick={goOn}>Next chapter</button>
                  </>
                ) : (
                  <p>{campaignSet?.epilogue.en || 'The campaign is won to its end.'}</p>
                )}
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <button type="button" className="ed-btn" onClick={exitToEditor}>Return to Editor</button>
              <button type="button" className="ed-btn" onClick={restart}>Replay Seed {seed}</button>
              <button type="button" className="ed-btn ed-btn-primary" onClick={restartRandom}>New Random Seed</button>
            </div>
          </div>
        ) : (
          <ErrorBoundary onReset={exitToEditor}>
            <Game
              key={`${start.questId}-${runKey}`}
              start={start}
              campaign={campaign}
              resume={null}
            store={null}
              onExit={exitToEditor}
              onEnd={(end) => setEnded(end)}
              onHelp={() => setShowHelp(true)}
              onSettings={() => setShowSettings(true)}
            />
          </ErrorBoundary>
        )}
        {DevDrawer && ready && !ended && !error && <DevDrawer />}
        {showHelp && <Help onClose={() => setShowHelp(false)} />}
        {showSettings && <SettingsPanel onClose={() => setShowSettings(false)} onReset={() => {}} />}
      </div>
    </div>
  );
}
