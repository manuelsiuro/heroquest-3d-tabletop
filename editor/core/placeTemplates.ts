// Ready starts under the open sky, one for each setting: a small board that plays as it is, to build on.
// Open ground is `.` (`,` where a path is trodden) and rock is trees, cliffs or broken houses, so there are
// no rooms: `band` groups the foes.

import type { FolkId } from '../../src/content/world/folk';
import type { QuestDef } from '../../src/engine/types';
import { applyDraft, setFolkName } from './talks';
import { TALK_TEMPLATES } from './talkTemplates';
import type { LocaleText, QuestLocalization, ScenarioChapter } from '../../src/scenario/pack';

const VILLAGE: QuestDef = {
  id: 'open_village',
  order: 0,
  peaceful: true,
  map: [
    '######################',
    '###....####...####...#',
    '##.....####...####...#',
    '#......####...####...#',
    '#.......,,.....,,....#',
    '#...,,,,,,,,,,,,,,...#',
    '####,,,,,,,,,,,,,,,..#',
    '####..,,,.....,,,###.#',
    '####..,,,.....,,,###.#',
    '#.....,,,......,,###.#',
    '#.....,,,.......,,,..#',
    '##.....,,,..........##',
    '###.....,,,.......####',
    '####..#..,,..#..######',
    '######################',
  ],
  themes: {},
  biome: 'village',
  start: [[8, 12], [9, 12], [8, 11], [9, 11]],
  exit: [9, 13],
  doors: [],
  monsters: [],
  chests: [],
  furniture: [
    { type: 'well', x: 11, y: 8 },
    { type: 'brazier', x: 9, y: 9 },
    { type: 'crate_stack', x: 13, y: 10 },
  ],
  traps: [],
  folk: [
    { id: 'innkeeper', x: 8, y: 4 },
    { id: 'reeve', x: 11, y: 6 },
    { id: 'shepherd', x: 3, y: 10 },
  ],
  traders: [{ trader: 'smith', x: 16, y: 4 }],
  scenery: [
    { kind: 'inn', x: 7, y: 1, w: 4, h: 3 },
    { kind: 'smithy', x: 14, y: 1, w: 4, h: 3 },
    { kind: 'cottage', x: 1, y: 6, w: 3, h: 3, face: 'E' },
    { kind: 'cottage', x: 17, y: 7, w: 3, h: 3, face: 'W' },
  ],
  objective: { kind: 'escape' },
  wanderer: 'goblin',
  reward: 0,
};

const FOREST: QuestDef = {
  id: 'open_forest_road',
  order: 1,
  map: [
    '############################',
    '######....###########...####',
    '####.......####..###.....###',
    '###...##....##....#......###',
    '#,,...###........,,,,,,..###',
    '#,,,,..##.....,,,,...,,,,,,#',
    '#,,,,,,,....,,,,..#....,,,,#',
    '#..,,,,,,,,,,,...###.....,,#',
    '##....,,,,,,.....####....###',
    '###........#...#..###...####',
    '####..###..##.......#..#####',
    '#####.####..####...#########',
    '############################',
  ],
  themes: {},
  biome: 'forest',
  habitats: ['warrens', 'orcholds'],
  start: [[1, 5], [1, 6], [2, 5], [2, 6]],
  exit: [26, 6],
  doors: [],
  monsters: [
    { type: 'goblin', x: 10, y: 5, band: 'lookouts' },
    { type: 'goblin', x: 11, y: 8, band: 'lookouts' },
    { type: 'hound', x: 12, y: 6, band: 'lookouts' },
    { type: 'orc', x: 19, y: 4, band: 'ambush' },
    { type: 'goblin', x: 20, y: 6, band: 'ambush' },
    { type: 'goblin', x: 22, y: 3, band: 'ambush' },
  ],
  chests: [
    { x: 7, y: 1, gold: 30, items: ['draught'], kind: 'pile' },
    { x: 17, y: 11, gold: 45, bounty: true },
  ],
  furniture: [{ type: 'crate_stack', x: 14, y: 8 }],
  traps: [{ x: 14, y: 5, type: 'pit' }],
  terrain: [
    { type: 'rubble', x: 8, y: 9, w: 2 },
    { type: 'water', x: 8, y: 3, w: 2 },
  ],
  scenery: [
    { kind: 'cart', x: 11, y: 9 },
    { kind: 'cairn', x: 6, y: 4 },
  ],
  objective: { kind: 'escape' },
  wanderer: 'goblin',
  triggers: [{ id: 'behind', when: { kind: 'round', n: 5 }, spawn: [{ type: 'hound', x: 1, y: 4 }, { type: 'hound', x: 2, y: 4 }], message: 'msg.open_forest.behind' }],
  reward: 60,
};

const PASS: QuestDef = {
  id: 'open_mountain_pass',
  order: 2,
  map: [
    '########################',
    '#####...####.....#######',
    '#####....###......#....#',
    '####.....,,,,,,........#',
    '#.......,,.....,,,,....#',
    '#.....,,,........,,,,,,#',
    '#..,,,,.......#...,,,,,#',
    '#,,,,......#####.......#',
    '#,,,.......#####......##',
    '#.........######.....###',
    '###...########...#######',
    '########################',
  ],
  themes: {},
  biome: 'peaks',
  habitats: ['wilds', 'giants', 'warrens'],
  depth: 1,
  start: [[1, 7], [2, 7], [1, 8], [2, 8]],
  exit: [22, 5],
  doors: [],
  monsters: [
    { type: 'orc', x: 6, y: 3, band: 'near side' },
    { type: 'goblin', x: 8, y: 5, band: 'near side' },
    { type: 'orc', x: 15, y: 3, band: 'far side' },
    { type: 'orc', x: 17, y: 5, band: 'far side' },
    { type: 'hound', x: 16, y: 6, band: 'far side' },
    { type: 'cultist', x: 19, y: 3, band: 'top' },
    { type: 'orc', x: 20, y: 7, band: 'top' },
  ],
  chests: [
    { x: 6, y: 1, gold: 40, items: ['draught'] },
    { x: 15, y: 1, gold: 60, kind: 'ornate', bounty: true },
  ],
  furniture: [{ type: 'brazier', x: 21, y: 3 }],
  traps: [{ x: 14, y: 4, type: 'spear' }],
  // a cleft across the road: a bridge the foes may cut, and a ledge of loose stone for whoever is late
  terrain: [
    { type: 'chasm', x: 11, y: 4, w: 2, h: 2 },
    { type: 'rubble', x: 11, y: 6, w: 2 },
  ],
  pieces: [{ type: 'bridge', x: 11, y: 3, tiles: [[11, 3], [12, 3]] }],
  scenery: [
    { kind: 'cairn', x: 11, y: 7 },
    { kind: 'menhir', x: 18, y: 2 },
  ],
  objective: { kind: 'escape' },
  wanderer: 'goblin',
  reward: 80,
};

const STREETS: QuestDef = {
  id: 'open_dead_streets',
  order: 3,
  map: [
    '########################',
    '####..,,..####..,,..####',
    '####..,,..####..,,..####',
    '#.....,,........,,.....#',
    '#,,,,,,,,,,,,,,,,,,,,,,#',
    '#,,,,,,,,,,,,,,,,,,,,,,#',
    '#.....,,........,,.....#',
    '####..,,..####..,,..####',
    '####..,,..####..,,..####',
    '####..,,..####..,,..####',
    '#.....,,........,,.....#',
    '#...,,,,,,,,,,,,,,,,...#',
    '#......................#',
    '########################',
  ],
  themes: {},
  biome: 'streets',
  habitats: ['crypts'],
  start: [[6, 1], [7, 1], [6, 2], [7, 2]],
  doors: [],
  monsters: [
    { id: 'warden', type: 'bone_knight', name: 'boss.warden', boss: true, x: 17, y: 11, body: 6 },
    { type: 'skeleton', x: 10, y: 5, band: 'upper street' },
    { type: 'skeleton', x: 12, y: 4, band: 'upper street' },
    { type: 'ghoul', x: 11, y: 6, band: 'upper street' },
    { type: 'ghoul', x: 7, y: 8, band: 'west lane' },
    { type: 'skeleton', x: 6, y: 9, band: 'west lane' },
    { type: 'bone_archer', x: 17, y: 8, band: 'east lane' },
    { type: 'skeleton', x: 16, y: 7, band: 'east lane' },
    { type: 'skeleton', x: 15, y: 11, fixed: true },
    { type: 'skeleton', x: 19, y: 12, fixed: true },
  ],
  chests: [
    { x: 1, y: 12, gold: 50, items: ['draught'] },
    { x: 22, y: 3, gold: 60, kind: 'trapped', trap: 1, bounty: true },
  ],
  furniture: [
    { type: 'crate_stack', x: 3, y: 5 },
    { type: 'rubble', x: 13, y: 5 },
    { type: 'well', x: 11, y: 12 },
    { type: 'brazier', x: 8, y: 3 },
    { type: 'brazier', x: 21, y: 10 },
  ],
  traps: [{ x: 6, y: 7, type: 'pit' }],
  terrain: [
    { type: 'rubble', x: 8, y: 8, w: 2 },
    { type: 'rubble', x: 18, y: 6, w: 2 },
  ],
  scenery: [
    { kind: 'cart', x: 10, y: 2 },
    { kind: 'cairn', x: 13, y: 7 },
  ],
  objective: { kind: 'slay', target: 'warden' },
  wanderer: 'skeleton',
  reward: 90,
};

const text = (en: string, fr: string): LocaleText => ({ en, fr });
const words = (title: LocaleText, brief: LocaleText, goal: LocaleText, more: Partial<QuestLocalization> = {}): QuestLocalization => ({ title, brief, goal, bosses: {}, relics: {}, messages: {}, ...more });

/** The chapter with somebody's conversation, one of the ready ones. */
const saying = (c: ScenarioChapter, folk: FolkId, template: string) => applyDraft(c, folk, TALK_TEMPLATES.find((t) => t.id === template)!.make(folk), 'replace');

/** Who lives in the village: not the people of the vale they look like. */
const VILLAGERS: ReadonlyArray<[folk: FolkId, talk: string, name: LocaleText, title: LocaleText]> = [
  ['innkeeper', 'rumours', text('Bertha Loam', 'Berthe Limon'), text('Keeper of the Three Chimneys', 'Aubergiste des Trois Cheminées')],
  ['reeve', 'quest', text('Maud Sallow', 'Maud Saulaie'), text('Reeve of Willowford', 'Baillive du Gué-aux-Saules')],
  ['shepherd', 'greeting', text('Tam Reed', 'Tam Roseau'), text('Shepherd', 'Berger')],
];

export interface PlaceTemplate {
  label: string;
  desc: string;
  chapter: ScenarioChapter;
}

export const PLACE_TEMPLATES: readonly PlaceTemplate[] = [
  {
    label: 'Village',
    desc: 'Peaceful: an inn, a smithy, three villagers and a trader',
    chapter: VILLAGERS.reduce((c, [folk, talk, name, title]) => setFolkName(setFolkName(saying(c, folk, talk), folk, 'name', name), folk, 'title', title), {
      quest: VILLAGE,
      i18n: words(
        text('Willowford', 'Le Gué-aux-Saules'),
        text('Smoke from three chimneys, a dog asleep in the road. Nobody here has drawn a blade in years, and they would like to keep it so.', 'De la fumée à trois cheminées, un chien endormi sur le chemin. Personne ici n’a tiré l’épée depuis des années, et l’on voudrait que cela dure.'),
        text('Walk up to people to talk. Leave whenever you like.', 'Approche-toi des gens pour leur parler. Pars quand tu veux.')
      ),
    } as ScenarioChapter),
  },
  {
    label: 'Forest Road',
    desc: 'Two bands wait along a trodden path; more come from behind',
    chapter: {
      quest: FOREST,
      i18n: words(
        text('The Hollow Road', 'Le chemin creux'),
        text('The trees lean in until the sky is a strip. A cart stands across the ditch, and the birds have stopped.', 'Les arbres se penchent jusqu’à ne laisser qu’une bande de ciel. Une charrette barre le fossé, et les oiseaux se sont tus.'),
        text('Get to the far end of the road.', 'Atteins l’autre bout du chemin.'),
        { messages: { 'msg.open_forest.behind': text('Howls behind you: something has found your tracks.', 'Des hurlements derrière vous\u202f: quelque chose a trouvé votre trace.') } }
      ),
    },
  },
  {
    label: 'Mountain Pass',
    desc: 'A cleft, a rope bridge and a ledge of loose stone',
    chapter: {
      quest: PASS,
      i18n: words(
        text('The Broken Stair', 'L’Escalier rompu'),
        text('The road climbs to a cleft and goes on beyond it. The bridge holds, if nobody takes an axe to it.', 'La route monte jusqu’à une faille et reprend au-delà. Le pont tient bon, si personne n’y met la hache.'),
        text('Cross the cleft and reach the far side of the pass.', 'Franchis la faille et gagne l’autre côté du col.')
      ),
    },
  },
  {
    label: 'Dead Streets',
    desc: 'Crossroads in a dead city, and the one who still walks its watch',
    chapter: {
      quest: STREETS,
      i18n: words(
        text('The Last Watch', 'La dernière ronde'),
        text('Doors hang open on empty rooms. Somewhere ahead, slow and even, a pair of boots is still doing its round.', 'Les portes bâillent sur des pièces vides. Quelque part devant, lente et régulière, une paire de bottes fait encore sa ronde.'),
        text('Slay the Warden of the Watch.', 'Terrasse le Gardien de la ronde.'),
        { bosses: { 'boss.warden': text('Warden of the Watch', 'Gardien de la ronde') } }
      ),
    },
  },
];
