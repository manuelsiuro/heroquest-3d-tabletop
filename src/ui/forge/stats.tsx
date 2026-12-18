// Stat icons: one engraved glyph and one colour per stat, used wherever a stat is shown
// (party setup, help, armory, inventory). Colours are picked to stay apart for colour-blind
// players too: the glyph shapes differ, the colour only helps.
import type { CSSProperties } from 'react';
import type { HeroClassDef } from '../../content/heroes';
import { ITEMS } from '../../content/items';
import type { ItemId } from '../../engine/types';
import { t } from '../../i18n';
import { Icon, type IconName } from './icons';

export type Stat = 'body' | 'mind' | 'attack' | 'defence' | 'speed' | 'ranged' | 'gold';

/** A hero class's starting stats, in the order the screens show them (speed: the bonus to the movement roll). */
export const heroBaseStats = (h: HeroClassDef) =>
  [
    ['body', h.body],
    ['mind', h.mind],
    ['attack', h.atk],
    ['defence', h.def],
    ['speed', h.speed],
  ] as const satisfies ReadonlyArray<readonly [Stat, number]>;

const STAT_ICON: Record<Stat, { icon: IconName; color: string }> = {
  body: { icon: 'heart', color: '#e8574a' },
  mind: { icon: 'mind', color: '#8db6ff' },
  attack: { icon: 'swords', color: '#ff9a4d' },
  defence: { icon: 'shield', color: '#c8d3df' },
  speed: { icon: 'boots', color: '#9fd06c' },
  ranged: { icon: 'bow', color: '#e3c879' },
  gold: { icon: 'coin', color: '#f0c46a' },
};

/** The stat's glyph in its colour. Pass `label` when the icon stands alone (no visible text). */
export function StatIcon({ stat, size = 16, label, className = '' }: { stat: Stat; size?: number; label?: string; className?: string }) {
  const { icon, color } = STAT_ICON[stat];
  return (
    <span className={`f-stat inline-flex ${className}`} style={{ color, '--glow': color } as CSSProperties}>
      <Icon name={icon} size={size} label={label} />
    </span>
  );
}

/** What an item changes, as stat chips: [⚔ +1] [⛨ +2] [boots −2] [bow 3]. */
export function ItemStats({ id }: { id: ItemId }) {
  const it = ITEMS[id];
  const chips: { stat: Stat; text: string; label: string }[] = [];
  const sign = (n: number) => (n >= 0 ? `+${n}` : `−${-n}`);
  if (it.atk) chips.push({ stat: 'attack', text: sign(it.atk), label: t('stat.attack') });
  if (it.ranged)
    chips.push({
      stat: 'ranged',
      text: String(it.ranged),
      label: t('stat.ranged'),
    });
  if (it.def)
    chips.push({
      stat: 'defence',
      text: sign(it.def),
      label: t('stat.defence'),
    });
  if (it.move) chips.push({ stat: 'speed', text: sign(it.move), label: t('stat.speed') });
  if (!chips.length) return null;
  return (
    <span className="inline-flex flex-wrap gap-1.5 font-book font-normal">
      {chips.map((c) => (
        <span key={c.stat} className="inline-flex items-center gap-1 rounded-sm bg-black/35 px-1.5 py-0.5 shadow-[inset_0_1px_2px_#000]" title={c.label}>
          <StatIcon stat={c.stat} size={13} />
          <span className="f-num text-[0.78rem] leading-none text-[#f0dcb4]">{c.text}</span>
          <span className="sr-only">{c.label}</span>
        </span>
      ))}
    </span>
  );
}
