import { Crown, Flame, Shield, Sparkles, Footprints, Check } from 'lucide-react';
import type { GameState, HeroClass } from '../../engine/types';
import { t, useLang } from '../../i18n';
import { Pips } from '../components/art';
import { HeroPortrait } from '../components/HeroPortrait';

export function HeroCards({ state: s, busy, onSelect }: { state: GameState; busy: boolean; onSelect(id: HeroClass): void }) {
  useLang();
  return (
    <nav
      className="pointer-events-none absolute left-2 z-10 flex gap-1.5 sm:left-4 sm:flex-col sm:gap-2"
      style={{ top: 'calc(var(--safe-top) + 64px)' }}
      aria-label={t('campaign.party')}
    >
      {s.heroes.map((h, i) => {
        const active = s.phase === 'heroes' && s.active === h.id;
        const gone = !h.alive || h.escaped;
        const status = !h.alive
          ? t('hud.fallen')
          : h.escaped
            ? t('hud.escaped')
            : h.turn.done
              ? t('hud.done')
              : h.turn.rolled != null
                ? t('hud.steps', { n: h.turn.moveLeft })
                : '';
        return (
          <button
            key={h.id}
            className={`hero-card panel pointer-events-auto relative flex items-center gap-2 p-1.5 text-left transition sm:w-[212px] sm:p-2 ${active ? 'ring-2 ring-ember-hi' : ''} ${h.turn.done && !active ? 'opacity-70' : ''}`}
            onClick={() => onSelect(h.id)}
            disabled={busy || gone || s.phase !== 'heroes'}
            aria-label={`${t('hud.selectHero', { hero: t(`hero.${h.id}.name`) })} · ${t('stat.bodyShort', { n: h.body, max: h.maxBody })}${status ? ` · ${status}` : ''}`}
            aria-current={active}
          >
            <span className="relative">
              <HeroPortrait cls={h.id} size={44} dim={gone} ring={active} />
              <span className="hero-kbd kbd absolute -right-1 -bottom-1 hidden sm:inline-flex">{i + 1}</span>
            </span>
            <span className="hero-detail hidden min-w-0 flex-1 sm:block">
              <span className="flex items-center gap-1">
                <span className="font-display truncate text-sm" style={{ color: active ? '#ffe2b0' : undefined }}>
                  {t(`hero.${h.id}.name`)}
                </span>
                {h.turn.done && h.alive && !h.escaped && <Check size={13} className="text-moss" aria-hidden="true" />}
                <span className="ml-auto flex items-center gap-0.5 text-brass-hi">
                  {h.kindled && <Flame size={13} className="text-ember" aria-label={t('hud.kindled')} />}
                  {h.ward > 0 && <Shield size={13} className="text-frost" aria-label={t('hud.warded')} />}
                  {h.veil && <Sparkles size={13} className="text-moss" aria-label={t('hud.veiled')} />}
                  {h.relic && <Crown size={13} className="text-ember-hi" aria-label={t('hud.relic')} />}
                </span>
              </span>
              <Pips n={Math.max(0, h.body)} max={h.maxBody} size={8} />
              <span className="mt-0.5 flex items-center gap-1 text-[11px] text-ash">
                {h.turn.rolled != null && !h.turn.done && h.alive && <Footprints size={11} aria-hidden="true" />}
                <span className="truncate">{status}</span>
              </span>
            </span>
            {/* phones: a compact body bar under the portrait */}
            <span className="hero-bar absolute inset-x-1.5 bottom-0.5 h-1 overflow-hidden rounded bg-black/60 sm:hidden" aria-hidden="true">
              <span className="block h-full bg-blood" style={{ width: `${(Math.max(0, h.body) / h.maxBody) * 100}%` }} />
            </span>
          </button>
        );
      })}
    </nav>
  );
}
