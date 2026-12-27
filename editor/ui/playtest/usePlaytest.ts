// The game being played from the editor: a sandbox that saves nothing, one chapter or the campaign to its end.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { newCampaign, type Campaign } from '../../../src/engine/campaign';
import { huntOf } from '../../../src/engine/orders';
import { createGame } from '../../../src/engine/state';
import type { GameState } from '../../../src/engine/types';
import { hasCamp } from '../../../src/scenario/run';
import { setSandbox } from '../../../src/game/storage';
import { gameFigures, loadFigures } from '../../../src/render/models';
import { nextChapter } from '../../../src/scenario/nextChapter';
import type { PartyPreset, ScenarioChapter } from '../../../src/scenario/pack';
import type { QuestEnd } from '../../../src/ui/screens/game/useQuestPlay';
import { afterWin } from '../../runtime/campaignSimulator';
import { startingAt, type PlaytestRun } from '../../runtime/playtestRun';
import { registerEditorQuest } from '../../runtime/questRegistry';
import { partyForPreset } from '../../runtime/simulator';

export interface PlaytestStart {
  chapter: ScenarioChapter;
  /** Its own company or start, and whether the next chapters follow. */
  run?: PlaytestRun;
  defaultPreset: PartyPreset;
  initialSeed?: number;
  /** The heroes keep the finds of their kit, as in the balance simulator. */
  initialFinds?: boolean;
  /** What the company may know from the chapters before this one. */
  facts: readonly string[];
}

export function usePlaytest({ chapter: first, run, defaultPreset, initialSeed = 42, initialFinds = true, facts }: PlaytestStart) {
  /** The chapter being played, and what the company brings to it. */
  const [leg, setLeg] = useState({ chapter: first, company: run?.company, facts: run?.facts ?? [], done: run?.done ?? [], from: run?.from });
  const { chapter } = leg;
  const [preset, setPreset] = useState(defaultPreset);
  const [seed, setSeed] = useState(initialSeed);
  const [finds, setFinds] = useState(initialFinds);
  const [knows, setKnows] = useState(true);
  /** Counts the starts: another one is another game. */
  const [runKey, setRunKey] = useState(0);
  const [game, setGame] = useState<{ start: GameState; campaign: Campaign } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ended, setEnded] = useState<QuestEnd | null>(null);
  // a seed being typed waits for the next start
  const seedNow = useRef(seed);
  seedNow.current = seed;
  const restart = useCallback(() => setRunKey((k) => k + 1), []);

  useEffect(() => {
    setSandbox(true);
    let cancelled = false;
    setGame(null);
    setEnded(null);
    setError(null);
    const registered = registerEditorQuest(leg.from ? { ...chapter, quest: startingAt(chapter.quest, leg.from) } : chapter);
    const begin = async () => {
      const campaign = leg.company ?? { ...newCampaign(), party: partyForPreset(preset, chapter.quest.order, seedNow.current, finds) };
      const start = createGame(registered.quest, campaign.party, seedNow.current, { blessing: campaign.blessing, hunt: run?.chain && hasCamp(run.chain) ? huntOf(campaign, registered.questId) : 0, facts: run ? leg.facts : knows ? [...facts] : [] });
      await loadFigures(gameFigures(start));
      if (!cancelled) setGame({ start, campaign });
    };
    begin().catch((err: unknown) => {
      if (!cancelled) setError(err instanceof Error ? err.message : 'The quest cannot start.');
    });
    return () => {
      cancelled = true;
      registered.dispose();
      setSandbox(false);
    };
  }, [leg, chapter, run, preset, finds, facts, knows, runKey]);

  /** The chapter after a victory (what the game's people said counts too), and what the company brings to it; null at the end. */
  const next = useMemo(() => {
    const pack = run?.chain;
    if (!pack || !ended?.won || !game) return null;
    const at = afterWin(pack, { company: game.campaign, facts: leg.facts, done: leg.done }, pack.chapters.findIndex((c) => c.quest.id === chapter.quest.id), ended.state);
    const i = nextChapter(pack, at.done, at.facts);
    return i < 0 ? null : { ...at, chapter: pack.chapters[i] };
  }, [run, ended, game, leg, chapter]);

  return {
    chapter,
    /** The company comes from the chapters before: it is not chosen here. */
    ownCompany: Boolean(leg.company),
    /** Whether what was learnt before can be left out. */
    pastMatters: !run && facts.length > 0 && Boolean(chapter.quest.folk || chapter.quest.talks),
    preset,
    choosePreset: (p: PartyPreset) => {
      setPreset(p);
      restart();
    },
    seed,
    setSeed: (n: number) => setSeed(Math.max(1, Math.floor(n) || 1)),
    finds,
    setFinds,
    knows,
    setKnows,
    runKey,
    game,
    error,
    ended,
    setEnded,
    restart,
    restartRandom: () => {
      setSeed(Math.max(1, Math.floor(Math.random() * 99999)));
      restart();
    },
    campaignSet: run?.chain?.campaign,
    chained: Boolean(run?.chain),
    next,
    goOn: () => next && setLeg({ ...next, from: undefined }),
  };
}
export type Playtest = ReturnType<typeof usePlaytest>;
