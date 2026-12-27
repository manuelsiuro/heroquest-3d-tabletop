// Everything a hero wears and carries as one list, for the grid a phone shows.
import { gradeOf } from '../../content/finds/grades';
import { valuablesWorth } from '../../engine/market';
import type { HeroState, ItemId } from '../../engine/types';
import { t } from '../../i18n';
import { itemDesc, trinketRule } from '../contentText';
import type { FindOrder } from '../finds/order';
import { FindArt, ItemArt } from '../forge/itemArt';
import type { BeltRow, InventoryUse } from './beltRows';
import { findRows } from './Finds';
import { UseButton } from './InventoryParts';
import type { PackItem } from './PackGrid';

const gear = (slot: string, id: ItemId | undefined, ghost: ItemId): PackItem => ({
  key: `slot:${ghost}`,
  art: <ItemArt id={id ?? ghost} size={52} />,
  name: id ? t(`item.${id}.name`) : slot,
  note: id ? slot : undefined,
  rule: id ? itemDesc(id) : t('inv.empty'),
  empty: !id,
});

export function packItems(h: HeroState, belt: BeltRow[], finds: Parameters<typeof findRows>[0], onUse: (what: InventoryUse) => void, order: FindOrder): PackItem[] {
  const eq = h.equipment;
  const found = findRows(finds, order).map((f): PackItem => ({
    key: f.key,
    art: <FindArt id={f.id} size={52} awake={f.awake} />,
    name: t(`item.${f.id}.name`),
    spoken: f.awake ? `${t(`grade.${gradeOf(f.id)}`)}, ${t('relic.awake')}` : t(`grade.${gradeOf(f.id)}`),
    fresh: f.fresh,
    find: f.id,
    note: f.group === 'spare' ? `${f.note} · ${t('find.spare')}` : f.note,
    rule: f.lines,
    why: f.why ?? finds.hint,
    actions: f.actions,
  }));
  // one kind asked for: nothing else is shown
  if (order.kind) return found;
  return [
    gear(t('inv.slot.weapon'), eq.weapon, 'short_sword'),
    gear(t('shop.slot.helm'), eq.helm ? 'helm' : undefined, 'helm'),
    gear(t('shop.slot.shield'), eq.shield ? 'buckler' : undefined, 'buckler'),
    gear(t('shop.slot.body'), eq.body, 'chain_mail'),
    {
      key: 'trinket',
      art: <ItemArt id={h.trinket ?? 'wayfarer_buckle'} size={52} />,
      name: h.trinket ? t(`item.${h.trinket}.name`) : t('trinket.slot'),
      note: h.trinket ? t('trinket.slot') : undefined,
      rule: h.trinket ? trinketRule(h.trinket) : t('inv.noTrinket'),
      why: h.trinket === 'ward_sigil' && h.sigilUsed ? t('inv.sigilSpent') : undefined,
      empty: !h.trinket,
    },
    ...belt
      .filter((b) => b.n > 0)
      .map((b) => ({
        key: `belt:${b.id}`,
        art: <ItemArt id={b.id} size={52} />,
        name: t(`item.${b.id}.name`),
        note: `×${b.n}`,
        badge: `×${b.n}`,
        rule: b.text,
        why: b.why,
        actions: b.use && <UseButton b={b} onUse={onUse} />,
      })),
    ...found,
    ...h.valuables.map((v, i) => ({
      key: `valuable:${i}`,
      art: <ItemArt id={v} size={52} />,
      name: t(`valuable.${v}.name`),
      rule: t('inv.valuablesWorth', { gold: valuablesWorth(h, 'jeweller') }),
    })),
  ];
}
