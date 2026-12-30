import { memo } from 'react';
import { maxMana } from '../../engine/mana';
import { roundsLeft } from '../../engine/downed';
import type { FoePlan } from '../../engine/ai';
import { questOf } from '../../engine/queries';
import { omenHeroes, omens } from '../../engine/traits/omens';
import type { GameState, HeroClass } from '../../engine/types';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { Icon } from '../forge/icons';
import { FramedPortrait, Gems } from '../forge/parts';
import { manaLine } from './Mana';
import { heroEffects } from './effects';
import { growthLabel, LevelBadge, XpBar } from './Growth';
import { pendingPicks } from '../../engine/growth';

/** Another player's hero: their first letter in their colour. */
const OwnerMark = ({ name, colour }: { name: string; colour: string }) => (
  <span className="absolute -bottom-1 -left-1.5 z-[2] flex size-[1.15rem] items-center justify-center rounded-full text-[0.7rem] font-bold text-[#140d08] shadow-[0_0_0_2px_#140d08]" style={{ background: colour }} title={name}>
    <span aria-hidden="true">{[...name][0]?.toUpperCase()}</span>
    <span className="sr-only">{name}</span>
  </span>
);

export const HeroCards = memo(function HeroCards({ state: s, busy, foes, plans, onSelect, owner, onAhead }: { /** Sends the companions ahead of the players' heroes. */ onAhead?(): void; /** Whose a hero is, at a table of several. */ owner?(id: HeroClass): { name: string; colour: string } | null;  state: GameState; busy: boolean; /** The foes' turn is playing: no hero is up. */ foes: boolean; plans: readonly FoePlan[]; onSelect(id: HeroClass): void }) {
  useLang();
  const { peaceful } = questOf(s);
  // whom a boss's announced move would catch at the end of this round
  const marked = new Set(omens(s).filter((m) => m.omen!.due <= s.round).flatMap((m) => omenHeroes(s, m).map((h) => h.id)));
  return (
    <nav
      className="hero-cards forge-ui pointer-events-none absolute left-2 z-10 flex gap-1.5 sm:left-4 sm:flex-col sm:gap-2"
      style={{ top: 'var(--topbar-h, calc(var(--safe-top) + 70px))' }}
      aria-label={t('campaign.party')}
    >
      {s.heroes.map((h, i) => {
        const active = !foes && s.phase === 'heroes' && s.active === h.id && !h.turn.done;
        const gone = !h.alive || h.escaped;
        const effects = heroEffects(h);
        const pool = maxMana(h);
        const threats = plans.filter((p) => p.hero === h.id).length;
        const left = roundsLeft(s, h);
        // a village has no turns, so no steps to count
        const steps = h.turn.rolled != null && !peaceful;
        const stepsLeft = steps && !h.turn.done && h.alive && !h.escaped;
        const status = left
          ? t('hud.down', { n: left })
          : !h.alive
          ? t('hud.fallen')
          : h.escaped
            ? t('hud.escaped')
            : h.guard
            ? t('hud.onGuard')
            : h.turn.done
              ? t('hud.done')
              : steps
                ? t('hud.steps', { n: h.turn.moveLeft })
                : '';
        return (
          <button
            key={h.id}
            className={`hero-card f-plate pointer-events-auto relative flex items-center gap-2.5 p-1.5 text-left transition sm:w-[14rem] sm:py-2 sm:pr-3 sm:pl-2 ${h.growth ? 'has-xp' : ''} ${pool ? 'has-mana' : ''} ${active ? 'is-active' : ''} ${(h.turn.done || foes) && !active ? 'opacity-65 saturate-50' : ''}`}
            onClick={() => onSelect(h.id)}
            disabled={busy || gone || s.phase !== 'heroes'}
            aria-label={`${t('hud.selectHero', { hero: t(`hero.${h.id}.name`) })} · ${t('stat.bodyShort', { n: h.body, max: h.maxBody })}${pool ? ` · ${t('stat.manaShort', { n: h.mana, max: pool })}` : ''}${status ? ` · ${status}` : ''}${threats ? ` · ${t('hud.threats', { n: threats })}` : ''}${marked.has(h.id) ? ` · ${t('hud.marked')}` : ''}${growthLabel(h)}${active ? ` · ${t('hud.inventoryHint')}` : ''}`}
            aria-current={active}
          >
            <span className="relative">
              <FramedPortrait cls={h.id} size={54} hot={active} dim={gone} />
              <span className="hero-kbd f-key absolute -right-1 -bottom-0.5 hidden sm:inline-flex">{i + 1}</span>
              {/* down: the rounds left to reach them */}
              {left > 0 && (
                <span className="f-num absolute inset-0 z-[2] flex animate-pulse items-center justify-center gap-0.5 text-[1.25rem] text-[#ff8a6a] [text-shadow:0_0_6px_#000,0_0_12px_#a01208]" aria-hidden="true">
                  <Icon name="hand" size={17} />
                  {left}
                </span>
              )}
              {/* how many foes mean to strike them */}
              {threats > 0 && (
                <span className="f-num absolute top-[38%] -right-1.5 z-[2] flex items-center gap-px rounded-sm bg-[#6e1509]/95 px-1 text-[0.7rem] leading-[1.15rem] text-[#ffd9c4] shadow-[0_0_0_1px_#2a0804,0_0_7px_rgba(255,70,30,0.5)]" title={t('hud.threats', { n: threats })} aria-hidden="true">
                  <Icon name="swords" size={9} />
                  {threats}
                </span>
              )}
              {/* where a boss's move is about to fall */}
              {marked.has(h.id) && (
                <span className="f-num absolute bottom-[38%] -left-1.5 z-[2] flex h-[1.15rem] min-w-[1.15rem] items-center justify-center rounded-sm bg-[#c4122e] text-[0.85rem] font-bold text-white shadow-[0_0_0_1px_#2a0804,0_0_7px_rgba(255,40,60,0.7)]" title={t('hud.marked')} aria-hidden="true">
                  !
                </span>
              )}
              {/* the level: a delve hero's there (a + while its choice waits), else the campaign's (on a phone the steps left take its place) */}
              {(h.growth ?? h.level) && <LevelBadge level={h.growth?.level ?? h.level!} waiting={pendingPicks(h) > 0} className={`absolute -top-2 -left-2 z-[2] ${stepsLeft ? 'max-sm:hidden' : ''}`} />}
              {/* the selected hero: a second tap opens the inventory */}
              {owner?.(h.id) && <OwnerMark {...owner(h.id)!} />}
              {active && (
                <span className="f-plate is-small absolute -top-1.5 -right-1.5 inline-flex h-[1.375rem] w-[1.375rem] items-center justify-center text-[#ffd28a]" aria-hidden="true">
                  <Icon name="bag" size={13} />
                </span>
              )}
            </span>
            <span className="hero-detail hidden min-w-0 flex-1 sm:block">
              <span className="flex items-center gap-1">
                <span className="f-title truncate text-[0.88rem]" style={{ color: active ? '#ffe2b0' : undefined }}>
                  {t(`hero.${h.id}.name`)}
                </span>
                {h.turn.done && h.alive && !h.escaped && <Icon name="check" size={13} className="text-moss" />}
                <span className="ml-auto flex items-center gap-0.5 text-[#e8c27a]">
                  {effects.map((e) => (
                    <Icon key={e.id} name={e.icon} size={13} className={e.cls} label={e.label} />
                  ))}
                </span>
              </span>
              <span className="mt-1 block">
                <Gems n={Math.max(0, h.body)} max={h.maxBody} size={9} />
              </span>
              {pool > 0 && (
                <span className="mt-0.5 block" title={manaLine(h)}>
                  <Gems n={h.mana} max={pool} size={9} mana />
                </span>
              )}
              {h.growth && <XpBar g={h.growth} className="mt-1 h-1 w-full" />}
              <span className="mt-0.5 flex items-center gap-1 text-[0.78rem] leading-tight text-[#bfae8e] italic">
                {steps && !h.turn.done && h.alive && <Icon name="boots" size={11} />}
                <span className="truncate">{status}</span>
              </span>
            </span>
            {/* portrait phones & short landscape: remaining move steps + active effects over the portrait */}
            {stepsLeft && (
              <span className="f-num pointer-events-none absolute top-0.5 left-0.5 z-[2] inline-flex items-center gap-0.5 rounded-sm bg-black/80 px-1 text-[0.6875rem] leading-tight text-[#ffe2a0] sm:hidden" aria-hidden="true">
                <Icon name="boots" size={10} />
                {h.turn.moveLeft}
              </span>
            )}
            {effects.length > 0 && (
              <span className="hero-fx pointer-events-none absolute right-1 bottom-[11px] left-1 z-[1] flex items-center justify-center gap-0.5 rounded-sm bg-black/75 px-0.5 text-[#e8c27a] sm:hidden" aria-hidden="true">
                {effects.map((e) => (
                  <Icon key={e.id} name={e.icon} size={10} className={e.cls} />
                ))}
              </span>
            )}
            {pool > 0 && (
              <span className="hero-bar absolute inset-x-2 bottom-[11px] h-1 overflow-hidden bg-black/70 shadow-[inset_0_1px_2px_#000] sm:hidden" aria-hidden="true">
                <span className="block h-full bg-[linear-gradient(180deg,#63b1ff,#1b56c9)]" style={{ width: `${(h.mana / pool) * 100}%` }} />
              </span>
            )}
            {/* phones: a compact body bar under the portrait (and a delve hero's experience above it) */}
            {h.growth && <XpBar g={h.growth} className="hero-bar hero-xp absolute inset-x-2 bottom-[9px] h-1 sm:hidden" />}
            <span className="hero-bar absolute inset-x-2 bottom-1 h-1.5 overflow-hidden bg-black/70 shadow-[inset_0_1px_2px_#000] sm:hidden" aria-hidden="true">
              <span className="block h-full bg-[linear-gradient(180deg,#ff6a50,#a3150d)]" style={{ width: `${(Math.max(0, h.body) / h.maxBody) * 100}%` }} />
            </span>
          </button>
        );
      })}
      {onAhead && (
        <button className="f-btn anim-rise pointer-events-auto !min-h-11 self-start !px-2.5 !text-[0.8rem] whitespace-nowrap" onClick={onAhead} title={t('hud.ahead.title')} aria-label={t('hud.ahead')}>
          <Icon name="swords" size={16} />
          <span className="hidden sm:inline">{t('hud.ahead')}</span>
        </button>
      )}
    </nav>
  );
});
