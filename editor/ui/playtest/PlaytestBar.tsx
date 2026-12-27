import type { PartyPreset } from '../../../src/scenario/pack';
import { EdIcon } from '../icons';
import type { Playtest } from './usePlaytest';

/** Over the game: the way back, and how the next game starts. */
export function PlaytestBar({ play, onExit }: { play: Playtest; onExit(): void }) {
  const { chapter } = play;
  return (
    <header className="ed-playtest-bar">
      <button type="button" className="ed-btn ed-btn-sm" onClick={onExit}>
        <EdIcon name="close" size={13} /> Return to Editor
      </button>
      <div className="ed-divider" />
      <span className="ed-badge ed-badge-warn">SANDBOX · NOT SAVED</span>
      <span style={{ fontWeight: 600, fontSize: '0.75rem', color: 'var(--ed-text)' }}>{chapter.i18n.title.en || chapter.quest.id}</span>
      {import.meta.env.DEV && (
        <span className="ed-badge ed-badge-brass" title="Press backtick (`) to toggle the game DevTool drawer">
          ` Dev Drawer
        </span>
      )}
      <span style={{ flex: 1 }} />
      {!play.ownCompany && (
        <>
          <select
            className="ed-select"
            aria-label="Playtest party preset"
            style={{ width: '8.25rem', minHeight: '1.625rem', fontSize: '0.71875rem' }}
            value={play.preset}
            onChange={(e) => play.choosePreset(e.target.value as PartyPreset)}
          >
            <option value="fresh">Fresh Party</option>
            <option value="chapter">By Chapter ({chapter.quest.order})</option>
            <option value="mid">Mid-Campaign</option>
            <option value="veteran">Veteran</option>
          </select>
          <label className="ed-check" style={{ fontSize: '0.6875rem' }} title="The heroes keep the finds of their kit: another company's for each seed">
            Finds
            <input type="checkbox" checked={play.finds} onChange={(e) => play.setFinds(e.target.checked)} />
          </label>
        </>
      )}
      {play.pastMatters && (
        <label className="ed-check" style={{ fontSize: '0.6875rem' }} title="On: every chapter before this one is won, and all that can be said there was said. Off: nothing was.">
          Past known
          <input type="checkbox" checked={play.knows} onChange={(e) => play.setKnows(e.target.checked)} />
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
          value={play.seed}
          onChange={(e) => play.setSeed(Number(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') play.restart();
          }}
          title="The game's seed (restart to apply); the Cast tab shows what it draws"
        />
      </label>
      <button type="button" className="ed-btn ed-btn-sm ed-btn-primary" onClick={play.restart}>
        <EdIcon name="refresh" size={12} /> Restart
      </button>
    </header>
  );
}
