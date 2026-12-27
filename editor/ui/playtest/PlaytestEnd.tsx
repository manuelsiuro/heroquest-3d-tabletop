import { t } from '../../../src/i18n';
import type { QuestEnd } from '../../../src/ui/screens/game/useQuestPlay';
import { aftermath } from '../../../src/ui/text';
import type { Playtest } from './usePlaytest';

/** How the game went, and what may follow. */
export function PlaytestEnd({ play, ended, onExit }: { play: Playtest; ended: QuestEnd; onExit(): void }) {
  const { seed, next, campaignSet } = play;
  const { won, stats } = ended;
  const spoken = won && aftermath(ended.state.questId);
  return (
    <div className="ed-viewport-overlay">
      <div style={{ fontFamily: 'var(--ed-display)', fontSize: '1.75rem', color: won ? 'var(--ed-ok)' : 'var(--ed-fail)' }}>{won ? 'Victory' : 'Defeat'}</div>
      {spoken && <p style={{ maxWidth: '30rem', textAlign: 'center', fontStyle: 'italic' }}>{t(spoken)}</p>}
      <div className="ed-mono" style={{ display: 'flex', gap: 16, fontSize: '0.8125rem' }}>
        <span>Seed: {seed}</span>
        <span>Rounds: {stats.rounds}</span>
        <span>Slain: {stats.slain}</span>
        <span>Fallen: {stats.fallen}</span>
        <span>Gold: {stats.gold}</span>
      </div>
      {play.chained && won && (
        <div className="ed-tale">
          {next ? (
            <>
              <p>Next: {next.chapter.i18n.title.en || next.chapter.quest.id}.{campaignSet?.camp !== false && ' At the camp, the bot sells, buys and learns for the company.'}</p>
              <button type="button" className="ed-btn ed-btn-primary" onClick={play.goOn}>Next chapter</button>
            </>
          ) : (
            <p>{campaignSet?.epilogue.en || 'The campaign is won to its end.'}</p>
          )}
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        <button type="button" className="ed-btn" onClick={onExit}>Return to Editor</button>
        <button type="button" className="ed-btn" onClick={play.restart}>Replay Seed {seed}</button>
        <button type="button" className="ed-btn ed-btn-primary" onClick={play.restartRandom}>New Random Seed</button>
      </div>
    </div>
  );
}
