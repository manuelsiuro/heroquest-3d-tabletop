// The inventory's stat breakdown: where each point of a fighting stat comes from.
import { isSet } from '../content/finds/sets';
import type { StatPart } from '../engine/stats';
import type { Gain } from '../engine/types';
import { t } from '../i18n';
import { isTalent } from './contentText';

/** A stat's value: the parts that always count (a part with `when` counts only in its case). */
export const statTotal = (parts: StatPart[]) => parts.reduce((a, p) => a + (p.when ? 0 : p.n), 0);

function partLabel(p: StatPart): string {
  switch (p.from) {
    case 'base':
      return t('inv.base');
    case 'bow':
      return t('inv.bow');
    case 'kindled':
      return t('hud.kindled');
    case 'might':
      return t('hud.might');
    case 'ward':
      return t('hud.warded');
    case 'floor':
      return t('inv.floor');
    case 'level':
      return t('inv.level');
    case 'forge_rune':
      return t('inv.forgeRune');
    case 'ail.weak':
    case 'ail.sunder':
    case 'ail.slow':
      return t(p.from);
    default:
      // a delve hero's talent, else a set, an item or a trinket
      if (isTalent(p.from as Gain)) return t(`talent.${p.from}`);
      return t(isSet(p.from) ? `set.${p.from}.name` : `item.${p.from}.name`);
  }
}

const signed = (n: number) => (n >= 0 ? `+${n}` : `−${-n}`);

/** "Base 2", "Broadsword +1", "Hunter’s Fang +1 vs a foe at full Body" (the first part has no sign). */
export function partText(p: StatPart, first: boolean): string {
  const n = first && !p.when ? String(p.n) : signed(p.n);
  return `${partLabel(p)} ${n}${p.when ? ` ${t(`inv.when.${p.when}`)}` : ''}`;
}
