import { memo, useRef } from 'react';
import { pair, questT } from '../text';
import { newFinds } from '../../engine/finds/carry';
import { questOf } from '../../engine/queries';
import type { GameState } from '../../engine/types';
import { updateSettings, useSettings } from '../../game/settings';
import { keyLabel, messageKey, t } from '../../i18n';
import { useLang } from '../useLang';
import type { CameraView } from '../../render/scene/world';
import { useCssVarHeight } from '../components/hooks';
import { exitDistance, objectiveProgress, objectiveUrgent } from '../objective';
import { NewDot } from '../forge/grade';
import { Icon } from '../forge/icons';
import { LogButton, type LogOpener } from '../log/LogButton';
import { keyOf } from './keys';
import { SidequestChips } from './Sidequests';
import { TideGauge } from './TideGauge';

/** A thin strip under the bar while the place collapses: it is falling, and how far the exit is. */
function CollapseStrip({ state: s }: { state: GameState }) {
  const steps = exitDistance(s);
  return (
    <div className="flex justify-center" role="status">
      <p className="anim-fade flex max-w-full items-center gap-2 rounded-sm bg-[linear-gradient(90deg,rgba(70,10,4,0.92),rgba(110,18,6,0.92),rgba(70,10,4,0.92))] px-3 py-1 font-display text-[0.72rem] font-bold tracking-[0.06em] text-[#ffd8b8] uppercase shadow-[0_0_0_1px_#b8401c,0_0_16px_rgba(255,60,20,0.5)] sm:text-[0.8rem]">
        <span className="inline-block h-2 w-2 shrink-0 animate-pulse rotate-45 bg-[#ff5a2a] shadow-[0_0_8px_#ff3a10]" aria-hidden="true" />
        {/* the two parts wrap as wholes: on a 360 px phone in French the exit may take a second line */}
        <span className="flex min-w-0 flex-wrap items-baseline justify-center gap-x-2.5">
          <span className="whitespace-nowrap">{t(messageKey('hud.collapse', s.questId))}</span>
          {steps != null && (
            <span className="font-[family-name:var(--font-book)] text-[0.82rem] font-normal tracking-normal whitespace-nowrap text-[#ffb894] normal-case">{t('hud.collapse.exit', { n: steps })}</span>
          )}
        </span>
      </p>
    </div>
  );
}

export const TopBar = memo(function TopBar(props: {
  state: GameState;
  /** The Ash Tide as the animation has it (it moves while a step plays). */
  dread: number;
  onTide?(): void;
  onMenu(): void;
  onInventory(): void;
  onMap(): void;
  onChronicle(): void;
  chronicleOpen: boolean;
  onView(): void;
  view: CameraView;
  /** The company's logbook (none: this company keeps none). */
  log?: LogOpener;
}) {
  useLang();
  const settings = useSettings();
  const s = props.state;
  const fresh = s.heroes.reduce((n, h) => n + newFinds(h).length, 0);
  const calm = questOf(s).peaceful;
  const progress = objectiveProgress(s);
  const urgent = objectiveUrgent(s);
  // publish where the bar ends, so the hero cards and the chronicle sit below it even when
  // a long quest title or objective takes two lines
  const bar = useRef<HTMLElement>(null);
  useCssVarHeight(bar, '--topbar-h', 8);
  return (
    <header
      ref={bar}
      className="forge-ui pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col gap-1.5 px-2 sm:px-4"
      style={{ paddingTop: 'calc(var(--safe-top) + 8px)' }}
    >
      <div className="flex items-start gap-2 max-[420px]:flex-wrap">
        <div className="pointer-events-auto flex items-center gap-1">
          <button className="f-btn f-btn-icon" onClick={props.onMenu} aria-label={t('hud.menu')}>
            <Icon name="menu" size={20} />
          </button>
        </div>
        <div className="f-plate pointer-events-auto flex min-w-0 flex-1 items-center gap-2 py-1.5 pr-2 pl-4 sm:max-w-xl sm:flex-initial sm:gap-3 sm:pr-2.5">
          <div className="min-w-0 flex-1">
            <h1 className="f-title line-clamp-2 text-[0.9rem] leading-tight text-balance max-[400px]:text-[0.8rem] max-[400px]:tracking-[0.02em] sm:text-base">{questT(s.questId, 'title')}</h1>
            <div
              className={`flex items-start gap-1.5 text-[0.82rem] leading-tight max-[400px]:text-[0.76rem] ${urgent ? 'font-bold text-[#ff7a5a]' : 'text-[#d6c4a1]'}`}
              title={questT(s.questId, 'goal')}
            >
              <span
                className={`mt-[0.4em] inline-block h-1.5 w-1.5 shrink-0 rotate-45 ${urgent ? 'animate-pulse bg-[#ff4a1a] shadow-[0_0_8px_#ff2a0a]' : 'bg-[#ffb35c] shadow-[0_0_6px_#ff7a2a]'}`}
                aria-hidden="true"
              />
              <span className="line-clamp-2 min-w-0 flex-1">{progress ?? questT(s.questId, 'goal')}</span>
              {/* short landscape screens: the side quests as icons at the end of this line (no line of their own) */}
              <SidequestChips state={s} compact className="mt-[0.15em] hidden [@media(max-height:520px)]:flex" />
            </div>
            <SidequestChips state={s} className="[@media(max-height:520px)]:hidden" />
          </div>
          {/* a village counts no rounds and has no tide; phones keep the room for the title and the tide: the round shows in its banner and the chronicle */}
          {!calm && (
            <>
              <span className="f-medal hidden shrink-0 sm:inline-flex" title={t('hud.round', { n: s.round })}>
                <span className="f-num text-lg leading-none text-[#ffd9a0]">{s.round}</span>
                <span className="sr-only">{t('hud.round', { n: s.round })}</span>
              </span>
              <TideGauge value={props.dread} onOpen={props.onTide} />
            </>
          )}
        </div>
        <div className="pointer-events-auto ml-auto flex items-center gap-1 max-[420px]:w-full max-[420px]:justify-end">
          <button className="f-btn f-btn-icon max-[420px]:!h-9 max-[420px]:!w-9" onClick={props.onInventory} aria-label={[t('hud.inventory'), fresh && t('find.newCount', { n: fresh })].filter(Boolean).join(', ')} title={`${t('hud.inventory')} (${keyLabel(keyOf('inventory'))})`}>
            <Icon name="bag" size={19} />
            {fresh > 0 && <NewDot />}
          </button>
          <button className="f-btn f-btn-icon max-[420px]:!h-9 max-[420px]:!w-9" onClick={props.onMap} aria-label={t('map.title')} title={`${t('map.title')} (${keyLabel(keyOf('map'))})`}>
            <Icon name="map" size={19} />
          </button>
          <button className="f-btn f-btn-icon max-[420px]:!h-9 max-[420px]:!w-9" onClick={props.onView} aria-label={pair(t('hud.camera'), t(`hud.cam.${props.view}`))} title={pair(t('hud.camera'), t(`hud.cam.${props.view}`))}>
            <Icon name="eye" size={20} />
          </button>
          <button
            className="f-btn f-btn-icon max-[420px]:!h-9 max-[420px]:!w-9"
            onClick={() => updateSettings({ muted: !settings.muted })}
            aria-label={settings.muted ? t('hud.unmute') : t('hud.mute')}
            aria-pressed={settings.muted}
          >
            <Icon name={settings.muted ? 'soundOff' : 'soundOn'} size={19} />
          </button>
          <button className="f-btn f-btn-icon max-[420px]:!h-9 max-[420px]:!w-9" onClick={props.onChronicle} aria-label={t('hud.chronicle')} aria-pressed={props.chronicleOpen}>
            <Icon name="scroll" size={19} />
          </button>
          {props.log && <LogButton {...props.log} className="max-[420px]:!h-9 max-[420px]:!w-9" />}
        </div>
      </div>
      {urgent && <CollapseStrip state={s} />}
    </header>
  );
});
