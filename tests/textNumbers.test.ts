// Some texts say a number of the rules outright, where the interface has no `{n}` to fill (the README asks new ones
// to take theirs from the content). Whoever changes such a number is told here which texts to change with it.
import { describe, expect, it } from 'vitest';
import { DELVE_SIZES } from '../src/content/delve/spec';
import { MUTATOR_DEFS } from '../src/content/difficulty';
import { ITEMS } from '../src/content/items';
import { TERRAIN } from '../src/content/terrain';
import { ensureLang, LANGS, t } from '../src/i18n';

/** Each text, and the numbers it says, in their order. */
const SAID: Record<string, number[]> = {
  'item.short_sword.desc': [ITEMS.short_sword.atk!],
  'item.staff.desc': [ITEMS.staff.atk!],
  'item.broadsword.desc': [ITEMS.broadsword.atk!],
  'item.war_axe.desc': [ITEMS.war_axe.atk!],
  'item.crossbow.desc': [ITEMS.crossbow.ranged!],
  'item.helm.desc': [ITEMS.helm.def!],
  'item.buckler.desc': [ITEMS.buckler.def!],
  'item.chain_mail.desc': [ITEMS.chain_mail.def!],
  'item.plate.desc': [ITEMS.plate.def!, -ITEMS.plate.move!],
  'terrain.water.desc': [TERRAIN.roughCost],
  'terrain.rubble.desc': [TERRAIN.roughCost],
  'terrain.mud.desc': [TERRAIN.roughCost],
  'terrain.embers.desc': [TERRAIN.embersDamage],
  'terrain.acid.desc': [TERRAIN.acidDamage],
  'mutator.darker_vaults.desc': [MUTATOR_DEFS.darker_vaults.visionRange],
  'mutator.rising_tide.desc': [MUTATOR_DEFS.rising_tide.tideEvery],
  'mutator.elite_patrols.desc': [MUTATOR_DEFS.elite_patrols.minElites],
  'delve.size.long.desc': [DELVE_SIZES.long.rooms],
  'delve.size.vast.desc': [DELVE_SIZES.vast.rooms],
  'delve.size.huge.desc': [DELVE_SIZES.huge.rooms],
};

describe('a number said outright in a text is the rules’ own', () => {
  it.each(Object.entries(SAID))('%s', async (key, numbers) => {
    for (const lang of LANGS) {
      await ensureLang(lang);
      expect((t(key, {}, lang).match(/\d+/g) ?? []).map(Number), `${lang}: ${t(key, {}, lang)}`).toEqual(numbers);
    }
  });
});
