// Fullscreen live Playtest Modal wrapping the REAL <Game> component inside sandbox mode.

import { useEffect, useMemo, useRef, useState } from 'react';
import { devBridge } from '../../src/dev/bridge';
import { newCampaign, type Campaign } from '../../src/engine/campaign';
import { HERO_ORDER } from '../../src/engine/types';
import { setSandbox } from '../../src/game/storage';
import { loadFigures, questFigures } from '../../src/render/models';
import { Game, type QuestEnd } from '../../src/ui/screens/Game';
import type { PartyPreset, ScenarioChapter } from '../core/types';
import { registerEditorQuest, type RegisteredQuest } from '../runtime/questRegistry';
import { partyForPreset } from '../runtime/simulator';
import { EdIcon } from './icons';

export function PlaytestModal({
  chapter,
  defaultPreset,
  onClose,
}: {
  chapter: ScenarioChapter;
  defaultPreset: PartyPreset;
  onClose(): void;
}) {
  const [preset, setPreset] = useState<PartyPreset>(defaultPreset);
  const [seed, setSeed] = useState(42);
  const [runKey, setRunKey] = useState(0);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ended, setEnded] = useState<QuestEnd | null>(null);
  const regRef = useRef<RegisteredQuest | null>(null);
  const [runtimeQuestId, setRuntimeQuestId] = useState<string | null>(null);

  // Activate sandbox + register quest + preload figures
  useEffect(() => {
    setSandbox(true);
    let cancelled = false;
    setReady(false);
    setEnded(null);
    setError(null);

    const reg = registerEditorQuest(chapter, `__ed_play_${runKey}_${Date.now()}`);
    regRef.current = reg;
    setRuntimeQuestId(reg.questId);
    if (import.meta.env.DEV) devBridge.nextSeed = seed;

    loadFigures(questFigures(reg.quest, HERO_ORDER))
      .then(() => {
        if (!cancelled) setReady(true);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load quest figures.');
      });

    return () => {
      cancelled = true;
      reg.dispose();
      regRef.current = null;
      setSandbox(false);
    };
  }, [chapter, runKey]);

  const campaign = useMemo<Campaign>(() => {
    const base = newCampaign();
    return {
      ...base,
      party: partyForPreset(preset, chapter.quest.order),
    };
  }, [preset, chapter.quest.order]);

  const restart = () => {
    setRunKey((k) => k + 1);
  };

  return (
    <div className="ed-playtest" role="dialog" aria-modal="true" aria-label="Playtest">
      <header className="ed-playtest-bar">
        <button type="button" className="ed-btn ed-btn-sm" onClick={onClose}>
          <EdIcon name="close" size={13} /> Return to Editor
        </button>
        <div className="ed-divider" />
        <span className="ed-badge ed-badge-warn">SANDBOX · NOT SAVED</span>
        <span style={{ fontWeight: 600, fontSize: 12, color: 'var(--ed-text)' }}>
          {chapter.i18n.title.en || chapter.quest.id}
        </span>
        <span style={{ flex: 1 }} />
        <select
          className="ed-select"
          style={{ width: 130, minHeight: 26, fontSize: 11.5 }}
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
        </select>
        <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--ed-text-3)' }}>
          Seed
          <input
            className="ed-input ed-mono"
            type="number"
            style={{ width: 68, minHeight: 26, fontSize: 11.5 }}
            value={seed}
            onChange={(e) => setSeed(Math.max(1, Number(e.target.value) || 1))}
          />
        </label>
        <button type="button" className="ed-btn ed-btn-sm ed-btn-primary" onClick={restart}>
          <EdIcon name="refresh" size={12} /> Restart
        </button>
      </header>

      <div className="ed-playtest-stage">
        {error ? (
          <div className="ed-viewport-overlay">
            <div style={{ color: 'var(--ed-fail)', fontFamily: 'var(--ed-display)', fontSize: 16 }}>Playtest Error</div>
            <div>{error}</div>
            <button type="button" className="ed-btn" onClick={onClose}>Back to Editor</button>
          </div>
        ) : !ready || !runtimeQuestId ? (
          <div className="ed-viewport-overlay">
            <div style={{ color: 'var(--ed-brass)', fontFamily: 'var(--ed-display)', fontSize: 16 }}>Preparing Playtest…</div>
            <div style={{ fontSize: 12 }}>Loading 3D miniature rigs and registering scenario in sandbox.</div>
          </div>
        ) : ended ? (
          <div className="ed-viewport-overlay">
            <div style={{ fontFamily: 'var(--ed-display)', fontSize: 28, color: ended.won ? 'var(--ed-ok)' : 'var(--ed-fail)' }}>
              {ended.won ? 'Victory' : 'Defeat'}
            </div>
            <div className="ed-mono" style={{ display: 'flex', gap: 16, fontSize: 13 }}>
              <span>Rounds: {ended.stats.rounds}</span>
              <span>Slain: {ended.stats.slain}</span>
              <span>Fallen: {ended.stats.fallen}</span>
              <span>Gold: {ended.stats.gold}</span>
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <button type="button" className="ed-btn" onClick={onClose}>Return to Editor</button>
              <button type="button" className="ed-btn ed-btn-primary" onClick={restart}>Play Again</button>
            </div>
          </div>
        ) : (
          <Game
            key={`${runtimeQuestId}-${runKey}`}
            questId={runtimeQuestId}
            campaign={campaign}
            resume={null}
            onExit={onClose}
            onEnd={(end) => setEnded(end)}
            onHelp={() => {}}
            onSettings={() => {}}
          />
        )}
      </div>
    </div>
  );
}
