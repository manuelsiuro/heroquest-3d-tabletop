import { memo, useRef, useState, type CSSProperties } from 'react';
import { HEROES } from '../../content/heroes';
import {
  activeHero,
  adjacentDoors,
  attackTargets,
  bashTargets,
  beltCount,
  canAct,
  canDrink,
  canSearchTraps,
  canSearchTreasure,
  canUse,
  disarmable,
  holyWaterTargets,
  interactTargets,
  type InteractKind,
  type InteractTarget,
  pieceTargets,
  boardOfState,
  questOf,
} from '../../engine/queries';
import { skillTargets } from '../../engine/skills';
import { canCast, heroSpells, spellTargets } from '../../engine/spells';
import { folkNear } from '../../engine/talk';
import { tradersNear } from '../../engine/trade';
import { BELT_ITEMS, type BeltItem, type GameState, type HeroSkillId, type SpellId } from '../../engine/types';
import { t, keyLabel, useLang } from '../../i18n';
import { useCssVarHeight } from '../components/hooks';
import { beltError, beltRule, interactTip, skillDesc, spellDesc } from '../contentText';
import { Icon, IconName } from '../forge/icons';
import { ItemArt } from '../forge/itemArt';
import { SpellArt } from '../forge/spellArt';
import { modePicksTile, type Mode } from '../screens/game/modes';
import { keyOf } from './keys';

/** The list open above the action row: the spellbook or the belt. */
export type Menu = null | 'spells' | 'belt';

/** The actions the bar asks the game to do (the spellbook and the belt open its own lists). */
export type ActId = 'roll' | 'attack' | 'skill' | 'undo' | 'door' | 'bash' | 'use' | 'trade' | 'talk' | 'depart' | 'treasure' | 'traps' | 'drink' | 'holy' | 'end';

interface Btn {
  id: ActId | NonNullable<Menu>;
  icon: IconName;
  label: string;
  /** Shorter label for phones. */
  short?: string;
  tip: string;
  /** Its key (none for holy water). */
  code?: string;
  enabled: boolean;
  reason?: string | null;
  show: boolean;
  primary?: boolean;
  /** A count in the corner (belt items carried). */
  badge?: number;
}

export type UseKind = 'helpUp' | 'kindle' | 'pray' | 'interact' | 'chandelier' | 'lever' | 'statue' | 'bridge' | 'runestone' | 'sconce' | 'picklock';

/** What the Use action is called for each kind of thing the engine lets a hero use (interactTargets). */
const USE_OF: Record<InteractKind, UseKind> = {
  fallen: 'helpUp',
  chest: 'interact',
  altar: 'interact',
  shrine: 'pray',
  brazier: 'kindle',
  companion: 'interact',
  chandelier: 'chandelier',
  lever: 'lever',
  statue: 'statue',
  bridge: 'bridge',
  runestone: 'runestone',
  sconce: 'sconce',
};

/**
 * What the Use action does with a thing the hero can use (the first of interactTargets): kindle a
 * brazier, pray at a shrine, pick a strongbox's lock, bring down a chandelier, pull a lever, shove a
 * statue, cut a bridge, work a rune stone or a sconce, or the rest (a chest, an altar, the prisoner).
 */
export function interactKind(s: GameState, target: Pick<InteractTarget, 'id' | 'kind'> | undefined): UseKind {
  if (!target) return 'interact';
  if (target.kind === 'chest' && s.chests.some((c) => c.id === target.id && c.locked)) return 'picklock';
  return USE_OF[target.kind];
}

const USE_ICON: Record<UseKind, IconName> = { helpUp: 'hand', kindle: 'flame', pray: 'candle', interact: 'hand', chandelier: 'candle', lever: 'lock', statue: 'hand', bridge: 'swords', runestone: 'rune', sconce: 'flame', picklock: 'lock' };

const SKILL_ICON: Record<HeroSkillId, IconName> = { battle_cry: 'flame', rune_aegis: 'shield', pinning_shot: 'bow', ash_step: 'boots' };

/** The actions shown in a peaceful place. */
const CALM: ReadonlySet<Btn['id']> = new Set(['talk', 'trade', 'use', 'depart']);

export const ActionBar = memo(function ActionBar(props: {
  state: GameState;
  busy: boolean;
  /** The foes' turn is playing. */
  foes: boolean;
  mode: Mode;
  canUndo?: boolean;
  onAct(id: ActId): void;
  onCast(spell: SpellId): void;
  onBelt(item: BeltItem): void;
  onCancel(): void;
  /** An action that cannot be done now was pressed: say why (a finger sees no tooltip). */
  onRefused(reason: string): void;
  /** The list open above the row, kept by the game (the keyboard opens and closes it too). */
  menu: Menu;
  setMenu(m: Menu | ((v: Menu) => Menu)): void;
}) {
  useLang();
  const { menu, setMenu } = props;
  const spellsOpen = menu === 'spells';
  const beltOpen = menu === 'belt';
  /** The button just pressed: its tooltip stays away until the mouse comes back to it (it would cover the tip or the question the press brings). */
  const [pressedId, setPressedId] = useState<Btn['id'] | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const tools = useRef<HTMLDivElement>(null);
  const s = props.state;
  const heroesTurn = s.phase === 'heroes';
  const h = heroesTurn ? activeHero(s) : null;
  const live = Boolean(h && h.alive && !h.escaped && !props.busy);

  // publish the bar height so the dice tray, toasts and chronicle sit above it.
  // --actionbar-h: the whole bar, spell list included; --toolbar-h: the row of actions alone,
  // which is what the spell list measures its own room against (no feedback loop)
  useCssVarHeight(bar, '--actionbar-h', 12);
  useCssVarHeight(tools, '--toolbar-h');

  const spells = h ? heroSpells(h) : [];
  const acting = h ? canAct(s, h) : false;
  // belt items carried, and whether the hero may still use one this turn (the rows say why not)
  const belt = h ? BELT_ITEMS.filter((it) => beltCount(h, it) > 0) : [];
  const beltTotal = h ? belt.reduce((a, it) => a + beltCount(h, it), 0) : 0;
  const beltErr = h && belt.length ? (belt.map((it) => canUse(s, h, it)).find((e) => e === 'err.acted') ?? null) : null;
  // the Use action names what it does to the first thing within reach
  const inter = h ? interactTargets(s, h) : [];
  const use = interactKind(s, inter[0]);
  // foes and the powder barrels the hero could strike or shoot
  const strikes = h ? attackTargets(s, h).length + pieceTargets(s, h).length : 0;
  // a door next to the hero: unlocked with a key carried, or one to break down
  const doorsNear = h ? adjacentDoors(s, h) : [];
  const unlock = doorsNear.length > 0 && s.doors.some((d) => d.id === doorsNear[0] && d.lock !== undefined);
  const bash = h ? bashTargets(s, h) : [];
  const skill = h ? HEROES[h.cls].skill : undefined;
  const skillReady = h ? skillTargets(s, h).length > 0 : false;
  const btns: Btn[] = h
    ? [
        {
          id: 'roll',
          icon: 'dice',
          label: t('act.roll'),
          tip: t('tip.roll'),
          code: keyOf('roll'),
          enabled: h.turn.rolled == null && !h.turn.done,
          reason: 'err.rolled',
          // a step that can be taken back takes this place: the other actions stay where they are
          show: !props.canUndo,
          primary: h.turn.rolled == null,
        },
        {
          id: 'undo',
          icon: 'back',
          label: t('act.undo'),
          short: t('act.undo'),
          tip: t('tip.undo'),
          code: 'KeyZ',
          enabled: Boolean(props.canUndo),
          show: Boolean(props.canUndo),
        },
        {
          id: 'attack',
          icon: 'swords',
          label: t('act.attack'),
          tip: t('tip.attack'),
          code: keyOf('attack'),
          enabled: acting && strikes > 0,
          reason: !acting ? 'err.acted' : 'err.noTarget',
          show: true,
          primary: acting && strikes > 0,
        },
        ...(skill
          ? [
              {
                id: 'skill' as const,
                icon: SKILL_ICON[skill],
                label: t(`skill.${skill}.name`),
                short: t(`skill.${skill}.name`),
                tip: skillDesc(skill),
                code: keyOf('skill'),
                enabled: skillReady,
                reason: h.usedSkill ? 'err.skillUsed' : 'err.noTarget',
                show: true,
              },
            ]
          : []),
        {
          id: 'spells',
          icon: 'rune',
          label: t('act.spells'),
          tip: t('tip.spells'),
          code: keyOf('spells'),
          enabled: acting && spells.length > 0,
          reason: 'err.acted',
          show: spells.length > 0,
        },
        {
          id: 'door',
          icon: 'door',
          label: unlock ? t('act.unlock') : t('act.door'),
          short: unlock ? t('act.short.unlock') : t('act.short.door'),
          tip: unlock ? t('tip.unlock') : t('tip.door'),
          code: keyOf('door'),
          enabled: doorsNear.length > 0,
          show: doorsNear.length > 0,
          primary: true,
        },
        {
          id: 'bash',
          icon: 'boots',
          label: t('act.bash'),
          tip: t('tip.bash'),
          code: keyOf('bash'),
          enabled: bash.length > 0,
          show: bash.length > 0,
        },
        {
          id: 'use',
          icon: !inter.length ? 'hand' : USE_ICON[use],
          label: !inter.length ? t('act.disarm') : t(`act.${use}`),
          short: !inter.length ? t('act.short.disarm') : use === 'lever' || use === 'bridge' ? t(`act.short.${use}`) : undefined,
          tip: !inter.length ? t('tip.disarm') : interactTip(use),
          code: keyOf('use'),
          enabled: acting && (inter.length > 0 || disarmable(s, h).length > 0),
          show: inter.length > 0 || disarmable(s, h).length > 0,
          primary: true,
        },
        {
          id: 'trade',
          icon: 'coin',
          label: t('act.trade'),
          short: t('act.short.trade'),
          tip: t('tip.trade'),
          code: keyOf('trade'),
          enabled: true,
          show: tradersNear(s, boardOfState(s), h).length > 0,
          primary: true,
        },
        {
          id: 'talk',
          icon: 'speech',
          label: t('act.talk'),
          tip: t('tip.talk'),
          code: keyOf('talk'),
          enabled: true,
          show: folkNear(s, boardOfState(s), h).length > 0,
          primary: true,
        },
        {
          id: 'treasure',
          icon: 'chest',
          label: t('act.treasure'),
          short: t('act.short.treasure'),
          tip: t('tip.treasure'),
          code: keyOf('treasure'),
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
          code: keyOf('traps'),
          enabled: canSearchTraps(s, h) == null,
          reason: canSearchTraps(s, h),
          show: true,
        },
        {
          id: 'drink',
          icon: 'flask',
          label: `${t('act.drink')} ×${h.draughts}`,
          tip: t('tip.drink'),
          code: keyOf('drink'),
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
          enabled: acting && holyWaterTargets(s, h).length > 0,
          show: h.holyWater > 0 && holyWaterTargets(s, h).length > 0,
        },
        {
          id: 'belt',
          icon: 'belt',
          label: t('act.belt'),
          tip: t('tip.belt'),
          code: keyOf('belt'),
          enabled: beltErr == null,
          reason: beltErr,
          show: beltTotal > 0,
          badge: beltTotal,
        },
        {
          id: 'end',
          icon: 'hourglass',
          label: t('act.end'),
          short: t('act.short.end'),
          tip: t('tip.end'),
          code: keyOf('end'),
          enabled: true,
          show: true,
          primary: !acting && (h.turn.rolled != null ? h.turn.moveLeft === 0 : false),
        },
      ]
    : [];
  // in a peaceful place there is nobody to fight and nothing to search: only what one does in a village
  const calm = questOf(s).peaceful;
  if (h && calm) btns.push({ id: 'depart', icon: 'boots', label: t('act.depart'), tip: t(questOf(s).world ? 'tip.depart' : 'tip.departOn'), enabled: true, show: true });
  const shown = btns.filter((b) => b.show && (!calm || CALM.has(b.id)));

  return (
    <div
      ref={bar}
      className="action-bar forge-ui pointer-events-none absolute inset-x-0 bottom-0 z-30 flex flex-col items-center gap-2 px-2"
      style={{ paddingBottom: 'calc(var(--safe-bottom) + 8px)' }}
    >
      {props.mode && (
        <div className="f-plate pointer-events-auto anim-rise flex items-center gap-3 py-1.5 pr-1.5 pl-4">
          <span className="text-[#e6d6b8] italic">
            {modePicksTile(props.mode) ? t('hud.pickTile') : t('hud.pick')}
          </span>
          <button className="f-btn !min-h-11 !px-3 !text-[0.8rem]" onClick={props.onCancel}>
            <Icon name="close" size={14} /> {t('hud.cancel')} <span className="f-key">Esc</span>
          </button>
        </div>
      )}

      {spellsOpen && h && (
        // the frame stays put and the list scrolls when it is taller than the room between the
        // top bar and the action bar (an Arcanist's six spells on a phone)
        <div
          className="f-panel pointer-events-auto anim-rise flex w-full max-w-2xl flex-col px-3 pt-3 pb-4"
          style={{ maxHeight: 'calc(100dvh - var(--topbar-h, 80px) - var(--toolbar-h, 80px) - var(--safe-bottom, 0px) - 24px)' }}
          role="menu"
          aria-label={t('act.spells')}
        >
          <div className="scroll-y grid min-h-0 gap-1.5 sm:grid-cols-2">
          {spells.map((sp) => {
            const err = canCast(s, h, sp.id);
            const tg = err ? [] : spellTargets(s, h, sp.id);
            const ok = !err && tg.length > 0;
            const used = h.usedSpells.includes(sp.id);
            const why = err ?? (ok ? null : 'err.noSpellTarget');
            return (
              <button
                key={sp.id}
                role="menuitem"
                className="f-socket f-slot !flex-row !items-center !justify-start !gap-2.5 px-2.5 py-2 text-left"
                disabled={!ok}
                onClick={() => {
                  setMenu(null);
                  props.onCast(sp.id);
                }}
                title={why ? t(why) : undefined}
              >
                <SpellArt id={sp.id} size={44} className={ok ? '' : '[&>img]:opacity-50 [&>img]:grayscale'} />
                <span className="min-w-0">
                  <span className={`block text-[0.85rem] ${used ? 'line-through opacity-60' : ''}`}>{t(`spell.${sp.id}.name`)}</span>
                  <span className="block font-[family-name:var(--font-book)] text-[0.8rem] leading-snug font-normal tracking-normal text-[#a9987a]">{spellDesc(sp.id)}</span>
                  {why && !used && <span className="block font-[family-name:var(--font-book)] text-[0.78rem] leading-snug font-normal tracking-normal text-[#ff9c86] italic">{t(why)}</span>}
                </span>
              </button>
            );
          })}
          </div>
          <p className="px-3 pt-1.5 text-[0.8rem] text-[#a9987a] italic">{t('spell.once')}</p>
        </div>
      )}

      {beltOpen && h && belt.length > 0 && (
        // the belt: what the hero carries, one row per item, a disabled row says why
        <div
          className="f-panel pointer-events-auto anim-rise flex w-full max-w-2xl flex-col px-3 pt-3 pb-4"
          style={{ maxHeight: 'calc(100dvh - var(--topbar-h, 80px) - var(--toolbar-h, 80px) - var(--safe-bottom, 0px) - 24px)' }}
          role="menu"
          aria-label={t('act.belt')}
        >
          <div className="scroll-y flex min-h-0 flex-col gap-1.5 sm:flex-row">
            {belt.map((it) => {
              const why = live ? canUse(s, h, it) : 'err.acted';
              const err = why && beltError(it, why);
              return (
                <button
                  key={it}
                  role="menuitem"
                  className="f-socket f-slot !flex-row !items-center !justify-start !gap-2.5 px-2.5 py-2 text-left sm:flex-1"
                  disabled={Boolean(err)}
                  onClick={() => {
                    setMenu(null);
                    props.onBelt(it);
                  }}
                  title={err ? t(err) : undefined}
                >
                  <ItemArt id={it} size={44} className={err ? '[&>img]:opacity-50 [&>img]:grayscale' : ''} />
                  <span className="min-w-0">
                    <span className="block text-[0.85rem]">
                      {t(`item.${it}.name`)} <span className="f-num text-[#e8c27a]">×{beltCount(h, it)}</span>
                    </span>
                    <span className="block font-[family-name:var(--font-book)] text-[0.8rem] leading-snug font-normal tracking-normal text-[#a9987a] normal-case">{beltRule(it)}</span>
                    {err && <span className="block font-[family-name:var(--font-book)] text-[0.78rem] leading-snug font-normal tracking-normal text-[#ff9c86] italic normal-case">{t(err)}</span>}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* phones: a balanced grid, one row up to six actions and two rows past that, so every
          label keeps room for its longest word (French "Attaquer", English "Treasure") */}
      <div
        ref={tools}
        className="action-tools f-panel pointer-events-auto grid w-full max-w-full grid-cols-[repeat(var(--cols),minmax(0,1fr))] items-stretch gap-0.5 px-1.5 py-2.5 min-[400px]:gap-1 [--fw:20px] min-[400px]:px-3 sm:flex sm:w-auto sm:flex-wrap sm:justify-center"
        style={{ '--cols': shown.length > 6 ? Math.ceil(shown.length / 2) : Math.max(1, shown.length) } as CSSProperties}
        role="toolbar"
        aria-label={t('hud.yourTurn')}
      >
        {!heroesTurn && <p className="f-title col-span-full px-6 py-3 text-center text-[#ffcf8a]">{s.phase === 'enemies' ? t('hud.enemyTurn') : ''}</p>}
        {/* over the greyed row rather than in its place: the bar keeps its size, and nothing jumps */}
        {props.foes && heroesTurn && (
          <p className="f-title anim-fade pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-[radial-gradient(ellipse_at_center,rgba(10,7,5,0.9),rgba(10,7,5,0.55))] px-4 text-center text-[1.05rem] text-[#ffb08a]">
            {t('hud.enemyTurn')}
          </p>
        )}
        {shown.map((b) => {
            const on = live && b.enabled;
            const reason = !on && b.reason ? t(b.reason) : '';
            const pressed =
              (b.id === 'attack' && props.mode?.kind === 'attack') || (b.id === 'skill' && props.mode?.kind === 'skill') || (b.id === 'spells' && spellsOpen) || (b.id === 'belt' && (beltOpen || props.mode?.kind === 'belt'));
            return (
              <button
                key={b.id}
                className={`f-socket f-slot group relative h-auto min-h-[3.75rem] last:col-end-[-1] min-w-0 px-0.5 py-2 text-[0.66rem] tracking-[0.01em] max-[400px]:tracking-[-0.02em] sm:min-w-[5.25rem] sm:px-2 sm:text-[0.72rem] sm:tracking-[0.03em] ${on && b.primary ? 'is-primary' : ''}`}
                disabled={!live}
                aria-disabled={!on || undefined}
                aria-pressed={b.id === 'attack' || b.id === 'spells' || b.id === 'belt' ? pressed : undefined}
                aria-label={`${b.label}${b.badge != null ? ` ×${b.badge}` : ''}${b.code ? ` (${keyLabel(b.code)})` : ''}`}
                onPointerEnter={() => setPressedId(null)}
                onClick={(e) => {
                  if (e.detail > 0) setPressedId(b.id);
                  if (!on) {
                    props.onRefused(reason);
                    // a click leaves the keys to the board (Space ends the turn)
                    if (e.detail > 0) e.currentTarget.blur();
                  } else if (b.id === 'spells' || b.id === 'belt') {
                    const id = b.id;
                    if (props.mode) props.onCancel();
                    setMenu((v) => (v === id ? null : id));
                  } else props.onAct(b.id);
                }}
              >
                {b.badge != null ? (
                  // the count sits on the icon's shoulder, clear of the key hint in the corner
                  <span className="relative">
                    <Icon name={b.icon} size={24} />
                    <span
                      className="f-num absolute -top-1.5 -right-2.5 min-w-[1.05rem] rounded-full bg-[#7a2e10] px-1 text-center text-[0.66rem] leading-[1.05rem] tracking-normal text-[#ffe2b0] shadow-[0_0_0_1px_#2a1208,0_0_6px_rgba(255,120,40,0.45)] group-aria-disabled:opacity-50"
                      aria-hidden="true"
                    >
                      {b.badge}
                    </span>
                  </span>
                ) : (
                  <Icon name={b.icon} size={24} />
                )}
                <span className="line-clamp-2 max-w-[5.375rem] text-center leading-[1.15] text-balance whitespace-normal">
                  <span className="sm:hidden [@media(max-height:520px)]:inline">{b.short ?? b.label}</span>
                  <span className="hidden sm:inline [@media(max-height:520px)]:hidden">{b.label}</span>
                </span>
                {b.code && <span className="f-key absolute top-1 right-1 hidden opacity-80 lg:inline-flex">{b.code === keyOf('end') ? '␣' : keyLabel(b.code)}</span>}
                <span
                  role="tooltip"
                  className={`f-plate pointer-events-none absolute bottom-full left-1/2 z-30 mb-3 hidden w-60 max-w-[calc(100vw-24px)] -translate-x-1/2 px-3.5 py-2.5 text-left font-[family-name:var(--font-book)] text-[0.85rem] leading-snug font-normal tracking-normal whitespace-normal text-[#e6d6b8] normal-case ${pressedId === b.id ? '' : '[@media(hover:hover)]:group-hover:block group-focus-visible:block'}`}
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
});
