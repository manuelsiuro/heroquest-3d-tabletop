// What is on a hero now (a spell's boon, a relic or a key carried), as the hero cards and the inventory show it.
import { AILS, type Ail } from '../../content/bestiary/traits';
import { SPELL_NUMBERS } from '../../content/spells';
import { guardShoots } from '../../engine/guard';
import type { HeroState, KeyColor } from '../../engine/types';
import { t } from '../../i18n';
import { guardTip } from '../contentText';
import type { IconName } from '../forge/icons';

export interface HeroEffect {
  id: `ail:${Ail}` | 'guard' | 'kindled' | 'ward' | 'veil' | 'might' | 'relic' | `key:${KeyColor}`;
  icon: IconName;
  /** The icon's colour class. */
  cls: string;
  label: string;
  /** What it does (a relic: its name). */
  text: string;
}

/** A key's colour on the icon (literal classes, so the stylesheet has them). */
const KEY_CLS: Record<KeyColor, string> = { iron: 'text-[#a9c4dc]', brass: 'text-[#e6b65a]', bone: 'text-[#efe4c6]' };

const AIL_ICON: Record<Ail, IconName> = { poison: 'droplet', burn: 'flame', slow: 'boots', weak: 'swords', sunder: 'shield' };

export function heroEffects(h: HeroState): HeroEffect[] {
  const all: Array<HeroEffect | false | undefined> = [
    // what a creature left on the hero, first: it asks for an answer
    ...AILS.flatMap((a) => {
      const st = h.ails?.[a];
      return st ? [{ id: `ail:${a}` as const, icon: AIL_ICON[a], cls: 'text-[#e8574a]', label: t(`ail.${a}.name`), text: t(`ail.${a}.now`, { n: st.n, r: Math.max(1, st.left) }) }] : [];
    }),
    Boolean(h.guard) && { id: 'guard', icon: 'guard', cls: 'text-frost', label: t('hud.onGuard'), text: guardTip(guardShoots(h)) },
    h.kindled && { id: 'kindled', icon: 'flame', cls: 'text-ember', label: t('hud.kindled'), text: t('inv.kindled', { n: SPELL_NUMBERS.kindleDice }) },
    h.ward > 0 && { id: 'ward', icon: 'shield', cls: 'text-frost', label: t('hud.warded'), text: t('inv.ward', { n: h.ward }) },
    h.veil && { id: 'veil', icon: 'rune', cls: 'text-moss', label: t('hud.veiled'), text: t('inv.veil') },
    Boolean(h.might) && { id: 'might', icon: 'swords', cls: 'text-ember', label: t('hud.might'), text: t('inv.might', { n: h.might ?? 0 }) },
    Boolean(h.relic) && { id: 'relic', icon: 'crown', cls: 'text-ember-hi', label: t('hud.relic'), text: t(`relic.${h.relic}`) },
    // the keys of locked doors, each in its colour
    ...[...new Set(h.keys ?? [])].map((k): HeroEffect => ({ id: `key:${k}`, icon: 'key', cls: KEY_CLS[k], label: t(`key.${k}`), text: t('inv.key') })),
  ];
  return all.filter((e): e is HeroEffect => Boolean(e));
}
