// The prompts the catalogue is modelled from (json/), and which catalogue entry answers which prompt.
// Dev only: the prompts' own names never reach the game's build.
import items1 from '../json/items_01.json';
import items2 from '../json/items_02.json';
import items3 from '../json/items_03.json';
import creatures4 from '../json/items_04.json';
import creatures5 from '../json/items_05.json';
import creatures6 from '../json/items_06.json';

export interface Prompt {
  id: string;
  name: string;
  file: number;
  category: string;
  kind: 'item' | 'creature';
  text: string;
}

interface PromptFile {
  categories: Record<string, Array<{ id: string; name: string; subcategory: string; prompt_3d: string }>>;
}

export const PROMPTS: Prompt[] = ([items1, items2, items3, creatures4, creatures5, creatures6] as unknown as PromptFile[]).flatMap((f, i) =>
  Object.values(f.categories).flatMap((list) => list.map((e) => ({ id: e.id, name: e.name, file: i + 1, category: e.subcategory, kind: i < 3 ? ('item' as const) : ('creature' as const), text: e.prompt_3d })))
);

/** Prompt id → catalogue id. */
export const ENTRY_OF: Record<string, string> = {
  long_sword: 'oathblade',
  battleaxe: 'twinmoon_axe',
  flail: 'penitent_flail',
  arbalest: 'gatebreaker',
  fire_dragon_scales: 'cinderscale_cuirass',
  kite_shield: 'chevron_shield',
  staff_of_cold: 'rimewood_staff',
  orb_of_mayhem: 'riot_orb',
  ring_of_fire: 'pyre_band',
  potion_of_heal_wounds: 'menders_flask',
  scroll_of_immolation: 'kindling_scroll',
  serpent_talisman: 'hooded_charm',
  orc_knight: 'blackiron_orc',
  deep_elf_pyromancer: 'emberwright',
  warg: 'gravemane',
  adder: 'barrow_viper',
  naga: 'coilguard',
  centaur: 'hoofbow',
  jelly: 'trembling_ooze',
  floating_eye: 'drifting_watcher',
  water_elemental: 'riptide_spirit',
  emperor_scorpion: 'obsidian_scorpion',
  lich: 'bonecaller',
  storm_dragon: 'thunderwing',
};
