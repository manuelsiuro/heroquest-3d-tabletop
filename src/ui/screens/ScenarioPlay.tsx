// The scenarios, from their list to the last page of one: its prologue, its chapters on the table,
// their results and the camp between them. All of it lies apart from the player's campaign.
import { useEffect, useRef, useState } from 'react';
import type { ScenarioPack } from '../../scenario/pack';
import { activateCustomScenario, deactivateCustomScenario } from '../../scenario/customScenarios';
import { questById } from '../../content/quests';
import { devBridge } from '../../dev/bridge';
import { newCampaign, resolvePendingTrinket, type Campaign } from '../../engine/campaign';
import { villageSeed } from '../../engine/journey';
import { afterScenarioChapter, chapterOf, chapterPrint, hasCamp, isCampaign, newRun, onPack, type ScenarioRun } from '../../scenario/run';
import { createGame } from '../../engine/state';
import type { GameState } from '../../engine/types';
import { chapterStore, chapterUnderWay, forgetRun, loadChapter, loadRun, saveRun, type QuestSave } from '../../game/saves';
import { keepOurs, onOtherTab } from '../../game/tabs';
import { voice } from '../../game/voice';
import { useLang } from '../../i18n';
import { gameFigures } from '../../render/models';
import { FigureGate } from '../components/FigureGate';
import { TabsModal } from '../components/TabsModal';
import { ScenarioCamp } from '../scenario/ScenarioCamp';
import { StoryPage } from '../scenario/StoryPage';
import { Waiting } from '../scenario/Waiting';
import { said } from '../scenario/words';
import { questT } from '../text';
import { CustomScenariosScreen } from './CustomScenarios';
import { Game, type QuestEnd } from './Game';
import { Results } from './Results';

type At =
  | { id: 'list' }
  | { id: 'prologue' | 'epilogue' | 'camp' }
  | { id: 'game'; chapter: number; start: GameState; resume: QuestSave | null; key: number; /** The company as it set out. */ before: ScenarioRun }
  | { id: 'results'; chapter: number; end: QuestEnd; before: ScenarioRun };

/** What the app shows around it: the 3D menu's backdrop and song, or a table's own. */
export type ScenarioView = 'menu' | 'game' | 'results';

export function ScenarioPlay({ mine, onView, onBack, onHelp, onSettings }: { /** The player's campaign: read, never changed. */ mine: Campaign | null; onView(v: ScenarioView): void; onBack(): void; onHelp(): void; onSettings(): void }) {
  useLang();
  const [at, setAt] = useState<At>({ id: 'list' });
  const [play, setPlay] = useState<{ pack: ScenarioPack; run: ScenarioRun } | null>(null);
  /** The talents were put off, where there is no camp to come back to them. */
  const [later, setLater] = useState(false);
  /** Another tab went on with the chapter on this one's table. */
  const [taken, setTaken] = useState(false);
  /** Counts what other tabs changed while the list is up: it is read again. */
  const [listAt, setListAt] = useState(0);

  const view: ScenarioView = at.id === 'game' || at.id === 'results' ? at.id : 'menu';
  const viewRef = useRef(onView);
  viewRef.current = onView;
  useEffect(() => viewRef.current(view), [view]);
  useEffect(() => voice.stop, [at.id]);
  useEffect(() => deactivateCustomScenario, []);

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
    begin(pack, newRun(pack, { party: c.party, past: c.completed.length }, c.difficulty ?? 'standard', Date.now()));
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

  const change = (campaign: Campaign) => {
    if (!play) return;
    const run = { ...play.run, campaign };
    saveRun(run);
    setPlay({ ...play, run });
  };

  const onTaken = useRef<() => void>(() => {});
  onTaken.current = () => {
    if (at.id === 'list') return setListAt((n) => n + 1);
    if (view !== 'menu') return setTaken(true);
    // between two chapters everything is stored as it happens: the other tab's progress is simply shown
    const theirs = play && loadRun(play.pack.id);
    if (!play || !theirs || theirs.done.length !== play.run.done.length || chapterUnderWay(play.pack.id)) toList();
    else setPlay({ ...play, run: theirs });
  };
  useEffect(() => onOtherTab((what) => what === 'scenario' && onTaken.current()), []);

  let body: React.ReactNode = null;
  if (at.id === 'list' || !play) body = <CustomScenariosScreen key={listAt} mine={mine} selected={play?.pack.id} onBegin={begin} onPlay={playOne} onContinue={resume} onBack={onBack} />;
  else {
    const { pack, run } = play;
    const several = isCampaign(pack);
    switch (at.id) {
      case 'prologue':
      case 'epilogue':
        body = <StoryPage pack={pack} run={run} part={at.id} onOn={() => (at.id === 'prologue' ? setOut(pack, run) : toList())} onBack={toList} />;
        break;
      case 'camp':
        body = <ScenarioCamp pack={pack} run={run} onChange={change} onStart={() => setOut(pack, run)} onBack={toList} />;
        break;
      case 'game': {
        const store = chapterStore(pack.id, chapterPrint(pack, at.chapter));
        body = (
          <FigureGate key={at.key} ids={gameFigures(at.start)} title={questT(at.start.questId, 'title')} onBack={toList}>
            <Game
              start={at.start}
              campaign={at.before.campaign}
              resume={at.resume}
              store={store}
              onExit={toList}
              onHelp={onHelp}
              onSettings={onSettings}
              onOver={(end) => {
                store.clear();
                const next = afterScenarioChapter(pack, at.before, at.chapter, end.state);
                // (a single chapter is over with its quest: nothing of it is kept)
                if (!several) forgetRun(pack.id);
                else if (end.won) saveRun(next);
                setPlay({ pack, run: next });
              }}
              onEnd={(end) => {
                // a walk among peaceful people has no results
                if (end.won && pack.chapters[at.chapter].quest.peaceful) return several ? goOn(pack, afterScenarioChapter(pack, at.before, at.chapter, end.state)) : toList();
                setAt({ id: 'results', chapter: at.chapter, end, before: at.before });
              }}
            />
          </FigureGate>
        );
        break;
      }
      case 'results': {
        const { end } = at;
        const toCamp = hasCamp(pack) && run.done.length > 0;
        body = (
          <>
            <Results
              end={end}
              campaign={several ? run.campaign : at.before.campaign}
              before={at.before.campaign}
              custom={!several}
              onCamp={() => (!several ? toList() : end.won || toCamp ? goOn(pack, run) : toList())}
              to={!several || (!end.won && !toCamp) ? 'menu.customScenarios' : run.over ? 'scenario.toEnd' : toCamp ? 'result.toCampaign' : 'scenario.nextChapter'}
              onLeave={several && (end.won || toCamp) ? toList : undefined}
              onRetry={() => (several ? setOut(pack, run) : playOne(pack))}
              onPick={(pick) => change(resolvePendingTrinket(run.campaign, pick))}
            />
            {several && !toCamp && !run.over && !run.campaign.pendingTrinket && <Waiting campaign={run.campaign} later={later} onLater={() => setLater(true)} onChange={change} />}
          </>
        );
        break;
      }
    }
  }

  return (
    <>
      <div key={at.id} className="anim-screen absolute inset-0">
        {body}
      </div>
      {taken && play && (
        <TabsModal
          onOurs={() => {
            keepOurs('scenario');
            setTaken(false);
          }}
          onTheirs={() => {
            setTaken(false);
            resume(play.pack);
          }}
        />
      )}
    </>
  );
}

/** A new game of a chapter, whose pack is active. */
function newGame(pack: ScenarioPack, run: ScenarioRun, chapter: number): GameState {
  const c = run.campaign;
  const quest = questById(activateCustomScenario(pack, chapter));
  const seed = (import.meta.env.DEV ? devBridge.takeSeed() : null) ?? (quest.peaceful ? villageSeed(c, quest.id) : (Date.now() & 0x7fffffff) ^ 0x5bd1e995);
  return createGame(quest, c.party, seed, { difficulty: c.difficulty, blessing: c.blessing, facts: run.facts });
}
