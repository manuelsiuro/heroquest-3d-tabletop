// The catalogue: items and creatures modelled by blender/recipes/, waiting for their rules in the Deep Vaults.
// One row per entry. Creatures load from public/bestiary, items (with their picture) from public/relics.
// No imports: the tests and scripts read this too.

export interface CatalogueEntry {
  id: string;
  kind: 'item' | 'creature';
  /** The Blender family that builds it (blender/families/). */
  family: string;
  /** 1 (the first floors) to 5 (the deepest). */
  tier: 1 | 2 | 3 | 4 | 5;
  name: { en: string; fr: string };
  /** Held to the boss budget. */
  boss?: true;
}

export const CATALOGUE: readonly CatalogueEntry[] = [
  { id: 'oathblade', kind: 'item', family: 'blade', tier: 2, name: { en: 'Oathblade', fr: 'Lame du serment' } },
  { id: 'twinmoon_axe', kind: 'item', family: 'axe', tier: 3, name: { en: 'Twinmoon Axe', fr: 'Hache des deux lunes' } },
  { id: 'penitent_flail', kind: 'item', family: 'mace', tier: 2, name: { en: "Penitent's Flail", fr: 'Fléau du pénitent' } },
  { id: 'gatebreaker', kind: 'item', family: 'bow', tier: 3, name: { en: 'Gatebreaker', fr: 'Brise-porte' } },
  { id: 'cinderscale_cuirass', kind: 'item', family: 'armour', tier: 4, name: { en: 'Cinderscale Cuirass', fr: "Cuirasse d'écailles ardentes" } },
  { id: 'chevron_shield', kind: 'item', family: 'shield', tier: 2, name: { en: 'Chevron Shield', fr: 'Écu au chevron' } },
  { id: 'rimewood_staff', kind: 'item', family: 'staff', tier: 3, name: { en: 'Rimewood Staff', fr: 'Bâton de bois givré' } },
  { id: 'riot_orb', kind: 'item', family: 'orb', tier: 4, name: { en: 'Riot Orb', fr: 'Orbe de tumulte' } },
  { id: 'pyre_band', kind: 'item', family: 'ring', tier: 3, name: { en: 'Pyre Band', fr: 'Anneau du bûcher' } },
  { id: 'menders_flask', kind: 'item', family: 'potion', tier: 1, name: { en: "Mender's Flask", fr: 'Flacon du rebouteux' } },
  { id: 'kindling_scroll', kind: 'item', family: 'scroll', tier: 2, name: { en: 'Kindling Scroll', fr: "Parchemin d'embrasement" } },
  { id: 'hooded_charm', kind: 'item', family: 'talisman', tier: 3, name: { en: 'Hooded Charm', fr: 'Talisman au cobra' } },
  { id: 'blackiron_orc', kind: 'creature', family: 'humanoid', tier: 3, name: { en: 'Black-Iron Orc', fr: 'Orque de fer noir' } },
  { id: 'emberwright', kind: 'creature', family: 'robed', tier: 3, name: { en: 'Emberwright', fr: 'Forgebraise' } },
  { id: 'gravemane', kind: 'creature', family: 'quadruped', tier: 3, name: { en: 'Gravemane', fr: 'Crin-de-tombe' } },
  { id: 'barrow_viper', kind: 'creature', family: 'serpent', tier: 1, name: { en: 'Barrow Viper', fr: 'Vipère des tertres' } },
  { id: 'coilguard', kind: 'creature', family: 'snakefolk', tier: 3, name: { en: 'Coilguard', fr: 'Garde-anneaux' } },
  { id: 'hoofbow', kind: 'creature', family: 'centaur', tier: 3, name: { en: 'Hoofbow', fr: 'Archer-sabot' } },
  { id: 'trembling_ooze', kind: 'creature', family: 'slime', tier: 1, name: { en: 'Trembling Ooze', fr: 'Gelée tremblante' } },
  { id: 'drifting_watcher', kind: 'creature', family: 'eye', tier: 2, name: { en: 'Drifting Watcher', fr: 'Veilleur flottant' } },
  { id: 'riptide_spirit', kind: 'creature', family: 'elemental', tier: 3, name: { en: 'Riptide Spirit', fr: 'Esprit du ressac' } },
  { id: 'obsidian_scorpion', kind: 'creature', family: 'arthropod', tier: 4, name: { en: 'Obsidian Scorpion', fr: "Scorpion d'obsidienne" } },
  { id: 'bonecaller', kind: 'creature', family: 'undead', tier: 5, name: { en: 'Bonecaller', fr: "Sonneur d'os" } },
  { id: 'thunderwing', kind: 'creature', family: 'dragon', tier: 5, name: { en: 'Thunderwing', fr: 'Aile-tonnerre' }, boss: true },
];

/** Limits for one packed model. */
export const CATALOGUE_BUDGET = {
  item: { bytes: 110 * 1024, tris: 2700 },
  creature: { bytes: 300 * 1024, tris: 8400 },
  boss: { bytes: 500 * 1024, tris: 12400 },
};

/** Where an entry's model is served, without its extension: also its figure id for createGltfRig. */
export const modelPath = (e: Pick<CatalogueEntry, 'id' | 'kind'>) => `${e.kind === 'creature' ? 'bestiary' : 'relics'}/${e.id}`;
