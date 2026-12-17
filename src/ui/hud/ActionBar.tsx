import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { SPELLS } from '../../content/spells';
import {
  activeHero,
  adjacentDoors,
  attackTargets,
  canAct,
  canCast,
  canDrink,
  canSearchTraps,
  canSearchTreasure,
  disarmable,
  heroSpells,
  holyWaterTargets,
  interactables,
  spellTargets,
} from '../../engine/queries';
import type { GameState, SpellId } from '../../engine/types';
import { t, keyLabel, useLang } from '../../i18n';
import { SchoolIcon, schoolColor } from '../components/art';
import { spellDesc } from '../contentText';
import { Icon, IconName } from '../forge/icons';

export type Mode = null | { kind: 'attack' } | { kind: 'spell'; spell: SpellId } | { kind: 'holy' };

interface Btn {
  id: string;
  icon: IconName;
  label: string;
  /** Shorter label for phones. */
  short?: string;
  tip: string;
  code: string;
  enabled: boolean;
  reason?: string | null;
  show: boolean;
  primary?: boolean;
}

export function ActionBar(props: {
  state: GameState;
  busy: boolean;
  mode: Mode;
  onAct(name: string): void;
  onCast(spell: SpellId): void;
  onCancel(): void;
  bindSpells(f: (fn: (v: boolean) => boolean) => void): void;
}) {
  useLang();
  const [spellsOpen, setSpellsOpen] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  const s = props.state;
  const heroesTurn = s.phase === 'heroes';
  const h = heroesTurn ? activeHero(s) : null;
  const live = Boolean(h && h.alive && !h.escaped && !props.busy);

  const { bindSpells } = props;
  useEffect(() => {
    bindSpells((fn) => setSpellsOpen(fn));
  }, [bindSpells]);
  useEffect(() => {
    if (props.busy) setSpellsOpen(false);
  }, [props.busy]);

  // publish the bar height so the dice tray, toasts and chronicle sit above it
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty('--actionbar-h', `${el.offsetHeight + 12}px`));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const spells = h ? heroSpells(h) : [];
  const acting = h ? canAct(s, h) : false;
  const btns: Btn[] = h
    ? [
        {
          id: 'roll',
          icon: 'dice',
          label: t('act.roll'),
          tip: t('tip.roll'),
          code: 'KeyR',
          enabled: h.turn.rolled == null && !h.turn.done,
          show: true,
          primary: h.turn.rolled == null,
        },
        {
          id: 'attack',
          icon: 'swords',
          label: t('act.attack'),
          tip: t('tip.attack'),
          code: 'KeyF',
          enabled: acting && attackTargets(s, h).length > 0,
          reason: !acting ? 'err.acted' : 'err.noTarget',
          show: true,
          primary: acting && attackTargets(s, h).length > 0,
        },
        {
          id: 'spells',
          icon: 'rune',
          label: t('act.spells'),
          tip: t('tip.spells'),
          code: 'KeyC',
          enabled: acting && spells.length > 0,
          reason: 'err.acted',
          show: spells.length > 0,
        },
        {
          id: 'door',
          icon: 'door',
          label: t('act.door'),
          short: t('act.short.door'),
          tip: t('tip.door'),
          code: 'KeyO',
          enabled: adjacentDoors(s, h).length > 0,
          show: adjacentDoors(s, h).length > 0,
          primary: true,
        },
        {
          id: 'use',
          icon: 'hand',
          label: interactables(s, h).length ? t('act.interact') : t('act.disarm'),
          tip: interactables(s, h).length ? t('tip.interact') : t('tip.disarm'),
          code: 'KeyE',
          enabled: acting && (interactables(s, h).length > 0 || disarmable(s, h).length > 0),
          show: interactables(s, h).length > 0 || disarmable(s, h).length > 0,
          primary: true,
        },
        {
          id: 'treasure',
          icon: 'chest',
          label: t('act.treasure'),
          short: t('act.short.treasure'),
          tip: t('tip.treasure'),
          code: 'KeyT',
          enabled: canSearchTreasure(s, h) == null,
          reason: canSearchTreasure(s, h),
          show: true,
        },
        {
          id: 'traps',
          icon: 'search',
          label: t('act.traps'),
          short: t('act.short.traps'),
          tip: t('tip.traps'),
          code: 'KeyP',
          enabled: canSearchTraps(s, h) == null,
          reason: canSearchTraps(s, h),
          show: true,
        },
        {
          id: 'drink',
          icon: 'flask',
          label: `${t('act.drink')} ×${h.draughts}`,
          tip: t('tip.drink'),
          code: 'KeyD',
          enabled: canDrink(s, h),
          reason: h.draughts <= 0 ? 'err.noDraught' : 'err.fullBody',
          show: h.draughts > 0,
        },
        {
          id: 'holy',
          icon: 'droplet',
          label: `${t('act.holyWater')} ×${h.holyWater}`,
          short: `${t('act.short.holy')} ×${h.holyWater}`,
          tip: t('tip.holyWater'),
          code: '',
          enabled: acting && holyWaterTargets(s, h).length > 0,
          show: h.holyWater > 0 && holyWaterTargets(s, h).length > 0,
        },
        {
          id: 'end',
          icon: 'hourglass',
          label: t('act.end'),
          short: t('act.short.end'),
          tip: t('tip.end'),
          code: 'Space',
          enabled: true,
          show: true,
          primary: !acting && (h.turn.rolled != null ? h.turn.moveLeft === 0 : false),
        },
      ]
    : [];

  return (
    <div
      ref={bar}
      className="forge-ui pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 px-2"
      style={{ paddingBottom: 'calc(var(--safe-bottom) + 8px)' }}
    >
      {props.mode && (
        <div className="f-plate pointer-events-auto anim-rise flex items-center gap-3 py-1.5 pr-1.5 pl-4">
          <span className="text-[#e6d6b8] italic">{props.mode.kind === 'spell' && SPELLS[props.mode.spell].target === 'tile' ? t('hud.pickTile') : t('hud.pick')}</span>
          <button className="f-btn !min-h-10 !px-3 !text-[0.8rem]" onClick={props.onCancel}>
            <Icon name="close" size={14} /> {t('hud.cancel')} <span className="f-key">Esc</span>
          </button>
        </div>
      )}

      {spellsOpen && h && (
        <div className="f-panel pointer-events-auto anim-rise grid w-full max-w-2xl gap-1.5 p-3 sm:grid-cols-2" role="menu" aria-label={t('act.spells')}>
          {spells.map((sp) => {
            const err = canCast(s, h, sp.id);
            const tg = err ? [] : spellTargets(s, h, sp.id);
            const ok = !err && tg.length > 0;
            const used = h.usedSpells.includes(sp.id);
            return (
              <button
                key={sp.id}
                role="menuitem"
                className="f-socket f-slot !flex-row !items-start !justify-start !gap-2.5 px-3 py-2.5 text-left"
                disabled={!ok}
                onClick={() => {
                  setSpellsOpen(false);
                  props.onCast(sp.id);
                }}
                title={err ? t(err) : !ok ? t('err.noSpellTarget') : undefined}
              >
                <span style={{ filter: ok ? `drop-shadow(0 0 6px ${schoolColor(sp.school)})` : 'grayscale(1)' }}>
                  <SchoolIcon school={sp.school} size={20} />
                </span>
                <span className="min-w-0">
                  <span className={`block text-[0.85rem] ${used ? 'line-through opacity-60' : ''}`}>{t(`spell.${sp.id}.name`)}</span>
                  <span className="block font-[family-name:var(--font-book)] text-[0.8rem] leading-snug font-normal tracking-normal text-[#a9987a]">{spellDesc(sp.id)}</span>
                </span>
              </button>
            );
          })}
          <p className="text-[0.8rem] text-[#a9987a] italic sm:col-span-2">{t('spell.once')}</p>
        </div>
      )}

      <div className="f-panel pointer-events-auto flex w-full max-w-full flex-nowrap items-stretch justify-center gap-1 px-3 py-2.5 [--fw:20px] sm:w-auto sm:flex-wrap" role="toolbar" aria-label={t('hud.yourTurn')}>
        {!heroesTurn && <p className="f-title px-6 py-3 text-[#ffcf8a]">{s.phase === 'enemies' ? t('hud.enemyTurn') : ''}</p>}
        {btns
          .filter((b) => b.show)
          .map((b) => {
            const on = live && b.enabled;
            const reason = !on && b.reason ? t(b.reason) : '';
            const pressed = (b.id === 'attack' && props.mode?.kind === 'attack') || (b.id === 'spells' && spellsOpen);
            return (
              <button
                key={b.id}
                className={`f-socket f-slot group relative h-auto min-h-[60px] min-w-0 flex-1 basis-0 px-1 py-2 text-[0.64rem] sm:min-w-[84px] sm:flex-none sm:basis-auto sm:px-2 sm:text-[0.72rem] ${on && b.primary ? 'is-primary' : ''}`}
                disabled={!on}
                aria-pressed={b.id === 'attack' || b.id === 'spells' ? pressed : undefined}
                aria-label={`${b.label}${b.code ? ` (${keyLabel(b.code)})` : ''}`}
                onClick={() => {
                  if (b.id === 'spells') setSpellsOpen((v) => !v);
                  else props.onAct(b.id);
                }}
              >
                <Icon name={b.icon} size={24} />
                <span className="line-clamp-2 max-w-[86px] text-center leading-[1.15] whitespace-normal">
                  <span className="sm:hidden">{b.short ?? b.label}</span>
                  <span className="hidden sm:inline">{b.label}</span>
                </span>
                {b.code && <span className="f-key absolute top-1 right-1 hidden opacity-80 lg:inline-flex">{b.code === 'Space' ? '␣' : keyLabel(b.code)}</span>}
                <span
                  role="tooltip"
                  className="f-plate pointer-events-none absolute bottom-full left-1/2 z-30 mb-3 hidden w-60 -translate-x-1/2 px-3.5 py-2.5 text-left font-[family-name:var(--font-book)] text-[0.85rem] leading-snug font-normal tracking-normal whitespace-normal text-[#e6d6b8] normal-case group-hover:block group-focus-visible:block"
                >
                  <span className="f-title mb-0.5 block text-[0.8rem]">{b.label}</span>
                  {b.tip}
                  {reason && <span className="mt-1 block text-[#ff9c86] italic">{reason}</span>}
                </span>
              </button>
            );
          })}
      </div>
    </div>
  );
}
