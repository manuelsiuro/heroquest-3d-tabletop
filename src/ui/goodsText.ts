// What a trader buys and sells, in words: items, finds, valuables.
import { FINDS, type FindId } from '../content/finds/finds';
import { gradeOf } from '../content/finds/grades';
import { slotOf } from '../content/finds/powers';
import { ITEMS } from '../content/items';
import type { Goods } from '../engine/types';
import { t } from '../i18n';
import { itemDesc } from './contentText';
import { findText } from './findText';
import { ref, type TextRef } from './text';

/** The key of its name (the chronicle keeps keys). */
export const goodsKey = (g: Goods): string => ('valuable' in g ? `valuable.${g.valuable}.name` : `item.${'item' in g ? g.item : g.find}.name`);

/** "Oathblade (Honest)", for the lines that tell of a find gained. */
export const gradedName = (id: FindId): TextRef => ref('grade.named', { item: ref(`item.${id}.name`), grade: ref(`grade.${gradeOf(id)}`) });

export const goodsRule = (g: Goods): string => ('item' in g ? itemDesc(g.item) : 'find' in g ? findText(g.find) : '');

/** Where it is worn, or that it is used; nothing to say of a weapon or a supply. */
export function goodsKind(g: Goods): string | null {
  if ('valuable' in g) return null;
  if ('find' in g) {
    const slot = slotOf(FINDS[g.find]);
    return t(slot ? `find.slot.${slot}` : 'find.pack');
  }
  const { slot } = ITEMS[g.item];
  return slot === 'weapon' || slot === 'consumable' ? null : t(`shop.slot.${slot}`);
}
