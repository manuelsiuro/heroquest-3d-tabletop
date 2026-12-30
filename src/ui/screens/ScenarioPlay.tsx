// The scenarios, from their list to the last page of one: its prologue, its chapters on the table,
// their results and the camp between them. All of it lies apart from the player's campaign.
import { useEffect, useRef } from 'react';
import { deactivateCustomScenario } from '../../scenario/customScenarios';
import type { Campaign } from '../../engine/campaign';
import { afterScenarioChapter, chapterPrint, hasCamp, isCampaign } from '../../scenario/run';
import { chapterStore, forgetRun, saveRun } from '../../game/saves';
import { voice } from '../../game/voice';
import { useLang } from '../useLang';
import { gameFigures } from '../../render/models';
import { FigureGate } from '../components/FigureGate';
import { TabsModal } from '../components/TabsModal';
import { ScenarioCamp } from '../scenario/ScenarioCamp';
import { StoryPage } from '../scenario/StoryPage';
import { useScenario } from '../scenario/useScenario';
import { Waiting } from '../camp/Waiting';
import { questT } from '../text';
import { CustomScenariosScreen } from './CustomScenarios';
import { Game3d as Game } from './Game3d';
import { Results } from './Results';

/** What the app shows around it: the 3D menu's backdrop and song, or a table's own. */
export type ScenarioView = 'menu' | 'game' | 'results';

export function ScenarioPlay({ mine, onView, onBack, onHelp, onSettings }: { /** The player's campaign: read, never changed. */ mine: Campaign | null; onView(v: ScenarioView): void; onBack(): void; onHelp(): void; onSettings(): void }) {
  useLang();
  const { at, setAt, play, setPlay, later, setLater, taken, listAt, toList, setOut, begin, playOne, goOn, resume, act, keepOurTable, takeTheirTable } = useScenario(mine);

  const view: ScenarioView = at.id === 'game' || at.id === 'results' ? at.id : 'menu';
  const viewRef = useRef(onView);
  viewRef.current = onView;
  useEffect(() => viewRef.current(view), [view]);
  useEffect(() => voice.stop, [at.id]);
  useEffect(() => deactivateCustomScenario, []);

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
        body = <ScenarioCamp pack={pack} run={run} act={act} onStart={() => setOut(pack, run)} onBack={toList} />;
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
              act={several ? act : undefined}
              onPick={(pick) => run.campaign.pendingTrinket && act({ t: 'trinket', hero: run.campaign.pendingTrinket.hero, pick })}
            />
            {several && !toCamp && !run.over && !run.campaign.pendingTrinket && <Waiting campaign={run.campaign} later={later} onLater={() => setLater(true)} act={act} />}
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
      {taken && play && <TabsModal onOurs={keepOurTable} onTheirs={takeTheirTable} />}
    </>
  );
}
