// Text for content entries whose numbers come from the data (never hard-coded in a translation).
import { BELT_NUMBERS, DRAUGHT_HEAL } from '../content/items';
import { HEROES } from '../content/heroes';
import { SPELLS, SPELL_NUMBERS } from '../content/spells';
import type { BeltItem, HeroClass, ItemId, Objective, SpellId } from '../engine/types';
import { t } from '../i18n';

export function spellDesc(id: SpellId): string {
  const s = SPELLS[id];
  const n =
    id === 'kindle'
      ? SPELL_NUMBERS.kindleDice
      : id === 'glacial_ward'
        ? SPELL_NUMBERS.wardDice
        : id === 'tailwind'
          ? SPELL_NUMBERS.tailwindSteps
          : id === 'gale'
            ? SPELL_NUMBERS.galePush
            : id === 'chain_lightning'
              ? SPELL_NUMBERS.chainJump
              : (s.heal ?? 0);
  return t(`spell.${id}.desc`, { dice: s.dice ?? 0, n });
}

export function itemDesc(id: ItemId): string {
  return t(`item.${id}.desc`, { n: DRAUGHT_HEAL });
}

/** A belt item's rule in one line, its numbers from BELT_NUMBERS. */
export function beltRule(id: BeltItem): string {
  const N = BELT_NUMBERS;
  if (id === 'fire_flask') return t('tip.belt.fire_flask', { range: N.flaskRange, n: N.flaskDamage, size: N.flaskRadius * 2 + 1 });
  if (id === 'smoke_bomb') return t('tip.belt.smoke_bomb', { n: N.smokeRadius });
  return t('tip.belt.ember_scroll', { n: N.scrollDice });
}

export function heroAbility(cls: HeroClass): string {
  return t(`hero.${cls}.ability`, { n: HEROES[cls].bow ?? 0 });
}

export function objectiveText(questId: string, _o: Objective): string {
  return t(`quest.${questId}.goal`);
}
