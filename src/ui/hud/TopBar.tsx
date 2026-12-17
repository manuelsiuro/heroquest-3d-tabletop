import { useLayoutEffect, useRef } from 'react';
import { questById } from '../../content/quests';
import { exitSteps } from '../../engine/collapse';
import { boardOfState, onBoard } from '../../engine/queries';
import type { GameState } from '../../engine/types';
import { updateSettings, useSettings } from '../../game/settings';
import { keyLabel, t, useLang } from '../../i18n';
import type { CameraView } from '../../render/scene/world';
import { cap, monsterName, tr } from '../text';
import { Icon } from '../forge/icons';
import { TideGauge } from './TideGauge';

export function objectiveProgress(s: GameState): string | null {
  const q = questById(s.questId);
  const o = q.objective;
  if (o.kind === 'seal') return t('objective.sealed', { n: s.props.filter((p) => p.sealed).length, total: s.props.length });
  if (o.kind === 'retrieve') {
    const h = s.heroes.find((hh) => hh.relic === o.relic);
    if (!h) return null;
    const hero = t(`hero.${h.id}.name`);
    return o.relic === 'ember_crown' ? t('objective.crownCarried', { hero }) : t('objective.relicCarried', { hero, relic: t(`relic.${o.relic}`) });
  }
  // a warden to slay, then a run for the exit as the place falls
  if (o.kind === 'slayEscape') {
    if (s.collapse) return t('objective.escapeNow', { n: s.heroes.filter(onBoard).length });
    const m = s.monsters.find((mm) => mm.id === o.target || mm.name === o.target);
    if (!m) return null;
    if (m.aware && m.alive) return `${cap(tr(monsterName(m)))} · ${t('stat.bodyShort', { n: Math.max(0, m.body), max: m.maxBody })}`;
    return t('objective.slay', { monster: tr(monsterName(m)) });
  }
  if (o.kind === 'rescue' && s.companion?.leader) return t('objective.ledBy', { hero: t(`hero.${s.companion.leader}.name`) });
  if (o.kind === 'slay') {
    const m = s.monsters.find((mm) => mm.id === o.target || mm.name === o.target);
    if (m && m.aware) return `${cap(tr(monsterName(m)))} · ${t('stat.bodyShort', { n: Math.max(0, m.body), max: m.maxBody })}`;
  }
  return null;
}

/** The objective line burns red: the place is falling and heroes are still inside. */
export const objectiveUrgent = (s: GameState) => questById(s.questId).objective.kind === 'slayEscape' && s.collapse !== null && s.phase !== 'won';

/** Squares from the active hero (else the one nearest the exit) to the exit, or null. */
export function exitDistance(s: GameState): number | null {
  const b = boardOfState(s);
  const dist = exitSteps(s, b);
  const at = (h: GameState['heroes'][number]) => dist[h.y * b.w + h.x];
  const active = s.heroes.find((h) => h.id === s.active && onBoard(h));
  if (active && at(active) >= 0) return at(active);
  const all = s.heroes.filter(onBoard).map(at).filter((d) => d >= 0);
  return all.length ? Math.min(...all) : null;
}

/** A thin strip under the bar while the place collapses: it is falling, and how far the exit is. */
function CollapseStrip({ state: s }: { state: GameState }) {
  const steps = exitDistance(s);
  return (
    <div className="flex justify-center" role="status">
      <p className="anim-fade flex max-w-full items-center gap-2 rounded-sm bg-[linear-gradient(90deg,rgba(70,10,4,0.92),rgba(110,18,6,0.92),rgba(70,10,4,0.92))] px-3 py-1 font-display text-[0.72rem] font-bold tracking-[0.06em] text-[#ffd8b8] uppercase shadow-[0_0_0_1px_#b8401c,0_0_16px_rgba(255,60,20,0.5)] sm:text-[0.8rem]">
        <span className="inline-block h-2 w-2 shrink-0 animate-pulse rotate-45 bg-[#ff5a2a] shadow-[0_0_8px_#ff3a10]" aria-hidden="true" />
        {/* the two parts wrap as wholes: on a 360 px phone in French the exit may take a second line */}
        <span className="flex min-w-0 flex-wrap items-baseline justify-center gap-x-2.5">
          <span className="whitespace-nowrap">{t('hud.collapse')}</span>
          {steps != null && (
            <span className="font-[family-name:var(--font-book)] text-[0.82rem] font-normal tracking-normal whitespace-nowrap text-[#ffb894] normal-case">{t('hud.collapse.exit', { n: steps })}</span>
          )}
        </span>
      </p>
    </div>
  );
}

export function TopBar(props: {
  state: GameState;
  /** The Ash Tide as the animation has it (it moves while a step plays). */
  dread: number;
  onTide?(): void;
  onMenu(): void;
  onInventory(): void;
  onChronicle(): void;
  chronicleOpen: boolean;
  onView(): void;
  view: CameraView;
}) {
  useLang();
  const settings = useSettings();
  const s = props.state;
  const progress = objectiveProgress(s);
  const urgent = objectiveUrgent(s);
  // publish where the bar ends, so the hero cards and the chronicle sit below it even when
  // a long quest title or objective takes two lines
  const bar = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty('--topbar-h', `${el.offsetHeight + 8}px`));
    ro.observe(el);
    return () => {
      ro.disconnect();
      document.documentElement.style.removeProperty('--topbar-h');
    };
  }, []);
  return (
    <header
      ref={bar}
      className="forge-ui pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col gap-1.5 px-2 sm:px-4"
      style={{ paddingTop: 'calc(var(--safe-top) + 8px)' }}
    >
      <div className="flex items-start gap-2">
        <div className="pointer-events-auto flex items-center gap-1">
          <button className="f-btn f-btn-icon" onClick={props.onMenu} aria-label={t('hud.menu')}>
            <Icon name="menu" size={20} />
          </button>
        </div>
        <div className="f-plate pointer-events-auto flex min-w-0 flex-1 items-center gap-2 py-1.5 pr-2 pl-4 sm:max-w-xl sm:flex-initial sm:gap-3 sm:pr-2.5">
          <div className="min-w-0 flex-1">
            <h1 className="f-title line-clamp-2 text-[0.9rem] leading-tight text-balance max-[400px]:text-[0.8rem] max-[400px]:tracking-[0.02em] sm:text-base">{t(`quest.${s.questId}.title`)}</h1>
            <p
              className={`flex items-start gap-1.5 text-[0.82rem] leading-tight max-[400px]:text-[0.76rem] ${urgent ? 'font-bold text-[#ff7a5a]' : 'text-[#d6c4a1]'}`}
              title={t(`quest.${s.questId}.goal`)}
            >
              <span
                className={`mt-[0.4em] inline-block h-1.5 w-1.5 shrink-0 rotate-45 ${urgent ? 'animate-pulse bg-[#ff4a1a] shadow-[0_0_8px_#ff2a0a]' : 'bg-[#ffb35c] shadow-[0_0_6px_#ff7a2a]'}`}
                aria-hidden="true"
              />
              <span className="line-clamp-2">{progress ?? t(`quest.${s.questId}.goal`)}</span>
            </p>
          </div>
          {/* phones keep the room for the title and the tide: the round shows in its banner and the chronicle */}
          <span className="f-medal hidden shrink-0 sm:inline-flex" title={t('hud.round', { n: s.round })}>
            <span className="f-num text-lg leading-none text-[#ffd9a0]">{s.round}</span>
            <span className="sr-only">{t('hud.round', { n: s.round })}</span>
          </span>
          <TideGauge value={props.dread} onOpen={props.onTide} />
        </div>
        <div className="pointer-events-auto ml-auto flex items-center gap-1">
          {/* phones open the inventory by tapping the selected hero again: the title keeps the room */}
          <button className="f-btn f-btn-icon hidden min-[420px]:inline-flex" onClick={props.onInventory} aria-label={t('hud.inventory')} title={`${t('hud.inventory')} (${keyLabel('KeyI')})`}>
            <Icon name="bag" size={20} />
          </button>
          <button className="f-btn f-btn-icon" onClick={props.onView} aria-label={`${t('hud.camera')}: ${t(`hud.cam.${props.view}`)}`} title={`${t('hud.camera')}: ${t(`hud.cam.${props.view}`)}`}>
            <Icon name="eye" size={21} />
          </button>
          {/* on narrow phones mute lives in Settings, so the quest title fits */}
          <button
            className="f-btn f-btn-icon hidden min-[420px]:inline-flex"
            onClick={() => updateSettings({ muted: !settings.muted })}
            aria-label={settings.muted ? t('hud.unmute') : t('hud.mute')}
            aria-pressed={settings.muted}
          >
            <Icon name={settings.muted ? 'soundOff' : 'soundOn'} size={20} />
          </button>
          <button className="f-btn f-btn-icon" onClick={props.onChronicle} aria-label={t('hud.chronicle')} aria-pressed={props.chronicleOpen}>
            <Icon name="scroll" size={20} />
          </button>
        </div>
      </div>
      {urgent && <CollapseStrip state={s} />}
    </header>
  );
}
