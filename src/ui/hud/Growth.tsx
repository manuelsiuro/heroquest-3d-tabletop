// A hero's level badge; and a delve hero's experience on screen: the XP bar of the hero cards, the inventory's
// level block, and the level-up choice (shown in a quest at a calm moment, like a trinket offer).
// Only a delve hero has growth: the campaign's levels are chosen at the camp (camp/LevelUp.tsx).
import { LEVEL_BODY } from '../../content/growth';
import { gainOptions, pendingPicks, xpProgress } from '../../engine/growth';
import type { Gain, GrowthStat, HeroGrowth, HeroState } from '../../engine/types';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { Modal } from '../components/Modal';
import { gainName, gainRule, isTalent } from '../contentText';
import { Icon } from '../forge/icons';
import { FramedPortrait } from '../forge/parts';
import { StatIcon, type Stat } from '../forge/stats';
import { pair } from '../text';

const STAT_OF: Record<GrowthStat, Stat> = { atk: 'attack', def: 'defence', mind: 'mind', move: 'speed' };

/** The part of the way to the next level, 0 to 1 (full at the top level). */
const fill = (g: HeroGrowth) => {
  const p = xpProgress(g);
  return Math.min(1, p.into / p.span);
};

/** The level on a small plate; it glows, with a +, while a level's choice waits. */
export function LevelBadge({ level, waiting, className = '' }: { level: number; waiting: boolean; className?: string }) {
  return (
    <span
      className={`f-num pointer-events-none inline-flex h-[1.125rem] min-w-[1.25rem] items-center justify-center rounded-[4px] bg-[linear-gradient(#3a2a1c,#0f0b08)] px-1 text-[0.72rem] leading-none ${waiting ? 'text-[#fff1c4] shadow-[0_0_0_1px_#ffb54a,0_0_8px_#ffb54a]' : 'text-[#e8c27a] shadow-[0_0_0_1px_#8a6a3e,0_0_0_2px_#1a120c]'} ${className}`}
      aria-hidden="true"
    >
      {level}
      {waiting && '+'}
    </span>
  );
}

/** A thin gold bar: the way to the next level. */
export function XpBar({ g, className = '' }: { g: HeroGrowth; className?: string }) {
  return (
    <span className={`block overflow-hidden bg-black/70 shadow-[inset_0_1px_2px_#000] ${className}`} aria-hidden="true">
      <span className="block h-full bg-[linear-gradient(180deg,#ffe9a0,#b8862a)]" style={{ width: `${fill(g) * 100}%` }} />
    </span>
  );
}

/** What the hero card says of a level aloud. */
export const growthLabel = (h: HeroState) => (!h.growth ? (h.level ? ` · ${t('xp.level', { n: h.level })}` : '') : ` · ${t('xp.card', { n: h.growth.level, xp: h.growth.xp })}${pendingPicks(h) ? ` · ${t('xp.choose')}` : ''}`);

/** The inventory's block: level, experience, the talents learnt, and the choice when one waits. */
export function GrowthSocket({ h, onChoose }: { h: HeroState; onChoose?: () => void }) {
  const g = h.growth!;
  const p = xpProgress(g);
  const talents = g.picks.filter(isTalent);
  return (
    <div className="f-socket mb-4 flex flex-col gap-1.5 px-3 py-2">
      <div className="flex items-center gap-2.5">
        <Icon name="crown" size={20} className="text-[#e8c27a]" />
        <span className="font-display text-[0.95rem] font-bold text-[#e8d6b2]">{t('xp.level', { n: g.level })}</span>
        <span className="ml-auto text-[0.8rem] text-[#cdbb98] italic">{p.toNext ? t('xp.progress', { xp: g.xp, next: p.toNext }) : t('xp.max', { xp: g.xp })}</span>
      </div>
      <XpBar g={g} className="h-1.5" />
      {talents.map((tl) => (
        <p key={tl} className="text-[0.8rem] leading-snug text-[#e8d6b2]">
          <b className="font-display">{gainName(tl)}</b> · <span className="text-[#a8977a]">{gainRule(tl)}</span>
        </p>
      ))}
      {onChoose && pendingPicks(h) > 0 && h.alive && (
        <button className="f-btn f-btn-ember !min-h-11 self-start !px-3 !text-[0.8rem]" onClick={onChoose}>
          {t('xp.choose')}
        </button>
      )}
    </div>
  );
}

function GainIcon({ gain }: { gain: Gain }) {
  if (isTalent(gain)) return <Icon name="rune" size={22} className="text-[#ffcf7a]" />;
  return <StatIcon stat={STAT_OF[gain]} size={22} />;
}

/**
 * The level's choice: the four stats (one more die, Mind or square) and at levels 3, 6 and 9 the
 * class's talents. "Later" puts it off until the next round (the inventory can open it again).
 * Phones: one card a line (two on their side); wider: three.
 */
export function LevelUpChoice({ hero: h, onPick, onLater }: { hero: HeroState; onPick(gain: Gain): void; onLater(): void }) {
  useLang();
  const g = h.growth!;
  const level = g.picks.length + 2;
  const more = pendingPicks(h) - 1;
  const options = gainOptions(h);
  return (
    <Modal
      title={t('grow.title', { n: level })}
      kicker={t('grow.kicker', { hero: t(`hero.${h.id}.name`) })}
      wide
      onClose={onLater}
      footer={
        <button className="f-btn" onClick={onLater}>
          {t('grow.later')}
        </button>
      }
    >
      <div className="mb-3 flex items-center gap-3 [@media(max-height:520px)]:mb-2">
        <span className="[@media(max-height:520px)]:hidden">
          <FramedPortrait cls={h.id} size={44} hot />
        </span>
        <p className="min-w-0 text-[0.9rem] leading-snug text-[#cdbb98] italic">
          {t('grow.intro', { body: LEVEL_BODY })}
          {more > 0 && ` ${t('grow.more', { n: more })}`}
        </p>
      </div>
      <ul className="grid gap-2 min-[481px]:grid-cols-2 sm:grid-cols-3 [@media(max-height:520px)]:!grid-cols-2 [@media(max-height:520px)]:gap-1.5">
        {options.map((gain, i) => (
          <li key={gain} className="min-w-0">
            <button
              className="f-socket f-slot h-full w-full !flex-row !items-start !justify-start !gap-2.5 px-3 py-2.5 text-left [@media(max-height:520px)]:py-1.5"
              onClick={() => onPick(gain)}
              aria-label={pair(gainName(gain), gainRule(gain))}
              data-autofocus={i === 0 ? true : undefined}
            >
              <span className="mt-0.5">
                <GainIcon gain={gain} />
              </span>
              <span className="min-w-0">
                {isTalent(gain) && <span className="f-kicker block !text-[0.66rem]">{t('grow.talent')}</span>}
                <span className="block text-[0.9rem] leading-tight text-[#f0dcb4]">{gainName(gain)}</span>
                <span className="mt-0.5 block font-[family-name:var(--font-book)] text-[0.78rem] leading-snug font-normal tracking-normal text-[#cdbb98] normal-case">
                  {gainRule(gain)}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
