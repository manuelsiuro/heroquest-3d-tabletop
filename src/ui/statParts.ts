// The inventory's stat breakdown: where each point of a fighting stat comes from.
import type { StatPart } from '../engine/queries';
import { TALENTS } from '../engine/types';
import { t } from '../i18n';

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
    case 'ward':
      return t('hud.warded');
    case 'floor':
      return t('inv.floor');
    case 'level':
      return t('inv.level');
    default:
      // a delve hero's talent, else an item or a trinket
      if ((TALENTS as readonly string[]).includes(p.from)) return t(`talent.${p.from}`);
      return t(`item.${p.from}.name`);
  }
}

const signed = (n: number) => (n >= 0 ? `+${n}` : `−${-n}`);

/** "Base 2", "Broadsword +1", "Hunter’s Fang +1 vs a foe at full Body" (the first part has no sign). */
export function partText(p: StatPart, first: boolean): string {
  const n = first && !p.when ? String(p.n) : signed(p.n);
  return `${partLabel(p)} ${n}${p.when ? ` ${t(`inv.when.${p.when}`)}` : ''}`;
}
