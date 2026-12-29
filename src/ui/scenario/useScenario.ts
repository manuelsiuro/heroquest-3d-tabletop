// A scenario as it is played: where the player is in it, how far its run has come (saved as it goes),
// and every way from one of its parts to the next.
import { useRef, useState } from 'react';
import { questById } from '../../content/quests';
import { campStep, type CampDo } from '../../engine/camp/step';
import { veteranOf, newCampaign, type Campaign } from '../../engine/campaign';
import { huntOf } from '../../engine/orders';
import { createGame } from '../../engine/state';
import type { GameState } from '../../engine/types';
import { chapterStore, chapterUnderWay, forgetRun, loadChapter, loadRun, saveRun, type QuestSave } from '../../game/saves';
import { keepOurs } from '../../game/tabs';
import { activateCustomScenario, deactivateCustomScenario } from '../../scenario/customScenarios';
import type { ScenarioPack } from '../../scenario/pack';
import { chapterOf, chapterPrint, hasCamp, newRun, onPack, type ScenarioRun } from '../../scenario/run';
import { questSeed } from '../app/questSeed';
import { useOtherTab } from '../components/hooks';
import type { QuestEnd } from '../screens/game/useQuestPlay';
import { said } from './words';

type At =
  | { id: 'list' }
  | { id: 'prologue' | 'epilogue' | 'camp' }
  | { id: 'game'; chapter: number; start: GameState; resume: QuestSave | null; key: number; /** The company as it set out. */ before: ScenarioRun }
  | { id: 'results'; chapter: number; end: QuestEnd; before: ScenarioRun };

/** A scenario on the table, and how far its company has come. */
interface Play {
  pack: ScenarioPack;
  run: ScenarioRun;
}

/** `mine`: the player's campaign, whose company plays the single chapters. */
export function useScenario(mine: Campaign | null) {
  const [at, setAt] = useState<At>({ id: 'list' });
  const [play, showPlay] = useState<Play | null>(null);
  /** It as it is, before the screen is drawn again: several actions may come at once. */
  const live = useRef(play);
  const setPlay = (p: Play) => {
    live.current = p;
    showPlay(p);
  };
  /** The levels' choices were put off, where there is no camp to come back to them. */
  const [later, setLater] = useState(false);
  /** Another tab went on with the chapter on this one's table. */
  const [taken, setTaken] = useState(false);
  /** Counts what other tabs changed while the list is up: it is read again. */
  const [listAt, setListAt] = useState(0);

  const toList = () => {
    deactivateCustomScenario();
    setAt({ id: 'list' });
  };

  const table = (pack: ScenarioPack, run: ScenarioRun, chapter: number, resume: QuestSave | null) => {
    const start = resume?.state ?? newGame(pack, run, chapter);
    setLater(false);
    setPlay({ pack, run });
    setAt({ id: 'game', chapter, start, resume, key: Date.now(), before: run });
  };

  /** The next chapter, from its beginning. */
  const setOut = (pack: ScenarioPack, run: ScenarioRun) => {
    const chapter = chapterOf(pack, run);
    chapterStore(pack.id, '').clear();
    table(pack, run, chapter, null);
  };

  const begin = (pack: ScenarioPack, run: ScenarioRun) => {
    forgetRun(pack.id);
    loadRun(pack.id);
    saveRun(run);
    setPlay({ pack, run });
    if (run.over) setAt({ id: 'epilogue' });
    else if (said(pack.campaign?.prologue)) setAt({ id: 'prologue' });
    else setOut(pack, run);
  };
  /** A single chapter is played with a copy of the player's company. */
  const playOne = (pack: ScenarioPack) => {
    const c = mine ?? newCampaign();
    begin(pack, newRun(pack, { party: c.party, past: veteranOf(c) }, c.difficulty ?? 'standard', Date.now()));
  };

  /** Where the company goes between two chapters. */
  const goOn = (pack: ScenarioPack, run: ScenarioRun) => {
    if (run.over) setAt({ id: 'epilogue' });
    else if (hasCamp(pack) && run.done.length) setAt({ id: 'camp' });
    else setOut(pack, run);
  };

  /** Takes a scenario up where it was left. */
  const resume = (pack: ScenarioPack) => {
    const saved = loadRun(pack.id);
    if (!saved) return toList();
    const run = onPack(pack, saved);
    if (run !== saved) saveRun(run);
    setPlay({ pack, run });
    const chapter = chapterOf(pack, run);
    if (chapter >= 0) {
      activateCustomScenario(pack, chapter);
      const left = loadChapter(pack.id, chapterPrint(pack, chapter));
      if (left) return table(pack, run, chapter, left);
    }
    goOn(pack, run);
  };

  /** What the company does between two chapters. */
  const act: CampDo = (a) => {
    const { pack, run: was } = live.current!;
    const r = campStep(was.campaign, a);
    if (r.campaign !== was.campaign) {
      const run = { ...was, campaign: r.campaign };
      saveRun(run);
      setPlay({ pack, run });
    }
    return r;
  };

  useOtherTab((what) => {
    if (what !== 'scenario') return;
    if (at.id === 'list') return setListAt((n) => n + 1);
    if (at.id === 'game' || at.id === 'results') return setTaken(true);
    // between two chapters everything is stored as it happens: the other tab's progress is simply shown
    const theirs = play && loadRun(play.pack.id);
    if (!play || !theirs || theirs.done.length !== play.run.done.length || chapterUnderWay(play.pack.id)) toList();
    else setPlay({ ...play, run: theirs });
  });

  /** The two answers to `taken`. */
  const keepOurTable = () => {
    keepOurs('scenario');
    setTaken(false);
  };
  const takeTheirTable = () => {
    setTaken(false);
    if (play) resume(play.pack);
  };

  return { at, setAt, play, setPlay, later, setLater, taken, listAt, toList, setOut, begin, playOne, goOn, resume, act, keepOurTable, takeTheirTable };
}

/** A new game of a chapter, whose pack is active. */
function newGame(pack: ScenarioPack, run: ScenarioRun, chapter: number): GameState {
  const c = run.campaign;
  const quest = questById(activateCustomScenario(pack, chapter));
  return createGame(quest, c.party, questSeed(c, quest), { difficulty: c.difficulty, blessing: c.blessing, facts: run.facts, hunt: hasCamp(pack) ? huntOf(c, quest.id) : 0 });
}
