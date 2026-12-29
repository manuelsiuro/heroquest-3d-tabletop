// Ready starts for the four lands beyond Harrow Vale, one for each of their settings (as ./placeTemplates.ts).

import type { QuestDef } from '../../src/engine/types';
import type { FolkId } from '../../src/content/world/folk';
import type { LocaleText, ScenarioChapter } from '../../src/scenario/pack';
import { type PlaceTemplate, settled, text, words } from './templateKit';

// ---------------------------------------------------------------- the coast

const SHORE: QuestDef = {
  id: 'open_low_lamp',
  order: 0,
  map: [
    '##########################',
    '####......#####.......####',
    '###........###.........###',
    '#,,........###.........###',
    '#,,,,,......#....,,....###',
    '#,,,,,,,,,,,,,,,,,,,,...##',
    '##...,,,....,,,..,,,,,,,,#',
    '###......####......,,,,,,#',
    '####.....####.......######',
    '#####.....###......#######',
    '######............########',
    '########....##############',
    '##########################',
  ],
  themes: {},
  biome: 'shore',
  habitats: ['warrens', 'crypts'],
  start: [[1, 4], [2, 4], [1, 5], [2, 5]],
  exit: [24, 6],
  doors: [],
  monsters: [
    { type: 'skeleton', x: 9, y: 4, band: 'pools' },
    { type: 'goblin', x: 10, y: 6, band: 'pools' },
    { type: 'skeleton', x: 8, y: 9, band: 'hull' },
    { type: 'goblin', x: 12, y: 10, band: 'hull' },
    { type: 'orc', x: 15, y: 4, band: 'lamp' },
    { type: 'goblin', x: 18, y: 2, band: 'lamp' },
    { type: 'goblin', x: 18, y: 8, band: 'lamp' },
  ],
  chests: [
    { x: 16, y: 1, gold: 25, relic: 'lamp_glass' },
    { x: 9, y: 11, gold: 45, items: ['draught'], bounty: true },
  ],
  furniture: [
    { type: 'brazier', x: 21, y: 3 },
    { type: 'crate_stack', x: 14, y: 7 },
  ],
  traps: [{ x: 13, y: 5, type: 'pit' }],
  // tide pools, and marram on the dunes
  terrain: [
    { type: 'water', x: 6, y: 2, w: 2, h: 2 },
    { type: 'water', x: 15, y: 8, w: 2, h: 2 },
    { type: 'grass', x: 4, y: 1, w: 2 },
    { type: 'grass', x: 19, y: 3, w: 2 },
  ],
  scenery: [
    { kind: 'lighthouse', x: 11, y: 1, w: 3, h: 3 },
    { kind: 'hull', x: 9, y: 7, w: 3, h: 2 },
  ],
  objective: { kind: 'retrieve', relic: 'lamp_glass' },
  wanderer: 'goblin',
  reward: 60,
};

const SKERRIES: QuestDef = {
  id: 'open_reef_road',
  order: 1,
  map: [
    '########################',
    '#####......###....######',
    '####........#......#####',
    '###..........,,.....####',
    '#,,....,,,,,,,,,,....###',
    '#,,,,,,,,,......,,,..###',
    '##..............#,,,,,,#',
    '###.....###......#....##',
    '####...#####......######',
    '############....########',
    '########################',
  ],
  themes: {},
  biome: 'skerries',
  habitats: ['crypts', 'shoals'],
  depth: 1,
  start: [[1, 4], [2, 4], [1, 5], [2, 5]],
  exit: [22, 6],
  doors: [],
  monsters: [
    { type: 'skeleton', x: 6, y: 3, band: 'near rock' },
    { type: 'goblin', x: 7, y: 6, band: 'near rock' },
    { type: 'orc', x: 13, y: 4, band: 'far rock' },
    { type: 'bone_archer', x: 14, y: 2, band: 'far rock' },
    { type: 'skeleton', x: 13, y: 7, band: 'far rock' },
    { type: 'orc', x: 18, y: 5, band: 'landing' },
    { type: 'goblin', x: 19, y: 3, band: 'landing' },
  ],
  chests: [
    { x: 6, y: 1, gold: 40, items: ['draught'] },
    { x: 14, y: 9, gold: 50, bounty: true },
  ],
  furniture: [{ type: 'brazier', x: 18, y: 2 }],
  traps: [{ x: 16, y: 4, type: 'spear' }],
  // the sea runs between the rocks: planks over it, which can be cut, and a ledge at low water
  terrain: [
    { type: 'chasm', x: 9, y: 1, w: 2, h: 3 },
    { type: 'chasm', x: 9, y: 5, w: 2 },
    { type: 'rubble', x: 9, y: 6, w: 2 },
    { type: 'brambles', x: 4, y: 7, w: 2 },
    { type: 'water', x: 12, y: 8, w: 2 },
  ],
  pieces: [{ type: 'bridge', x: 9, y: 4, tiles: [[9, 4], [10, 4]] }],
  scenery: [
    { kind: 'hull', x: 8, y: 7, w: 3, h: 2 },
    { kind: 'cairn', x: 12, y: 2 },
  ],
  objective: { kind: 'escape' },
  wanderer: 'skeleton',
  reward: 70,
};

// ---------------------------------------------------------------- the waste

const DUNES: QuestDef = {
  id: 'open_three_wells',
  order: 0,
  peaceful: true,
  map: [
    '######################',
    '######....####....####',
    '####......####......##',
    '###.......####.......#',
    '#,,....,,,,,,,,,.....#',
    '#,,,,,,,,,,,,,,,,,...#',
    '#......,,.....,,,,,,,#',
    '###....,,......###..##',
    '###....,,,.....###..##',
    '##.....,,,,....###.###',
    '####....,,,......#####',
    '######...#..##########',
    '######################',
  ],
  themes: {},
  biome: 'dunes',
  start: [[1, 4], [2, 4], [1, 5], [2, 5]],
  exit: [20, 6],
  doors: [],
  monsters: [],
  chests: [],
  furniture: [
    { type: 'well', x: 10, y: 7 },
    { type: 'crate_stack', x: 16, y: 2 },
    { type: 'brazier', x: 13, y: 9 },
  ],
  traps: [],
  folk: [
    { id: 'wellwarden', x: 11, y: 8 },
    { id: 'caravaner', x: 17, y: 3 },
    { id: 'waterseller', x: 12, y: 4 },
  ],
  traders: [{ trader: 'peddler', x: 3, y: 8 }],
  scenery: [
    { kind: 'claybrick', x: 10, y: 1, w: 4, h: 3 },
    { kind: 'claybrick', x: 15, y: 7, w: 3, h: 3, face: 'W' },
    { kind: 'awning', x: 1, y: 7, w: 2, h: 2, face: 'E' },
    { kind: 'obelisk', x: 3, y: 2 },
  ],
  objective: { kind: 'escape' },
  wanderer: 'goblin',
  reward: 0,
};

const CANYON: QuestDef = {
  id: 'open_slot',
  order: 2,
  map: [
    '########################',
    '###....#########....####',
    '##......#######......###',
    '#,,......#####........##',
    '#,,,,,....,,,,,,......##',
    '#,,,,,,,,,,,,,,,,,....##',
    '##...,,..#####..,,,,,..#',
    '###......######....,,..#',
    '####....########...,,..#',
    '#####..##########..,,.##',
    '#####...####......,,..##',
    '######..........,,...###',
    '########.....#,,..######',
    '########################',
  ],
  themes: {},
  biome: 'canyon',
  habitats: ['warrens', 'wilds'],
  depth: 1,
  start: [[1, 3], [2, 3], [1, 4], [2, 4]],
  doors: [],
  monsters: [
    { id: 'redtoll', type: 'orc_crusher', name: 'boss.redtoll', boss: true, x: 19, y: 10, body: 6 },
    { type: 'bone_archer', x: 17, y: 4, band: 'the slot' },
    { type: 'orc', x: 14, y: 5, band: 'the slot' },
    { type: 'goblin', x: 17, y: 3, band: 'the slot' },
    { type: 'hound', x: 9, y: 11, band: 'the ledge' },
    { type: 'goblin', x: 11, y: 12, band: 'the ledge' },
    { type: 'orc', x: 17, y: 11, fixed: true },
    { type: 'cultist', x: 20, y: 7, band: 'the court' },
    { type: 'goblin', x: 17, y: 7, band: 'the court' },
  ],
  chests: [
    { x: 4, y: 1, gold: 40, items: ['draught'] },
    { x: 8, y: 12, gold: 60, bounty: true },
  ],
  furniture: [{ type: 'brazier', x: 20, y: 3 }],
  traps: [{ x: 11, y: 5, type: 'boulder' }],
  // two ways on: straight through the slot, or down over loose stone and along the drop
  terrain: [
    { type: 'rubble', x: 5, y: 10, w: 2 },
    { type: 'chasm', x: 13, y: 10, w: 3 },
    { type: 'dark', x: 10, y: 4, w: 3 },
  ],
  scenery: [
    { kind: 'cairn', x: 8, y: 2 },
    { kind: 'obelisk', x: 13, y: 12 },
  ],
  objective: { kind: 'slay', target: 'redtoll' },
  wanderer: 'hound',
  reward: 80,
};

// ---------------------------------------------------------------- the marches

const TUNDRA: QuestDef = {
  id: 'open_white_field',
  order: 1,
  map: [
    '########################',
    '####......####......####',
    '##.........###........##',
    '#,,........###.........#',
    '#,,,,,......,,,,.......#',
    '#,,,,,,,,,,,,,,,,,,....#',
    '##......,,.....,,,,,,..#',
    '###....,,........####..#',
    '###...,,,........####..#',
    '####..,,.....###.####.##',
    '#####.,,....####......##',
    '#######...##############',
    '########################',
  ],
  themes: {},
  biome: 'tundra',
  habitats: ['warrens', 'lair'],
  start: [[1, 3], [2, 3], [1, 4], [2, 4]],
  exit: [8, 11],
  doors: [],
  monsters: [
    { type: 'hound', x: 9, y: 3, band: 'pack' },
    { type: 'hound', x: 8, y: 7, band: 'pack' },
    { type: 'goblin', x: 10, y: 5, band: 'pack' },
    { type: 'orc', x: 16, y: 8, band: 'house' },
    { type: 'orc', x: 22, y: 7, band: 'house' },
    { type: 'goblin', x: 20, y: 10, band: 'house' },
  ],
  chests: [
    { x: 8, y: 1, gold: 35, items: ['draught'] },
    { x: 21, y: 2, gold: 50, bounty: true },
  ],
  furniture: [{ type: 'brazier', x: 22, y: 4 }],
  traps: [{ x: 14, y: 5, type: 'pit' }],
  // a pond frozen over: whoever stops or turns on it slides
  terrain: [{ type: 'ice', x: 11, y: 7, w: 4, h: 2 }],
  scenery: [
    { kind: 'longhouse', x: 17, y: 7, w: 4, h: 3 },
    { kind: 'cairn', x: 12, y: 2 },
    { kind: 'menhir', x: 13, y: 10 },
  ],
  companion: { x: 18, y: 10 },
  objective: { kind: 'rescue' },
  wanderer: 'hound',
  triggers: [{ id: 'howl', when: { kind: 'round', n: 6 }, spawn: [{ type: 'hound', x: 1, y: 5 }, { type: 'hound', x: 2, y: 5 }], message: 'msg.open_white_field.howl' }],
  reward: 70,
};

const GLACIER: QuestDef = {
  id: 'open_blue_rift',
  order: 3,
  map: [
    '########################',
    '####.....####......#####',
    '###........##.......####',
    '#,,,.................###',
    '#,,,,,,,,,,,,,........##',
    '#,,,....,,,,,,,,,,....##',
    '###..........,,,,,,,,,.#',
    '####.............,,,,,,#',
    '#####.....###........###',
    '######...#####....######',
    '########################',
    '########################',
  ],
  themes: {},
  biome: 'glacier',
  habitats: ['crypts', 'lair'],
  depth: 1,
  start: [[1, 3], [2, 3], [1, 4], [2, 4]],
  exit: [22, 6],
  doors: [],
  monsters: [
    { type: 'skeleton', x: 5, y: 2, band: 'near side' },
    { type: 'skeleton', x: 6, y: 6, band: 'near side' },
    { type: 'ghoul', x: 11, y: 3, band: 'island' },
    { type: 'bone_archer', x: 13, y: 2, band: 'island' },
    { type: 'skeleton', x: 12, y: 6, band: 'island' },
    { type: 'bone_knight', x: 18, y: 5, band: 'far side' },
    { type: 'ghoul', x: 19, y: 3, band: 'far side' },
    { type: 'bone_archer', x: 18, y: 8, band: 'far side' },
  ],
  chests: [
    { x: 7, y: 9, gold: 50, items: ['draught'] },
    { x: 17, y: 9, gold: 70, kind: 'ornate', bounty: true },
  ],
  furniture: [{ type: 'brazier', x: 20, y: 3 }],
  traps: [{ x: 17, y: 6, type: 'spear' }],
  // two crevasses from side to side: a bridge over each, which can be cut, and a slow way down through broken ice
  terrain: [
    { type: 'chasm', x: 8, y: 1 },
    { type: 'chasm', x: 8, y: 2, w: 2, h: 2 },
    { type: 'chasm', x: 8, y: 5, w: 2, h: 2 },
    { type: 'rubble', x: 8, y: 7, w: 2 },
    { type: 'chasm', x: 8, y: 8, w: 2 },
    { type: 'chasm', x: 8, y: 9 },
    { type: 'chasm', x: 15, y: 1, h: 2 },
    { type: 'chasm', x: 15, y: 4, h: 5 },
    { type: 'rubble', x: 15, y: 9 },
    { type: 'ice', x: 10, y: 5, w: 3 },
  ],
  pieces: [
    { type: 'bridge', x: 8, y: 4, tiles: [[8, 4], [9, 4]] },
    { type: 'bridge', x: 15, y: 3, tiles: [[15, 3]] },
  ],
  scenery: [
    { kind: 'frozenship', x: 18, y: 9, w: 5, h: 2 },
    { kind: 'cairn', x: 11, y: 1 },
  ],
  objective: { kind: 'escape' },
  wanderer: 'skeleton',
  reward: 100,
};

// ---------------------------------------------------------------- the great wood

const GREENDEEP: QuestDef = {
  id: 'open_stepped_grove',
  order: 2,
  map: [
    '########################',
    '#####.....####....######',
    '####.......##.......####',
    '###.........#........###',
    '#,,,,.......,,,,......##',
    '#,,,,,,,,,,,,,,,,,....##',
    '##....,,..###...,,,,..##',
    '###...,,..###....,,,..##',
    '##....,,,.......,,,..###',
    '###....,,,,,,,,,,,..####',
    '####......##.......#####',
    '######...#####...#######',
    '########################',
  ],
  themes: {},
  biome: 'greendeep',
  habitats: ['warrens', 'webs'],
  depth: 1,
  start: [[1, 4], [2, 4], [1, 5], [2, 5]],
  doors: [],
  monsters: [
    { type: 'goblin_hexer', x: 15, y: 3, band: 'upper stone' },
    { type: 'goblin', x: 16, y: 4, band: 'upper stone' },
    { type: 'orc', x: 18, y: 3, band: 'upper stone' },
    { type: 'hound', x: 8, y: 10, band: 'lower stone' },
    { type: 'goblin', x: 6, y: 9, band: 'lower stone' },
    { type: 'orc', x: 5, y: 8, band: 'lower stone' },
    { type: 'hound', x: 14, y: 7, band: 'the round' },
    { type: 'orc', x: 17, y: 8, band: 'the round' },
  ],
  chests: [
    { x: 18, y: 10, gold: 45, items: ['draught'] },
    { x: 15, y: 11, gold: 60, bounty: true },
  ],
  props: [
    { id: 'upper', type: 'ward_altar', x: 16, y: 1 },
    { id: 'lower', type: 'ward_altar', x: 7, y: 11 },
  ],
  furniture: [{ type: 'brazier', x: 20, y: 8 }],
  traps: [{ x: 12, y: 9, type: 'net' }],
  terrain: [
    { type: 'grass', x: 4, y: 2, w: 3 },
    { type: 'web', x: 14, y: 10, w: 2 },
    { type: 'brambles', x: 8, y: 6 },
  ],
  scenery: [
    { kind: 'idol', x: 10, y: 6, w: 2, h: 2 },
    { kind: 'giantcap', x: 12, y: 6 },
    { kind: 'treehouse', x: 10, y: 10, w: 2, h: 2 },
  ],
  objective: { kind: 'seal' },
  wanderer: 'hound',
  reward: 80,
};

const MIRE: QuestDef = {
  id: 'open_lily_ford',
  order: 2,
  map: [
    '######################',
    '#####.....###....#####',
    '###........#.......###',
    '##..................##',
    '#,,,.............,,,,#',
    '#,,,,,,,,,,,,,,,,,,,,#',
    '##......,,,,,,.......#',
    '##.......,,,,.......##',
    '###.......,,.......###',
    '####......,,.....#####',
    '######....,,...#######',
    '######################',
  ],
  themes: {},
  biome: 'mire',
  habitats: ['swamp'],
  depth: 1,
  start: [[10, 6], [11, 6], [10, 7], [11, 7]],
  doors: [],
  monsters: [
    { type: 'goblin', x: 4, y: 4, band: 'west bank', awake: true },
    { type: 'ghoul', x: 3, y: 6, band: 'west bank', awake: true },
    { type: 'ghoul', x: 18, y: 4, band: 'east bank', awake: true },
    { type: 'goblin_hexer', x: 18, y: 6, band: 'east bank', awake: true },
  ],
  chests: [
    { x: 7, y: 1, gold: 45, items: ['draught'] },
    { x: 15, y: 1, gold: 60, bounty: true },
  ],
  furniture: [
    { type: 'crate_stack', x: 8, y: 6 },
    { type: 'crate_stack', x: 13, y: 7 },
    { type: 'brazier', x: 9, y: 8 },
  ],
  traps: [],
  // black water on both sides of the ford: slow going for whoever comes through it
  terrain: [
    { type: 'water', x: 4, y: 2, w: 5, h: 2 },
    { type: 'water', x: 13, y: 2, w: 5, h: 2 },
    { type: 'water', x: 4, y: 8, w: 4, h: 2 },
    { type: 'mud', x: 13, y: 8, w: 4, h: 2 },
  ],
  scenery: [
    { kind: 'giantcap', x: 18, y: 9, w: 2, h: 2 },
    { kind: 'giantcap', x: 1, y: 9, w: 2, h: 2 },
    { kind: 'giantcap', x: 11, y: 2 },
  ],
  objective: { kind: 'hold', rounds: 7 },
  wanderer: 'goblin',
  triggers: [
    { id: 'first', when: { kind: 'round', n: 3 }, spawn: [{ type: 'goblin', x: 1, y: 4 }, { type: 'hound', x: 1, y: 5 }], message: 'msg.open_lily_ford.first' },
    { id: 'second', when: { kind: 'round', n: 5 }, spawn: [{ type: 'ghoul', x: 20, y: 4 }, { type: 'orc', x: 20, y: 5 }], message: 'msg.open_lily_ford.second' },
  ],
  reward: 80,
};

/** Who lives by the three wells: not the people of the waste they look like. */
const WELL_FOLK: ReadonlyArray<[folk: FolkId, talk: string, name: LocaleText, title: LocaleText]> = [
  ['wellwarden', 'quest', text('Hanne Rill', 'Hanne Ruisselet'), text('Keeper of the third well', 'Gardienne du troisième puits')],
  ['caravaner', 'rumours', text('Orrin Slowfoot', 'Orrin Pas-lent'), text('Carrier', 'Convoyeur')],
  ['waterseller', 'greeting', text('Tansy Brim', 'Tanaisie Rasbord'), text('Pours the water', 'Verse l’eau')],
];

const chapter = (quest: QuestDef, i18n: ScenarioChapter['i18n']): ScenarioChapter => ({ quest, i18n });

export const LAND_TEMPLATES: readonly PlaceTemplate[] = [
  {
    label: 'Tide Pools',
    desc: 'A dark lighthouse, a hull on the sand, and the lamp’s glass to bring back',
    chapter: chapter(SHORE, words(
      text('The Low Lamp', 'La Lampe basse'),
      text('The lighthouse is whole, its door is open, and it does not shine. Somebody has taken the glass out of the lamp and has not gone far with it.', 'Le phare est entier, sa porte est ouverte, et il n’éclaire pas. Quelqu’un a sorti le verre de la lampe, et n’est pas allé bien loin avec.'),
      text('Find the glass of the lamp, and take it along the shore road.', 'Trouve le verre de la lampe, et emporte-le par le chemin du rivage.'),
      { relics: { lamp_glass: text('The Glass of the Lamp', 'Le Verre de la lampe') } }
    )),
  },
  {
    label: 'Reef Road',
    desc: 'Rocks with the sea between them: planks to cross by, or a ledge at low water',
    chapter: chapter(SKERRIES, words(
      text('The Reef Road', 'Le chemin des récifs'),
      text('It is a road for as long as the sea looks the other way. Planks lie over the deep place, wet and grey, and something on the far rock is watching who comes.', 'C’est un chemin tant que la mer regarde ailleurs. Des planches grises et mouillées passent au-dessus du creux, et sur le rocher d’en face, on regarde qui vient.'),
      text('Cross the rocks to the landing on the far side.', 'Traverse les rochers jusqu’au débarcadère, de l’autre côté.')
    )),
  },
  {
    label: 'Oasis',
    desc: 'Peaceful: three wells, clay houses, three villagers and a trader in the shade',
    chapter: settled(chapter(DUNES, words(
      text('Threewells', 'Troispuits'),
      text('One well is dry, one is salt, and the village is named after all three. People nod to you from the shade and do not get up.', 'Un puits est à sec, un autre est salé, et le village porte le nom des trois. Les gens te saluent depuis l’ombre, sans se lever.'),
      text('Walk up to people to talk. Leave whenever you like.', 'Approche-toi des gens pour leur parler. Pars quand tu veux.')
    )), WELL_FOLK, 'dunes'),
  },
  {
    label: 'Slot Canyon',
    desc: 'A narrow way through red rock, a longer one along a ledge, and a toll at the end',
    chapter: chapter(CANYON, words(
      text('The Slot', 'La Fente'),
      text('The walls lean so close that a cart loses its paint here. At the far end somebody has set up a toll, and nobody who paid it has come back to complain.', 'Les parois sont si proches que les charrettes y laissent leur peinture. À l’autre bout, quelqu’un a installé un péage, et personne n’est revenu s’en plaindre.'),
      text('Slay Redtoll, who holds the canyon.', 'Terrasse Rougepéage, qui tient le canyon.'),
      { bosses: { 'boss.redtoll': text('Redtoll', 'Rougepéage') } }
    )),
  },
  {
    label: 'White Field',
    desc: 'A house in the snow, a frozen pond, and somebody to bring out alive',
    chapter: chapter(TUNDRA, words(
      text('The White Field', 'Le Champ blanc'),
      text('Smoke goes up from a house where nobody should be living. The carter’s sledge stands before it, without the carter. Between you and the door there is a great deal of snow, and it has ears.', 'De la fumée monte d’une maison où plus personne ne devrait vivre. Le traîneau du charretier est devant la porte, sans le charretier. Entre toi et lui, il y a beaucoup de neige, et elle a des oreilles.'),
      text('Free the carter behind the house, and take the southern path out.', 'Libère le charretier derrière la maison, et repars par le sentier du sud.'),
      { messages: { 'msg.open_white_field.howl': text('Howls from where you came: the pack has found your tracks.', 'Des hurlements, là d’où tu viens\u202f: la meute a trouvé tes traces.') } }
    )),
  },
  {
    label: 'Crevasses',
    desc: 'Two rifts in blue ice, a bridge over each, and a ship that never sailed on',
    chapter: chapter(GLACIER, words(
      text('The Blue Rift', 'La Faille bleue'),
      text('The ice has opened twice since the last snow. Ropes and boards have been laid over both rifts by somebody who meant to come back this way, and whose boots you can see, a long way down.', 'La glace s’est ouverte deux fois depuis la dernière neige. Quelqu’un a jeté des cordes et des planches par-dessus les deux failles, en comptant revenir par là. Ses bottes se voient encore, tout au fond.'),
      text('Cross both rifts and reach the far side of the ice.', 'Franchis les deux failles, et gagne l’autre bord de la glace.')
    )),
  },
  {
    label: 'Stepped Grove',
    desc: 'Two old altars to seal among roots, with an idol between them',
    chapter: chapter(GREENDEEP, words(
      text('The Stepped Grove', 'Le Bosquet aux marches'),
      text('Somebody built stairs here before there were trees on them. Two stones hum among the roots, one above and one below, and the face in the middle listens to both.', 'Quelqu’un a bâti des marches ici, avant que des arbres ne poussent dessus. Deux pierres bourdonnent entre les racines, l’une en haut, l’autre en bas, et le visage du milieu les écoute.'),
      text('Seal the two stones.', 'Scelle les deux pierres.')
    )),
  },
  {
    label: 'Lily Ford',
    desc: 'Hold a dry crossing in black water until daylight',
    chapter: chapter(MIRE, words(
      text('The Lily Ford', 'Le Gué aux nénuphars'),
      text('It is the one dry place for a mile, and it is not a secret. The mushrooms give light enough to see the water move on both sides. It is better to stay until morning than to walk.', 'C’est le seul endroit sec à une lieue à la ronde, et tout le monde le sait. Les champignons éclairent juste assez pour voir l’eau bouger des deux côtés. Mieux vaut attendre le matin que marcher.'),
      text('Hold the ford until daylight.', 'Tiens le gué jusqu’au jour.'),
      {
        messages: {
          'msg.open_lily_ford.first': text('Splashes in the west: more of them, and in a hurry.', 'Des éclaboussures à l’ouest\u202f: il en vient d’autres, et ils sont pressés.'),
          'msg.open_lily_ford.second': text('The lights in the east go out one by one. Something large is wading in.', 'À l’est, les lueurs s’éteignent l’une après l’autre. Quelque chose de gros entre dans l’eau.'),
        },
      }
    )),
  },
];
