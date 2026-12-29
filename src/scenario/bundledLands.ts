// The bundled scenarios of the four lands beyond Harrow Vale, one each, under the open sky (the rest: ./bundled.ts).

import type { ScenarioPack } from './pack';

const BASE_TS = 1766990000000;
const AUTHOR = 'Ashen Vaults Studio';

export const LAND_SCENARIOS: readonly ScenarioPack[] = [
  // =========================================================================
  // The Crew Roll — skerries · order 2 · retrieve crew_roll
  // =========================================================================
  {
    version: 1,
    id: 'pack_crew_roll',
    title: { en: 'The Crew Roll', fr: 'Le Rôle d’équipage' },
    author: AUTHOR,
    description: {
      en: 'Rocks with the sea between them, one bridge of planks, a bell that the dead still answer, and the list of a crew that was never written off.',
      fr: 'Des rochers que la mer sépare, un seul pont de planches, une cloche à laquelle les morts répondent encore, et la liste d’un équipage que personne n’a rayé.',
    },
    partyPreset: 'chapter',
    updatedAt: BASE_TS,
    chapters: [
      {
        quest: {
          id: 'sv_crew_roll',
          order: 2,
          biome: 'skerries',
          habitats: ['crypts', 'shoals'],
          depth: 1,
          map: [
            //01234567890123456789012345678
            '##############################', // 0
            '######......####....##########', // 1
            '####.........##......#####..##', // 2
            '###...........#.......###...##', // 3
            '#,,....,,,,,,,,,,......#....##', // 4
            '#,,,,,,,,,,,,,,,,,,,,,,,,,..##', // 5
            '##.......,,.....#...,,,,,,,,.#', // 6
            '###......,,....###.....,,,..##', // 7
            '####.....,,...#####....,,..###', // 8
            '####.....,,,...####...,,...###', // 9
            '###.......,,,,,..##..,,,....##', // 10
            '###.........,,,,,,,,,,......##', // 11
            '####......#...,,,,,,......####', // 12
            '######...####.........########', // 13
            '###############....###########', // 14
            '##############################', // 15
          ],
          themes: {},
          start: [[1, 4], [2, 4], [1, 5], [2, 5]],
          exit: [28, 6],
          doors: [],
          monsters: [
            { type: 'skeleton', x: 8, y: 3, band: 'landing' },
            { type: 'ghoul', x: 6, y: 8, band: 'landing' },
            { type: 'skeleton', x: 7, y: 10, band: 'landing' },
            { type: 'bone_archer', x: 16, y: 4, band: 'lamp rock' },
            { type: 'skeleton', x: 18, y: 6, band: 'lamp rock' },
            { type: 'ghoul', x: 15, y: 3, band: 'lamp rock' },
            { type: 'ghoul', x: 16, y: 12, band: 'low road' },
            { type: 'skeleton', x: 19, y: 11, band: 'low road' },
            { type: 'bone_archer', x: 20, y: 13, band: 'low road' },
            { type: 'bone_knight', x: 26, y: 3, fixed: true },
            { type: 'barrowguard_wight', x: 25, y: 7, fixed: true },
          ],
          chests: [
            { x: 27, y: 2, gold: 50, relic: 'crew_roll' },
            { x: 7, y: 1, gold: 60, items: ['draught'] },
            { x: 17, y: 14, gold: 60, bounty: true },
          ],
          furniture: [
            { type: 'brazier', x: 19, y: 2 },
            { type: 'brazier', x: 27, y: 10 },
            { type: 'crate_stack', x: 5, y: 2 },
          ],
          traps: [
            { x: 14, y: 5, type: 'spear' },
            { x: 22, y: 10, type: 'net' },
          ],
          // the sea runs through from north to south: the planks are quick, the ledge is safe
          terrain: [
            { type: 'chasm', x: 12, y: 2 },
            { type: 'chasm', x: 12, y: 3, w: 2, h: 2 },
            { type: 'chasm', x: 12, y: 6, w: 2, h: 5 },
            { type: 'rubble', x: 12, y: 11, w: 2 },
            { type: 'chasm', x: 12, y: 12, w: 2 },
            { type: 'chasm', x: 13, y: 13 },
            { type: 'water', x: 4, y: 9, w: 3 },
            { type: 'water', x: 23, y: 11, w: 3 },
          ],
          pieces: [
            { type: 'bridge', x: 12, y: 5, tiles: [[12, 5], [13, 5]] },
            { type: 'bell_rope', x: 17, y: 3 },
          ],
          scenery: [
            { kind: 'lighthouse', x: 15, y: 7, w: 3, h: 3 },
            { kind: 'hull', x: 9, y: 13, w: 4, h: 2 },
            { kind: 'netrack', x: 22, y: 1, w: 2, h: 2 },
            { kind: 'cairn', x: 14, y: 3 },
          ],
          objective: { kind: 'retrieve', relic: 'crew_roll' },
          wanderer: 'skeleton',
          triggers: [
            { id: 'watch', when: { kind: 'round', n: 7 }, spawn: [{ type: 'skeleton', x: 1, y: 4 }, { type: 'skeleton', x: 1, y: 5 }], message: 'msg.sv_crew_roll.watch' },
          ],
          prize: 'random',
          reward: 160,
        },
        i18n: {
          title: { en: 'The Crew Roll', fr: 'Le Rôle d’équipage' },
          brief: {
            en: 'The Merry Anne went down with thirty hands, and the owner says that it was twenty-nine. A widow in the harbour wants to see the list. It lies in the mate’s chest, out where the hull broke, and the crew still stands its watches.',
            fr: 'La Joyeuse Anne a coulé avec trente hommes, et l’armateur dit qu’ils étaient vingt-neuf. Une veuve, au port, voudrait voir la liste. Elle est dans le coffre du second, là où la coque s’est brisée, et l’équipage y prend encore son quart.',
          },
          goal: {
            en: 'Find the crew roll, and bring it over the rocks to the eastern landing.',
            fr: 'Trouve le rôle d’équipage, et rapporte-le par les rochers jusqu’au débarcadère de l’est.',
          },
          bosses: {},
          relics: { crew_roll: { en: 'The Roll of the Merry Anne', fr: 'Le Rôle de la Joyeuse Anne' } },
          messages: {
            'msg.sv_crew_roll.watch': { en: 'Eight bells, somewhere under the water. The next watch comes up behind you.', fr: 'Huit coups de cloche, quelque part sous l’eau. La relève remonte derrière toi.' },
          },
        },
        notes: 'Order 2 · Open air: the skerries. A plank bridge that foes may cut, a ledge that they cannot, and a bell rope that stops the undead for a turn.',
      },
    ],
  },

  // =========================================================================
  // The Water Thief — canyon · order 4 · slay water_thief
  // =========================================================================
  {
    version: 1,
    id: 'pack_water_thief',
    title: { en: 'The Water Thief', fr: 'Le Voleur d’eau' },
    author: AUTHOR,
    description: {
      en: 'Two ways round a clay house in a red canyon, a peddler in the shade, and somebody at the end who drinks alone.',
      fr: 'Deux chemins autour d’une maison d’argile dans un canyon rouge, un colporteur à l’ombre, et tout au bout, quelqu’un qui boit seul.',
    },
    partyPreset: 'chapter',
    updatedAt: BASE_TS + 1,
    chapters: [
      {
        quest: {
          id: 'sv_water_thief',
          order: 4,
          biome: 'canyon',
          habitats: ['wilds', 'warrens', 'serpents'],
          depth: 1,
          map: [
            //012345678901234567890123456
            '############################', // 0
            '#####.....#####....#########', // 1
            '###........###......####..##', // 2
            '##..........##.......##...##', // 3
            '#,,....,,,...#,,,,....#...##', // 4
            '#,,,,,,,,,,,,,,,,,,,,,,,..##', // 5
            '#,,,...,,....##....,,,,,..##', // 6
            '##.....,,...####.....,,...##', // 7
            '###....,,..######....,,..###', // 8
            '####...,,.#######...,,...###', // 9
            '####..,,,..#####....,,..####', // 10
            '###...,,,,,,.##...,,,,..####', // 11
            '##.....,,,,,,,,,,,,,.....###', // 12
            '###......,,,,,,,,,......####', // 13
            '#####......####......#######', // 14
            '#######..########..#########', // 15
            '############################', // 16
          ],
          themes: {},
          start: [[1, 4], [2, 4], [1, 5], [2, 5]],
          doors: [],
          monsters: [
            { id: 'water_thief', type: 'scimitar_naga', name: 'boss.water_thief', boss: true, x: 24, y: 3, body: 12, phase2At: 6, phase2Summon: ['dusk_jackal', 'dusk_jackal'] },
            { type: 'orc', x: 24, y: 5, fixed: true },
            { type: 'hound', x: 9, y: 3, band: 'north way' },
            { type: 'orc', x: 11, y: 5, band: 'north way' },
            { type: 'goblin', x: 8, y: 2, band: 'north way' },
            { type: 'goblin', x: 8, y: 11, band: 'south way' },
            { type: 'hound', x: 7, y: 13, band: 'south way' },
            { type: 'bone_archer', x: 12, y: 12, band: 'south way' },
            { type: 'orc', x: 17, y: 3, band: 'house' },
            { type: 'goblin_hexer', x: 16, y: 2, band: 'house' },
            { type: 'orc', x: 19, y: 10, band: 'east ledge' },
            { type: 'cultist', x: 21, y: 8, band: 'east ledge' },
          ],
          chests: [
            { x: 6, y: 1, gold: 60, items: ['draught'] },
            { x: 18, y: 15, gold: 70, bounty: true },
            { x: 25, y: 2, gold: 110, kind: 'ornate', items: ['draught'] },
          ],
          furniture: [
            { type: 'brazier', x: 20, y: 4 },
            { type: 'brazier', x: 11, y: 11 },
            { type: 'crate_stack', x: 23, y: 7 },
            { type: 'well', x: 9, y: 7 },
          ],
          traps: [
            { x: 14, y: 5, type: 'boulder' },
            { x: 17, y: 12, type: 'pit' },
          ],
          terrain: [
            { type: 'chasm', x: 16, y: 14, w: 2 },
            { type: 'rubble', x: 9, y: 8, w: 2 },
            { type: 'rubble', x: 20, y: 7 },
          ],
          pieces: [
            { type: 'spring', x: 6, y: 14 },
            { type: 'grindstone', x: 19, y: 2 },
          ],
          traders: [{ trader: 'peddler', x: 8, y: 15 }],
          scenery: [
            { kind: 'claybrick', x: 12, y: 7, w: 4, h: 3 },
            { kind: 'awning', x: 11, y: 14, w: 2, h: 2, face: 'N' },
            { kind: 'obelisk', x: 13, y: 4 },
            { kind: 'mirror', x: 10, y: 1 },
          ],
          objective: { kind: 'slay', target: 'water_thief' },
          wanderer: 'dusk_jackal',
          prize: 'random',
          reward: 220,
        },
        i18n: {
          title: { en: 'The Water Thief', fr: 'Le Voleur d’eau' },
          brief: {
            en: 'The river used to come out of this canyon. Now a jar comes out, once a day, with a price on it. The village has paid for a year, and has now paid you instead, with what was left.',
            fr: 'Autrefois, une rivière sortait de ce canyon. Il n’en sort plus qu’une jarre par jour, avec un prix dessus. Le village a payé pendant un an. À présent c’est toi qu’il paie, avec ce qui restait.',
          },
          goal: { en: 'Slay the Water Thief at the head of the canyon.', fr: 'Terrasse le Voleur d’eau, tout au fond du canyon.' },
          bosses: { 'boss.water_thief': { en: 'The Water Thief', fr: 'Le Voleur d’eau' } },
          relics: {},
          messages: {},
          line: { en: 'You are thirsty. I can hear it. Everybody who comes here agrees with me in the end.', fr: 'Tu as soif. Je l’entends d’ici. Tous ceux qui viennent finissent par être de mon avis.' },
        },
        notes: 'Order 4 · Open air: a canyon with two ways round, a grindstone behind the guards, a spring, a peddler, and a boss who calls for help.',
      },
    ],
  },

  // =========================================================================
  // The Long Watch — glacier · order 5 · hold 9 rounds
  // =========================================================================
  {
    version: 1,
    id: 'pack_long_watch',
    title: { en: 'The Long Watch', fr: 'La Longue Veille' },
    author: AUTHOR,
    description: {
      en: 'A beacon on the ice has to burn until the sledges are home. A ballista, a gong, two crevasses, and foes from three sides.',
      fr: 'Un feu sur la glace doit brûler jusqu’au retour des traîneaux. Une baliste, un gong, deux crevasses, et des ennemis de trois côtés.',
    },
    partyPreset: 'chapter',
    updatedAt: BASE_TS + 2,
    chapters: [
      {
        quest: {
          id: 'sv_long_watch',
          order: 5,
          biome: 'glacier',
          habitats: ['lair', 'giants', 'crypts'],
          depth: 1,
          map: [
            //012345678901234567890123456
            '############################', // 0
            '######....######....########', // 1
            '####.......###.......#######', // 2
            '###........................#', // 3
            '##.........,,,,.........####', // 4
            '##.......,,....,,.........##', // 5
            '#,,,,,,,,,......,,,,,,,,,,,#', // 6
            '#,,,,,,,,,.##...,,,,,,,,,,,#', // 7
            '##.......,.##...,........###', // 8
            '##.......,,....,,.......####', // 9
            '###........,,,,........#####', // 10
            '####........,,.........#####', // 11
            '#####.......,,......########', // 12
            '#######.....,,...###########', // 13
            '############################', // 14
          ],
          themes: {},
          start: [[13, 7], [14, 7], [13, 8], [14, 8]],
          doors: [],
          monsters: [
            { type: 'hound', x: 4, y: 6, band: 'west', awake: true },
            { type: 'skeleton', x: 5, y: 5, band: 'west', awake: true },
            { type: 'orc', x: 3, y: 7, band: 'west', awake: true },
            { type: 'orc', x: 7, y: 2, band: 'north', awake: true },
            { type: 'skeleton', x: 17, y: 2, band: 'north', awake: true },
            { type: 'orc_crusher', x: 14, y: 3, band: 'north', awake: true },
            { type: 'hound', x: 23, y: 6, band: 'east', awake: true },
            { type: 'orc', x: 22, y: 7, band: 'east', awake: true },
            { type: 'skeleton', x: 24, y: 7, band: 'east', awake: true },
          ],
          chests: [
            { x: 8, y: 1, gold: 60, items: ['draught'] },
            { x: 17, y: 1, gold: 70, bounty: true },
            { x: 8, y: 13, gold: 60, items: ['draught'] },
          ],
          furniture: [
            { type: 'brazier', x: 10, y: 8 },
            { type: 'brazier', x: 15, y: 9 },
            { type: 'crate_stack', x: 9, y: 5 },
            { type: 'crate_stack', x: 17, y: 5 },
            { type: 'crate_stack', x: 11, y: 11 },
          ],
          traps: [],
          terrain: [
            { type: 'chasm', x: 6, y: 8, w: 2, h: 3 },
            { type: 'chasm', x: 19, y: 8, w: 2, h: 3 },
            { type: 'ice', x: 19, y: 3, w: 4, h: 2 },
            { type: 'ice', x: 5, y: 3, w: 3 },
          ],
          pieces: [
            { type: 'ballista', x: 15, y: 7 },
            { type: 'gong', x: 12, y: 9 },
          ],
          scenery: [
            { kind: 'beacon', x: 11, y: 7, w: 2, h: 2 },
            { kind: 'frozenship', x: 21, y: 12, w: 5, h: 2 },
            { kind: 'icehut', x: 22, y: 1, w: 2, h: 2 },
            { kind: 'cairn', x: 12, y: 2 },
          ],
          objective: { kind: 'hold', rounds: 9 },
          wanderer: 'hound',
          triggers: [
            { id: 'south', when: { kind: 'round', n: 3 }, spawn: [{ type: 'skeleton', x: 12, y: 13 }, { type: 'bone_archer', x: 13, y: 13 }, { type: 'orc', x: 14, y: 13 }], message: 'msg.sv_long_watch.south' },
            { id: 'west', when: { kind: 'round', n: 5 }, spawn: [{ type: 'orc_crusher', x: 1, y: 6 }, { type: 'orc', x: 1, y: 7 }, { type: 'hound', x: 2, y: 6 }], message: 'msg.sv_long_watch.west' },
            { id: 'east', when: { kind: 'round', n: 7 }, spawn: [{ type: 'orc_crusher', x: 26, y: 6 }, { type: 'orc', x: 26, y: 7 }, { type: 'hound', x: 25, y: 6 }], message: 'msg.sv_long_watch.east' },
          ],
          prize: 'random',
          reward: 220,
        },
        i18n: {
          title: { en: 'The Long Watch', fr: 'La Longue Veille' },
          brief: {
            en: 'Seven sledges are out on the ice, and the beacon is all they have to steer by. The keeper has a broken leg and an opinion about everything. You have the wood, a gong to strike, and a ballista that he calls his daughter.',
            fr: 'Sept traîneaux sont encore sur la glace, et ils n’ont que ce feu pour se guider. Le gardien a la jambe cassée et un avis sur tout. Toi, tu as le bois, un gong à frapper, et une baliste qu’il appelle sa fille.',
          },
          goal: { en: 'Keep the beacon burning until the sledges are home.', fr: 'Garde le feu allumé jusqu’au retour des traîneaux.' },
          bosses: {},
          relics: {},
          messages: {
            'msg.sv_long_watch.south': { en: 'Something climbs out of the ice to the south, and it is not a sledge.', fr: 'Quelque chose sort de la glace, au sud, et ce n’est pas un traîneau.' },
            'msg.sv_long_watch.west': { en: 'Torches in the west, low and fast. Sledge drivers do not run.', fr: 'Des torches à l’ouest, basses et rapides. Les meneurs de traîneaux ne courent pas.' },
            'msg.sv_long_watch.east': { en: 'The first bells ring far off in the east. So does an axe, much closer.', fr: 'Les premiers grelots tintent, loin à l’est. Une hache aussi, beaucoup plus près.' },
          },
        },
        notes: 'Order 5 · Open air: hold out on a glacier. A ballista and a gong to use at the right moment, crates and crevasses that narrow the ways in.',
      },
    ],
  },

  // =========================================================================
  // The Moth Counter — greendeep · order 3 · rescue
  // =========================================================================
  {
    version: 1,
    id: 'pack_moth_counter',
    title: { en: 'The Moth Counter', fr: 'La Compteuse de papillons' },
    author: AUTHOR,
    description: {
      en: 'Somebody went into the great wood to count its moths and lost count. In by the north, out by the south, and webs between.',
      fr: 'Quelqu’un est entré dans la grande forêt pour en compter les papillons, et s’est perdu dans ses comptes. On entre par le nord, on sort par le sud, et il y a des toiles entre les deux.',
    },
    partyPreset: 'chapter',
    updatedAt: BASE_TS + 3,
    chapters: [
      {
        quest: {
          id: 'sv_moth_counter',
          order: 3,
          biome: 'greendeep',
          habitats: ['warrens', 'webs', 'wilds'],
          depth: 1,
          map: [
            //012345678901234567890123456
            '############################', // 0
            '####......#####......#######', // 1
            '###........###........######', // 2
            '##..........#..........#####', // 3
            '#,,,......,,,,,.........####', // 4
            '#,,,,,,,,,,...,,,,......####', // 5
            '##...,,......##.,,,,....####', // 6
            '###..,,.....####..,,,....###', // 7
            '###..,,,...#####...,,,....##', // 8
            '####..,,,..#####....,,,...##', // 9
            '####...,,,...###...,,,....##', // 10
            '###.....,,,,......,,,....###', // 11
            '####......,,,,,,,,,,....####', // 12
            '######......####.......#####', // 13
            '########..#########..#######', // 14
            '############################', // 15
          ],
          themes: {},
          start: [[1, 4], [2, 4], [1, 5], [2, 5]],
          exit: [20, 14],
          doors: [],
          monsters: [
            { type: 'hound', x: 8, y: 3, band: 'near trees' },
            { type: 'goblin', x: 9, y: 6, band: 'near trees' },
            { type: 'goblin_hexer', x: 7, y: 2, band: 'near trees' },
            { type: 'cultist', x: 17, y: 3, band: 'moth meadow' },
            { type: 'orc', x: 19, y: 4, band: 'moth meadow' },
            { type: 'orc', x: 18, y: 2, fixed: true },
            { type: 'orc', x: 9, y: 11, band: 'low trees' },
            { type: 'hound', x: 8, y: 9, band: 'low trees' },
            { type: 'goblin', x: 6, y: 12, band: 'low trees' },
            { type: 'orc_crusher', x: 20, y: 12, band: 'way out' },
            { type: 'goblin', x: 22, y: 10, band: 'way out' },
            { type: 'hound', x: 21, y: 8, band: 'way out' },
          ],
          chests: [
            { x: 6, y: 1, gold: 50, items: ['draught'] },
            { x: 22, y: 13, gold: 60, bounty: true },
            { x: 8, y: 14, gold: 60, valuables: ['coin_purse'] },
          ],
          furniture: [
            { type: 'brazier', x: 21, y: 4 },
            { type: 'brazier', x: 11, y: 12 },
          ],
          traps: [
            { x: 12, y: 4, type: 'net' },
            { x: 19, y: 9, type: 'pit' },
          ],
          terrain: [
            { type: 'grass', x: 15, y: 3, w: 2, h: 2 },
            { type: 'grass', x: 4, y: 2, w: 2, h: 2 },
            { type: 'web', x: 14, y: 11, w: 3 },
            { type: 'web', x: 17, y: 7 },
            { type: 'water', x: 4, y: 10, w: 3 },
            { type: 'brambles', x: 10, y: 7, w: 2 },
          ],
          pieces: [
            { type: 'mana_crystal', x: 9, y: 14 },
            { type: 'spring', x: 24, y: 8 },
          ],
          scenery: [
            { kind: 'treehouse', x: 12, y: 7, w: 3, h: 3 },
            { kind: 'idol', x: 11, y: 1, w: 2, h: 2 },
            { kind: 'giantcap', x: 12, y: 13, w: 2, h: 2 },
            { kind: 'giantcap', x: 13, y: 6 },
            { kind: 'roothouse', x: 23, y: 1, w: 4, h: 3, face: 'W' },
          ],
          companion: { x: 19, y: 1 },
          objective: { kind: 'rescue' },
          wanderer: 'hound',
          triggers: [
            { id: 'dark', when: { kind: 'round', n: 8 }, spawn: [{ type: 'hound', x: 1, y: 5 }, { type: 'goblin', x: 1, y: 4 }], message: 'msg.sv_moth_counter.dark' },
          ],
          prize: 'random',
          reward: 180,
        },
        i18n: {
          title: { en: 'The Moth Counter', fr: 'La Compteuse de papillons' },
          brief: {
            en: 'She has counted the moths of this wood every summer for thirty years. This year a note came back without her: “More than usual. Something is feeding them.” She ran out of paper after that, or of time.',
            fr: 'Elle compte les papillons de cette forêt chaque été depuis trente ans. Cette année, un billet est revenu sans elle\u202f: «\u202fPlus que d’habitude. Quelque chose les nourrit.\u202f» Ensuite, le papier lui a manqué, ou le temps.',
          },
          goal: { en: 'Free the moth counter, and take her out by the southern roots.', fr: 'Libère la compteuse, et fais-la sortir par les racines du sud.' },
          bosses: {},
          relics: {},
          messages: {
            'msg.sv_moth_counter.dark': { en: 'The mushrooms behind you go dark, one after the other, and the dark is coming your way.', fr: 'Dans ton dos, les champignons s’éteignent l’un après l’autre, et cela se rapproche.' },
          },
        },
        notes: 'Order 3 · Open air: the great wood. Webs and brambles that fire clears, a glowing crystal for the casters, and two ways to the south.',
      },
    ],
  },
];
