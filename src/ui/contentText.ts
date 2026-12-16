// Text for content entries whose numbers come from the data (never hard-coded in a translation).
import { DRAUGHT_HEAL } from '../content/items';
import { HEROES } from '../content/heroes';
import { SPELLS, SPELL_NUMBERS } from '../content/spells';
import type { HeroClass, ItemId, Objective, SpellId } from '../engine/types';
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

export function heroAbility(cls: HeroClass): string {
  return t(`hero.${cls}.ability`, { n: HEROES[cls].bow ?? 0 });
}

export function objectiveText(questId: string, _o: Objective): string {
  return t(`quest.${questId}.goal`);
}
