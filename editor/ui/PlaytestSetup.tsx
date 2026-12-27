// Before an unusual playtest: from any tile, with the company the chapters before would leave, or on to the end.

import { useEffect, useRef, useState } from 'react';
import { startingCompany } from '../runtime/campaignSimulator';
import { companyAt } from '../runtime/campaignRunner';
import type { PlaytestRun } from '../runtime/playtestRun';
import { chapterTitle } from '../core/conditions';
import type { PartyPreset, ScenarioPack } from '../core/types';
import { PRESET_LABELS } from './campaign/presets';
import { EdIcon } from './icons';
import { Dialog } from './Modals';

/** Tries the bot has at each chapter on the way: it must come through. */
const TRIES = 12;

export function PlaytestSetup({ pack, chapter, tile, said, whole, onPickTile, onStart, onClose }: {
  pack: ScenarioPack;
  chapter: number;
  /** The tile chosen on the map. */
  tile: readonly [number, number] | null;
  said: string[];
  /** Opened to play on to the end. */
  whole: boolean;
  onPickTile(): void;
  onStart(seed: number, run: PlaytestRun): void;
  onClose(): void;
}) {
  const [company, setCompany] = useState<PartyPreset | 'before'>(chapter ? 'before' : 'fresh');
  const [here, setHere] = useState(tile !== null);
  const [chain, setChain] = useState(whole);
  const [seed, setSeed] = useState(42);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const start = async () => {
    setError(null);
    const done = pack.chapters.slice(0, chapter).map((c) => c.quest.id);
    const rest = { ...(here && tile && { from: tile }), ...(chain && { chain: pack }) };
    if (company !== 'before') return onStart(seed, { company: startingCompany(pack, company, seed), facts: [], done, ...rest });
    const ac = new AbortController();
    abort.current = ac;
    setBusy(true);
    try {
      const run = await companyAt(pack, chapter, { preset: 'fresh', said, tries: TRIES, maxRounds: 60 }, seed, ac.signal);
      if (ac.signal.aborted) return;
      if (run) onStart(seed, { company: run.company, facts: run.facts, done, ...rest });
      else setError('The bot was beaten before it came to this chapter. Try another seed, or another company.');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={`Play chapter ${chapter + 1}: ${chapterTitle(pack.chapters[chapter])}`}
      onClose={onClose}
      footer={
        <button type="button" className="ed-btn ed-btn-primary" disabled={busy} onClick={() => void start()}>
          <EdIcon name="play" size={12} /> {busy ? 'The bot plays the chapters before…' : 'Play'}
        </button>
      }
    >
      <fieldset className="ed-setup">
        <legend className="ed-label">The company</legend>
        {chapter > 0 && (
          <label className="ed-pick">
            <input type="radio" name="company" checked={company === 'before'} onChange={() => setCompany('before')} /> As the chapters before leave it (the bot plays them first)
          </label>
        )}
        {(Object.keys(PRESET_LABELS) as PartyPreset[]).map((p) => (
          <label key={p} className="ed-pick">
            <input type="radio" name="company" checked={company === p} onChange={() => setCompany(p)} /> {PRESET_LABELS[p]}
          </label>
        ))}
      </fieldset>
      <fieldset className="ed-setup">
        <legend className="ed-label">Where it starts</legend>
        <label className="ed-pick">
          <input type="radio" name="from" checked={!here} onChange={() => setHere(false)} /> On the map’s own start tiles
        </label>
        <label className="ed-pick">
          <input type="radio" name="from" checked={here} disabled={!tile} onChange={() => setHere(true)} /> {tile ? `On tile (${tile[0]}, ${tile[1]}), for this game only` : 'On a tile of your choice'}
        </label>
        <button type="button" className="ed-btn ed-btn-sm" onClick={onPickTile}>Choose a tile on the map</button>
      </fieldset>
      <fieldset className="ed-setup">
        <legend className="ed-label">Then</legend>
        <label className="ed-pick">
          <input type="checkbox" checked={chain} onChange={(e) => setChain(e.target.checked)} /> Go on with the next chapters, to the end of the campaign
        </label>
      </fieldset>
      <label className="ed-field ed-setup-seed">
        <span className="ed-label">Seed</span>
        <input className="ed-input ed-mono" type="number" min={1} value={seed} onChange={(e) => setSeed(Math.max(1, Math.floor(Number(e.target.value)) || 1))} />
      </label>
      {error && <p className="ed-note is-error" role="alert"><EdIcon name="error" size={12} /> {error}</p>}
    </Dialog>
  );
}
