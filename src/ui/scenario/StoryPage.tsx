// The first and the last page of a scenario's campaign: its prologue; its epilogue, with what was won.
import type { ScenarioPack } from '../../scenario/pack';
import type { ScenarioRun } from '../../scenario/run';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { Icon } from '../forge/icons';
import { FramedPortrait } from '../forge/parts';
import { ScreenHeader } from '../forge/screen';
import { Purse } from '../market/HeroBar';
import { useMenuStage } from '../stage/menuStage';
import { said } from './words';

function Tales({ pack, run }: { pack: ScenarioPack; run: ScenarioRun }) {
  return (
    <>
      <ol className="flex flex-col gap-1.5" aria-label={t('scenario.summary')}>
        {run.tales.map((x) => {
          const chapter = pack.chapters.find((c) => c.quest.id === x.quest);
          return (
            <li key={x.quest} className="f-socket flex flex-wrap items-center gap-x-3 gap-y-0.5 px-3 py-2">
              <Icon name="check" size={15} className="shrink-0 text-[#d9a35a]" />
              <span className="min-w-0 flex-1 basis-40 font-display text-[0.9rem] font-bold text-[#f0dcb4]">{chapter ? said(chapter.i18n.title) : x.quest}</span>
              <span className="text-[0.82rem] text-[#cdbb98]">
                {t('scenario.tale', { rounds: x.rounds, slain: x.slain, fallen: x.fallen })}
              </span>
            </li>
          );
        })}
      </ol>
      <ul className="flex justify-center gap-3" aria-label={t('campaign.party')}>
        {run.campaign.party.map((h) => (
          <li key={h.cls} className="flex flex-col items-center gap-1">
            <FramedPortrait cls={h.cls} size={46} />
            <Purse gold={h.gold} />
          </li>
        ))}
      </ul>
    </>
  );
}

export function StoryPage({ pack, run, part, onOn, onBack }: { pack: ScenarioPack; run: ScenarioRun; part: 'prologue' | 'epilogue'; onOn(): void; onBack(): void }) {
  useLang();
  useMenuStage(part === 'prologue' ? 'gate' : 'company', { wide: [0, 0], tall: [0, 0] });
  const last = part === 'epilogue';
  const text = said(pack.campaign?.[part]) || (last ? t('scenario.over') : '');
  return (
    <div className="forge-ui pointer-events-none relative flex h-full w-full flex-col">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_40%,rgba(8,6,5,0.35)_20%,rgba(8,6,5,0.85)_80%)]" />
      <div className="relative px-4 sm:px-6">
        <ScreenHeader kicker={t(last ? 'scenario.epilogue' : 'scenario.prologue')} title={said(pack.title)} onBack={onBack} />
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-3 pt-2" style={{ paddingBottom: 'calc(var(--safe-bottom) + 14px)' }}>
        <article className="f-panel anim-rise pointer-events-auto flex max-h-full min-h-0 w-full max-w-2xl flex-col [--fw:20px]">
          <div className="scroll-y flex min-h-0 flex-1 flex-col gap-4 px-5 pt-7 pb-3 sm:px-7">
            <div className="f-sheet px-5 py-4">
              <p className="text-[1.05rem] leading-relaxed whitespace-pre-line first-letter:float-left first-letter:mr-1.5 first-letter:font-display first-letter:text-[2.6rem] first-letter:leading-[0.9] first-letter:text-[#7d2c0c]">{text}</p>
            </div>
            {last && <Tales pack={pack} run={run} />}
          </div>
          <div className="px-5 pt-1.5 pb-6 sm:px-7">
            <button className="f-btn f-btn-ember w-full !min-h-[3.25rem] text-[1.02rem]" onClick={onOn} data-autofocus>
              {t(last ? 'scenario.close' : 'scenario.begin')}
            </button>
          </div>
        </article>
      </div>
    </div>
  );
}
