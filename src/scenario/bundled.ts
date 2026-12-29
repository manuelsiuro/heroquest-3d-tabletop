// The handcrafted, balanced scenario packs that come with the game: ten here, across the ten settings under ground,
// and one for each land beyond Harrow Vale in ./bundledLands.ts.
// Auto-seeded into the Level Editor Scenario Library under `asheneditor.*`.

import { LAND_SCENARIOS } from './bundledLands';
import type { ScenarioPack } from './pack';

const BASE_TS = 1766190000000;

export const BUNDLED_SCENARIOS: readonly ScenarioPack[] = [
  // =========================================================================
  // 1. Watchfire Gate — gate · order 0 · escape · fresh
  // =========================================================================
  {
    version: 1,
    id: 'pack_watchfire_gate',
    title: { en: 'Watchfire Gate', fr: 'La Porte du Guet' },
    author: 'Ashen Vaults Studio',
    description: {
      en: 'An introductory breach through a goblin-held gatehouse featuring a lever-driven portcullis, powder barrel, and secret flank.',
      fr: 'Une première percée dans une barbacane tenue par les gobelins, avec herse à levier, tonneau de poudre et passage secret.',
    },
    partyPreset: 'fresh',
    updatedAt: BASE_TS,
    chapters: [
      {
        quest: {
          id: 'sv_watchfire_gate',
          order: 0,
          biome: 'gate',
          habitats: ['warrens', 'orcholds'],
          map: [
            //0123456789012345678901
            '######################', // 0
            '#AAAA#####BBBB###CCCC#', // 1
            '#AAAA.....BBBB...CCCC#', // 2
            '#AAAA#...#BBBB#.#CCCC#', // 3
            '#AAAA#...######.#CCCC#', // 4
            '#AAAA#...#DDDD#.#CCCC#', // 5
            '######....DDDD#.#CCCC#', // 6
            '#EEEE#...#DDDD#.#CCCC#', // 7
            '#EEEE.....DDDD...CCCC#', // 8
            '#EEEE#...######.#CCCC#', // 9
            '######################', // 10
          ],
          themes: { A: 'hall', B: 'cell', C: 'crypt', D: 'hall', E: 'library' },
          start: [[2, 2], [3, 2], [2, 3], [3, 3]],
          exit: [19, 2],
          doors: [
            { x: 4, y: 2, d: 'E' },                     // d1: A -> hall
            { x: 9, y: 2, d: 'E' },                     // d2: hall -> B
            { x: 13, y: 2, d: 'E', portcullis: true },  // d3: B -> hall (portcullis)
            { x: 16, y: 2, d: 'E' },                    // d4: hall -> C
            { x: 9, y: 6, d: 'E', secret: true, hint: 'cracks' }, // d5: hall -> D (secret)
            { x: 13, y: 8, d: 'E' },                    // d6: D -> hall
            { x: 4, y: 8, d: 'E' },                     // d7: E -> hall
            { x: 16, y: 8, d: 'E' },                    // d8: hall -> C (south)
          ],
          monsters: [
            { type: 'goblin', x: 7, y: 2 },
            { type: 'mudcreek_goblin', x: 11, y: 2, fixed: true },
            { type: 'mudcreek_goblin', x: 12, y: 3, fixed: true },
            { type: 'skeleton', x: 18, y: 5 },
            { type: 'goblin', x: 18, y: 8 },
            { type: 'quickgrin_cutpurse', x: 19, y: 6, fixed: true },
          ],
          chests: [
            { x: 1, y: 8, gold: 45, items: ['draught'] },
            { x: 11, y: 5, gold: 50, items: ['draught'] },
            { x: 20, y: 9, gold: 60, valuables: ['coin_purse'], finds: ['levy_spear'] },
          ],
          furniture: [
            { type: 'brazier', x: 1, y: 1 },
            { type: 'table', x: 10, y: 1, w: 2 },
            { type: 'bookcase', x: 1, y: 7, w: 2 },
            { type: 'brazier', x: 17, y: 1 },
            { type: 'crate_stack', x: 10, y: 7 },
          ],
          traps: [{ x: 7, y: 5, type: 'spear' }],
          pieces: [
            { type: 'lever', x: 12, y: 1, door: 'd3' },
            { type: 'barrel', x: 18, y: 6 },
          ],
          objective: { kind: 'escape' },
          wanderer: 'mudcreek_goblin',
          prize: 'driftreef_rune',
          reward: 110,
        },
        i18n: {
          title: { en: 'Watchfire Gate', fr: 'La Porte du Guet' },
          brief: {
            en: 'Goblin scouts have seized the outer gatehouse, and Tikka Quickgrin is already counting the garrison’s silver. Pull the guardroom lever to lift the iron portcullis and reach the eastern stair.',
            fr: 'Des éclaireurs gobelins ont pris la barbacane, et Tikka Vif-sourire compte déjà l’argent de la garnison. Actionne le levier du corps de garde pour lever la herse et rejoindre l’escalier oriental.',
          },
          goal: {
            en: 'Raise the portcullis and reach the exit stair.',
            fr: 'Lève la herse et atteins l’escalier de sortie.',
          },
          bosses: {},
          relics: {},
          messages: {},
        },
        notes: 'Order 0 · Fresh party · Teaches levers, portcullis, barrels, and secret cracks.',
      },
    ],
  },

  // =========================================================================
  // 2. The Ossuary Choir — catacomb · order 1 · retrieve ossuary_bell
  // =========================================================================
  {
    version: 1,
    id: 'pack_ossuary_choir',
    title: { en: 'The Ossuary Choir', fr: 'Le Chœur des Ossements' },
    author: 'Ashen Vaults Studio',
    description: {
      en: 'A symmetrical catacomb cloister where a barrow wight guards the iron key to the central reliquary bell.',
      fr: 'Un cloître de catacombes où un spectre des tertres détient la clé de fer ouvrant le reliquaire central.',
    },
    partyPreset: 'chapter',
    updatedAt: BASE_TS + 1,
    chapters: [
      {
        quest: {
          id: 'sv_ossuary_choir',
          order: 1,
          biome: 'catacomb',
          habitats: ['crypts', 'webs'],
          map: [
            //0123456789012345678901
            '######################', // 0
            '#AAAA#BBBBBBBBBB#CCCC#', // 1
            '#AAAA.BBBBBBBBBB.CCCC#', // 2
            '#AAAA.BBBBBBBBBB.CCCC#', // 3
            '#AAAA............CCCC#', // 4
            '#AAAA#...DDDD...#CCCC#', // 5
            '#AAAA#...DDDD...#CCCC#', // 6
            '#AAAA#...DDDD...#CCCC#', // 7
            '#AAAA#...DDDD...#CCCC#', // 8
            '#AAAA#...####...#CCCC#', // 9
            '#AAAA............CCCC#', // 10
            '######################', // 11
          ],
          themes: { A: 'hall', B: 'crypt', C: 'shrine', D: 'crypt' },
          start: [[2, 2], [3, 2], [2, 3], [3, 3]],
          exit: [20, 2],
          doors: [
            { x: 4, y: 2, d: 'E' },                  // d1: A -> hall
            { x: 5, y: 2, d: 'E' },                  // d2: hall -> B
            { x: 15, y: 2, d: 'E' },                 // d3: B -> hall
            { x: 16, y: 2, d: 'E' },                 // d4: hall -> C
            { x: 10, y: 4, d: 'S', lock: 'iron' },   // d5: hall -> D (iron locked)
            { x: 4, y: 10, d: 'E', secret: true, hint: 'draught' }, // d6: A -> south hall
            { x: 16, y: 10, d: 'E' },                // d7: south hall -> C
          ],
          monsters: [
            { type: 'skeleton', x: 8, y: 2 },
            { type: 'ghoul', x: 12, y: 2 },
            { type: 'barrowguard_wight', x: 9, y: 3, key: 'iron' },
            { type: 'ghoul', x: 19, y: 3 },
            { type: 'ghoul', x: 11, y: 7 },
            { type: 'cultist', x: 10, y: 6 },
            { type: 'skeleton', x: 13, y: 10 },
            { type: 'skeleton', x: 10, y: 1 },
            { type: 'skeleton', x: 17, y: 6 },
          ],
          chests: [
            { x: 10, y: 8, gold: 80, relic: 'ossuary_bell', items: ['draught'] },
            { x: 19, y: 1, gold: 55, items: ['holy_water'], kind: 'ornate', bounty: true },
            { x: 1, y: 10, gold: 40 },
          ],
          furniture: [
            { type: 'brazier', x: 1, y: 1 },
            { type: 'sarcophagus', x: 7, y: 1, w: 2 },
            { type: 'sarcophagus', x: 13, y: 1, w: 2 },
            { type: 'brazier', x: 18, y: 8 },
            { type: 'candelabrum', x: 9, y: 5 },
          ],
          traps: [
            { x: 10, y: 5, type: 'pit' },
            { x: 14, y: 10, type: 'glyph' },
          ],
          props: [{ id: 'choir_shrine', type: 'shrine', x: 20, y: 5 }],
          objective: { kind: 'retrieve', relic: 'ossuary_bell' },
          wanderer: 'rattling_bones',
          prize: 'ossuary_rune',
          reward: 135,
        },
        i18n: {
          title: { en: 'The Ossuary Choir', fr: 'Le Chœur des Ossements' },
          brief: {
            en: 'Silence hangs beneath the catacomb arches. The wight that leads the choir wears the iron key at its belt. Take it and claim the Ossuary Bell.',
            fr: 'Le silence pèse sous les arches des catacombes. Le spectre qui mène le chœur porte la clé de fer à sa ceinture. Prends-la-lui et reprends la Cloche de l’Ossuaire.',
          },
          goal: {
            en: 'Unlock the reliquary and retrieve the Ossuary Bell.',
            fr: 'Ouvre le reliquaire et récupère la Cloche de l’Ossuaire.',
          },
          bosses: {},
          relics: {
            ossuary_bell: { en: 'Ossuary Bell', fr: 'Cloche de l’Ossuaire' },
          },
          messages: {},
        },
        notes: 'Order 1 · Retrieve relic · Wight-held iron key, shrine, secret draught.',
      },
    ],
  },

  // =========================================================================
  // 3. The Shattered Seam — mine · order 2 · slayEscape boss_foreman
  // =========================================================================
  {
    version: 1,
    id: 'pack_shattered_seam',
    title: { en: 'The Shattered Seam', fr: 'La Veine Brisée' },
    author: 'Ashen Vaults Studio',
    description: {
      en: 'Collapsed mine shafts spanned by a rope bridge flank shortcut leading toward the Orc Foreman’s ore pit.',
      fr: 'Des galeries de mine effondrées, franchies par un pont de corde, mènent jusqu’à la fosse du Contremaître orc.',
    },
    partyPreset: 'chapter',
    updatedAt: BASE_TS + 2,
    chapters: [
      {
        quest: {
          id: 'sv_shattered_seam',
          order: 2,
          biome: 'mine',
          habitats: ['orcholds', 'warrens', 'webs'],
          map: [
            //01234567890123456789012
            '#######################', // 0
            '#AAAA#.....#BBBB#CCCCC#', // 1
            '#AAAA#.....#BBBB#CCCCC#', // 2
            '#AAAA.......BBBB.CCCCC#', // 3
            '#AAAA#.....#BBBB#CCCCC#', // 4
            '#AAAA#.####.#BB##CCCCC#', // 5
            '######..........#CCCCC#', // 6
            '#DDDD#..........#CCCCC#', // 7
            '#DDDD............CCCCC#', // 8
            '#DDDD#..........#CCCCC#', // 9
            '#DDDD#..........#CCCCC#', // 10
            '#######################', // 11
          ],
          themes: { A: 'hall', B: 'cell', C: 'forge', D: 'hall' },
          start: [[2, 2], [3, 2], [2, 3], [3, 3]],
          exit: [21, 1],
          doors: [
            { x: 4, y: 3, d: 'E' },
            { x: 11, y: 3, d: 'E' },
            { x: 15, y: 3, d: 'E' },
            { x: 16, y: 3, d: 'E' },
            { x: 13, y: 5, d: 'S' },
            { x: 4, y: 8, d: 'E' },
            { x: 16, y: 8, d: 'E' },
          ],
          monsters: [
            { type: 'goblin', x: 7, y: 2 },
            { type: 'goblin', x: 13, y: 2 },
            { type: 'orc', x: 14, y: 4 },
            { type: 'scowling_cudgeller', x: 18, y: 6, fixed: true },
            {
              type: 'blackiron_orc',
              id: 'boss_foreman',
              name: 'boss.foreman',
              x: 19,
              y: 2,
              boss: true,
              body: 4,
              atk: 4,
              def: 2,
              phase2At: 2,
              phase2Summon: ['hatchet_orc'],
            },
            { type: 'goblin', x: 19, y: 9 },
            { type: 'goblin', x: 21, y: 5 },
            { type: 'goblin', x: 2, y: 7 },
            { type: 'goblin', x: 15, y: 1 },
          ],
          chests: [
            { x: 2, y: 9, gold: 85, items: ['draught', 'fire_flask'], kind: 'pile', valuables: ['garnet'] },
            { x: 20, y: 10, gold: 70, items: ['draught'], bounty: true },
          ],
          furniture: [
            { type: 'brazier', x: 1, y: 1 },
            { type: 'rubble', x: 12, y: 1 },
            { type: 'crate_stack', x: 1, y: 7 },
            { type: 'brazier', x: 17, y: 1 },
            { type: 'weapon_rack', x: 20, y: 2, w: 2 },
          ],
          traps: [{ x: 12, y: 8, type: 'pit' }],
          terrain: [
            { type: 'rubble', x: 6, y: 1, w: 2, h: 2 },
            { type: 'rubble', x: 7, y: 7, w: 2, h: 2 },
            { type: 'chasm', x: 10, y: 6, w: 1, h: 2 },
            { type: 'chasm', x: 10, y: 9, w: 1, h: 2 },
          ],
          pieces: [
            { type: 'bridge', x: 9, y: 8, tiles: [[9, 8], [10, 8], [11, 8]] },
            { type: 'barrel', x: 19, y: 4 },
          ],
          objective: { kind: 'slayEscape', target: 'boss_foreman' },
          wanderer: 'hatchet_orc',
          prize: 'random',
          reward: 155,
        },
        i18n: {
          title: { en: 'The Shattered Seam', fr: 'La Veine Brisée' },
          brief: {
            en: 'Foreman Grusk drives his raiders through the deep mine, and Brod the Scowler thumps whoever slows down. Topple Grusk, seize the bonus cache across the fissure, and escape.',
            fr: 'Le contremaître Grusk mène ses pillards dans la mine, et Brod le Renfrogné cogne sur les traînards. Terrasse Grusk, pille la réserve au-delà de la crevasse et fuis.',
          },
          goal: {
            en: 'Slay Foreman Grusk and reach the exit stair.',
            fr: 'Terrasse le Contremaître Grusk et atteins l’escalier de sortie.',
          },
          bosses: {
            'boss.foreman': { en: 'Foreman Grusk', fr: 'Contremaître Grusk' },
          },
          relics: {},
          messages: {},
        },
        notes: 'Order 2 · slayEscape · Cuttable rope bridge flank, rubble galleries, Boss Orc Foreman.',
      },
    ],
  },

  // =========================================================================
  // 4. The Cinder Foundry — forge · order 3 · seal 2 ward altars
  // =========================================================================
  {
    version: 1,
    id: 'pack_cinder_foundry',
    title: { en: 'The Cinder Foundry', fr: 'La Fonderie des Cendres' },
    author: 'Ashen Vaults Studio',
    description: {
      en: 'An ember-lit smelter with a rune-sealed library, falling chandelier, and a reinforcement wave when the first ward altar is sealed.',
      fr: 'Une fonderie baignée de braises, avec bibliothèque scellée par rune, lustre instable et vague de renforts au premier autel scellé.',
    },
    partyPreset: 'chapter',
    updatedAt: BASE_TS + 3,
    chapters: [
      {
        quest: {
          id: 'sv_cinder_foundry',
          order: 3,
          biome: 'forge',
          habitats: ['hells', 'strongrooms', 'drakehold'],
          map: [
            //01234567890123456789012
            '#######################', // 0
            '#AAAA#BBBBBBBBBB#CCCCC#', // 1
            '#AAAA.BBBBBBBBBB.CCCCC#', // 2
            '#AAAA.BBBBBBBBBB.CCCCC#', // 3
            '#AAAA............CCCCC#', // 4
            '######...DDDD...#######', // 5
            '#EEEE#...DDDD...#FFFFF#', // 6
            '#EEEE....DDDD....FFFFF#', // 7
            '#EEEE#...DDDD...#FFFFF#', // 8
            '#EEEE#...####...#FFFFF#', // 9
            '#EEEE............FFFFF#', // 10
            '#######################', // 11
          ],
          themes: { A: 'hall', B: 'forge', C: 'shrine', D: 'forge', E: 'library', F: 'forge' },
          start: [[2, 2], [3, 2], [2, 3], [3, 3]],
          doors: [
            { x: 4, y: 2, d: 'E' },
            { x: 5, y: 2, d: 'E' },
            { x: 15, y: 2, d: 'E' },
            { x: 16, y: 2, d: 'E' },
            { x: 10, y: 4, d: 'S' },
            { x: 4, y: 7, d: 'E', rune: true }, // d6: rune-sealed library
            { x: 16, y: 7, d: 'E' },
            { x: 16, y: 10, d: 'E' },
          ],
          monsters: [
            { type: 'orc', x: 9, y: 2 },
            { type: 'orc', x: 12, y: 3 },
            { type: 'orc', x: 11, y: 6 },
            { type: 'cultist', x: 19, y: 2 },
            { type: 'dentplate_grumbler', x: 19, y: 7, fixed: true },
            { type: 'cultist', x: 9, y: 8 },
            { type: 'goblin', x: 6, y: 1 },
            { type: 'orc', x: 21, y: 1 },
            { type: 'orc', x: 20, y: 10 },
            { type: 'cultist', x: 21, y: 7 },
            { type: 'goblin', x: 12, y: 8 },
            { type: 'orc', x: 1, y: 7 },
            { type: 'orc', x: 18, y: 9 },
            { type: 'cultist', x: 21, y: 3 },
            { type: 'orc', x: 11, y: 1 },
          ],
          chests: [
            { x: 1, y: 8, gold: 95, items: ['draught', 'ember_scroll'], kind: 'ornate', finds: ['cinder_wand'] },
            { x: 20, y: 1, gold: 65, items: ['draught'], valuables: ['garnet'] },
          ],
          furniture: [
            { type: 'brazier', x: 1, y: 1 },
            { type: 'brazier', x: 14, y: 1 },
            { type: 'bookcase', x: 1, y: 6, w: 2 },
            { type: 'table', x: 10, y: 7, w: 2 },
            { type: 'brazier', x: 21, y: 6 },
          ],
          traps: [{ x: 12, y: 5, type: 'glyph' }],
          terrain: [
            { type: 'embers', x: 7, y: 1, w: 2, h: 2 },
            { type: 'embers', x: 18, y: 8, w: 2, h: 1 },
          ],
          pieces: [
            { type: 'chandelier', x: 10, y: 2 },
            { type: 'runestone', x: 14, y: 3, door: 'd6' },
            { type: 'barrel', x: 11, y: 8 },
          ],
          props: [
            { id: 'foundry_north', type: 'ward_altar', x: 20, y: 3 },
            { id: 'foundry_south', type: 'ward_altar', x: 19, y: 10 },
          ],
          triggers: [
            {
              id: 'foundry_wave',
              when: { kind: 'sealed', count: 1 },
              spawn: [
                { type: 'cinnabar_imp', x: 7, y: 5 },
                { type: 'cinnabar_imp', x: 14, y: 5 },
              ],
              message: 'msg.foundry_wave',
            },
          ],
          objective: { kind: 'seal' },
          wanderer: 'cinnabar_imp',
          prize: 'cindercrack_rune',
          reward: 180,
        },
        i18n: {
          title: { en: 'The Cinder Foundry', fr: 'La Fonderie des Cendres' },
          brief: {
            en: 'Roaring furnaces feed dark wards deep inside the forge, and Hobb Dentplate still guards them for a master long dead. Touch the rune stone to loot the archive and seal both ward altars.',
            fr: 'Les fourneaux rugissants alimentent des sceaux noirs, et Hobb Cuirasse-bosselée les garde encore pour un maître mort depuis longtemps. Active la pierre runique pour piller l’archive et sceller les deux autels.',
          },
          goal: {
            en: 'Seal both ward altars inside the foundry.',
            fr: 'Scelle les deux autels de garde dans la fonderie.',
          },
          bosses: {},
          relics: {},
          messages: {
            'msg.foundry_wave': {
              en: 'The first seal holds, and the furnace doors burst open: imps swarm the floor!',
              fr: 'Le premier sceau tient, et les portes du fourneau éclatent\u202f: des diablotins envahissent la salle\u202f!',
            },
          },
        },
        notes: 'Order 3 · seal · Embers, chandelier, runestone/rune door, sealed-altar wave.',
      },
    ],
  },

  // =========================================================================
  // 5. The Drowned Cistern — flooded · order 4 · rescue
  // =========================================================================
  {
    version: 1,
    id: 'pack_drowned_cistern',
    title: { en: 'The Drowned Cistern', fr: 'La Citerne Engloutie' },
    author: 'Ashen Vaults Studio',
    description: {
      en: 'A rising-water rescue mission through flooded aqueducts to pull the sluice lever and free a trapped emissary.',
      fr: 'Un sauvetage dans des aqueducs inondés\u202f: actionne le levier de l’écluse pour libérer l’émissaire avant la montée des eaux.',
    },
    partyPreset: 'chapter',
    updatedAt: BASE_TS + 4,
    chapters: [
      {
        quest: {
          id: 'sv_drowned_cistern',
          order: 4,
          biome: 'flooded',
          habitats: ['swamp', 'shoals', 'slimes'],
          map: [
            //01234567890123456789012
            '#######################', // 0
            '#AAAA#BBBBBBBBBB#CCCCC#', // 1
            '#AAAA.BBBBBBBBBB.CCCCC#', // 2
            '#AAAA.BBBBBBBBBB.CCCCC#', // 3
            '#AAAA.BBBBBBBBBB.CCCCC#', // 4
            '#AAAA............CCCCC#', // 5
            '######...DDDD...#######', // 6
            '#EEEE#...DDDD...#FFFFF#', // 7
            '#EEEE....DDDD....FFFFF#', // 8
            '#EEEE#...DDDD...#FFFFF#', // 9
            '#######################', // 10
          ],
          themes: { A: 'hall', B: 'flooded', C: 'shrine', D: 'flooded', E: 'cell', F: 'crypt' },
          start: [[2, 2], [3, 2], [2, 3], [3, 3]],
          exit: [21, 2],
          doors: [
            { x: 4, y: 2, d: 'E' },
            { x: 5, y: 2, d: 'E' },
            { x: 15, y: 2, d: 'E' },
            { x: 16, y: 2, d: 'E' },
            { x: 10, y: 5, d: 'S' },
            { x: 4, y: 8, d: 'E', portcullis: true }, // d6: cell portcullis holding companion
            { x: 16, y: 8, d: 'E' },
          ],
          monsters: [
            { type: 'ghoul', x: 8, y: 2 },
            { type: 'ghoul', x: 13, y: 3 },
            { type: 'meathook_imp', x: 11, y: 7, fixed: true },
            { type: 'blackwater_alligator', x: 19, y: 8, fixed: true },
            { type: 'spitgland_slug', x: 19, y: 3 },
            { type: 'ghoul', x: 10, y: 6 },
            { type: 'ghoul', x: 10, y: 1 },
            { type: 'spitgland_slug', x: 19, y: 1 },
            { type: 'ghoul', x: 21, y: 1 },
            { type: 'spitgland_slug', x: 9, y: 8 },
            { type: 'ghoul', x: 21, y: 7 },
            { type: 'spitgland_slug', x: 21, y: 9 },
            { type: 'ghoul', x: 1, y: 7 },
          ],
          chests: [
            { x: 20, y: 9, gold: 80, items: ['draught', 'bull_tonic'], valuables: ['moonstone'] },
            { x: 1, y: 9, gold: 55, items: ['draught'], finds: ['travellers_tonic'] },
          ],
          furniture: [
            { type: 'brazier', x: 1, y: 1 },
            { type: 'well', x: 10, y: 2 },
            { type: 'brazier', x: 17, y: 1 },
            { type: 'fountain', x: 18, y: 7 },
          ],
          traps: [{ x: 12, y: 6, type: 'spear' }],
          terrain: [
            { type: 'water', x: 7, y: 3, w: 3, h: 2 },
            { type: 'water', x: 12, y: 1, w: 2, h: 2 },
            { type: 'water', x: 9, y: 8, w: 2, h: 2 },
          ],
          pieces: [{ type: 'lever', x: 20, y: 7, door: 'd6' }],
          props: [{ id: 'cistern_shrine', type: 'shrine', x: 20, y: 4 }],
          companion: { x: 2, y: 8 },
          triggers: [
            {
              id: 'cistern_tide',
              when: { kind: 'every', n: 4, from: 4 },
              spawn: [],
              flood: { spread: 4, chill: 1 },
              message: 'msg.cistern_tide',
            },
          ],
          objective: { kind: 'rescue' },
          wanderer: 'ghoul',
          prize: 'peatbog_rune',
          traders: [{ trader: 'apothecary', x: 18, y: 5 }],
          reward: 195,
        },
        i18n: {
          title: { en: 'The Drowned Cistern', fr: 'La Citerne Engloutie' },
          brief: {
            en: 'Cold black water rises through the vaulted cistern. Skrimp Meathook fishes for travellers in the central basin, and something long and scaled sleeps under the sluice lever. Throw it, free the prisoner, and flee. The apothecary by the shrine is stranded, but still selling.',
            fr: 'Une eau noire et glaciale monte dans la citerne. Skrimp Croc-à-viande pêche le voyageur dans le bassin central, et une longue bête à écailles dort sous le levier de l’écluse. Actionne-le, libère le captif et fuis. L’apothicaire, coincé près du sanctuaire, vend encore ses remèdes.',
          },
          goal: {
            en: 'Free the prisoner from the western cell and escape.',
            fr: 'Libère le prisonnier de la cellule ouest et fuis.',
          },
          bosses: {},
          relics: {},
          messages: {
            'msg.cistern_tide': {
              en: 'The aqueduct surges — icy water spreads across the floor!',
              fr: 'L’aqueduc déborde\u202f: l’eau glacée envahit le sol\u202f!',
            },
          },
        },
        notes: 'Order 4 · rescue · Rising water flood trigger, lever/portcullis cell, shrine.',
      },
    ],
  },

  // =========================================================================
  // 6. The Weeping Barrow — graveyard · order 5 · slay boss_gravewarden
  // =========================================================================
  {
    version: 1,
    id: 'pack_weeping_barrow',
    title: { en: 'The Weeping Barrow', fr: 'Le Tertre Éploré' },
    author: 'Ashen Vaults Studio',
    description: {
      en: 'A moonlit churchyard and brass-locked mausoleum culminating in a duel against the two-phase Gravewarden.',
      fr: 'Un cimetière baigné de lune et un mausolée verrouillé de laiton menant au duel contre le Gardien des Tombes.',
    },
    partyPreset: 'chapter',
    updatedAt: BASE_TS + 5,
    chapters: [
      {
        quest: {
          id: 'sv_weeping_barrow',
          order: 5,
          biome: 'graveyard',
          habitats: ['crypts', 'wilds', 'webs'],
          map: [
            //012345678901234567890123
            '########################', // 0
            '#AAAA#BBBBBBBBBB#CCCCCC#', // 1
            '#AAAA.BBBBBBBBBB.CCCCCC#', // 2
            '#AAAA.BBBBBBBBBB.CCCCCC#', // 3
            '#AAAA............CCCCCC#', // 4
            '#AAAA#...DDDD...#CCCCCC#', // 5
            '######...DDDD...#CCCCCC#', // 6
            '#EEEE#...DDDD...#CCCCCC#', // 7
            '#EEEE....DDDD....CCCCCC#', // 8
            '#EEEE#...DDDD...#CCCCCC#', // 9
            '########################', // 10
          ],
          themes: { A: 'hall', B: 'crypt', C: 'crypt', D: 'shrine', E: 'crypt' },
          start: [[2, 2], [3, 2], [2, 3], [3, 3]],
          doors: [
            { x: 4, y: 2, d: 'E' },
            { x: 5, y: 2, d: 'E' },
            { x: 15, y: 2, d: 'E' },
            { x: 16, y: 2, d: 'E', lock: 'brass' }, // d4: brass-locked mausoleum
            { x: 10, y: 4, d: 'S' },
            { x: 4, y: 8, d: 'E' },
          ],
          monsters: [
            { type: 'skeleton', x: 8, y: 2 },
            { type: 'ghoul', x: 12, y: 3 },
            { type: 'rattling_bones', x: 11, y: 6 },
            { type: 'motleycloak_gnoll', x: 2, y: 8, fixed: true },
            { type: 'cultist', x: 19, y: 3 },
            { type: 'ghoul', x: 20, y: 8 },
            {
              type: 'rustblade_champion',
              id: 'boss_gravewarden',
              name: 'boss.gravewarden',
              x: 20,
              y: 5,
              boss: true,
              body: 5,
              atk: 4,
              def: 3,
              phase2At: 3,
              phase2Summon: ['graveclaw_ghoul'],
            },
            { type: 'skeleton', x: 10, y: 1 },
            { type: 'ghoul', x: 12, y: 1 },
            { type: 'skeleton', x: 22, y: 1 },
            { type: 'ghoul', x: 17, y: 6 },
            { type: 'cultist', x: 17, y: 9 },
            { type: 'skeleton', x: 9, y: 9 },
            { type: 'skeleton', x: 4, y: 7 },
          ],
          chests: [
            { x: 1, y: 9, gold: 80, key: 'brass', items: ['holy_water'] },
            { x: 21, y: 1, gold: 100, items: ['draught', 'mana_vial'], kind: 'ornate', valuables: ['moonstone'], bounty: true },
          ],
          furniture: [
            { type: 'brazier', x: 1, y: 1 },
            { type: 'broken_statue', x: 13, y: 1 },
            { type: 'sarcophagus', x: 1, y: 7, w: 2 },
            { type: 'brazier', x: 18, y: 1 },
            { type: 'altar', x: 21, y: 5 },
          ],
          traps: [{ x: 13, y: 8, type: 'glyph' }],
          pieces: [{ type: 'statue', x: 11, y: 8 }],
          props: [{ id: 'barrow_shrine', type: 'shrine', x: 10, y: 7 }],
          objective: { kind: 'slay', target: 'boss_gravewarden' },
          wanderer: 'rattling_bones',
          prize: 'afterglow_rune',
          reward: 220,
        },
        i18n: {
          title: { en: 'The Weeping Barrow', fr: 'Le Tertre Éploré' },
          brief: {
            en: 'Mist curls over broken headstones. Yarrup Motley, a grave robber who finds everything funny, has broken into the western tomb, where the brass key lies. Claim it, breach the mausoleum, and banish the Gravewarden.',
            fr: 'La brume s’enroule autour des stèles brisées. Yarrup le Bariolé, un pilleur de tombes que tout fait rire, a forcé la tombe ouest, où repose la clé de laiton. Prends-la, force le mausolée et bannis le Gardien des Tombes.',
          },
          goal: {
            en: 'Slay the Gravewarden inside the eastern mausoleum.',
            fr: 'Terrasse le Gardien des Tombes dans le mausolée oriental.',
          },
          bosses: {
            'boss.gravewarden': { en: 'Lord Malcor, Gravewarden', fr: 'Seigneur Malcor, Gardien des Tombes' },
          },
          relics: {},
          messages: {},
        },
        notes: 'Order 5 · slay · Chest brass key, toppling statue, two-phase boss.',
      },
    ],
  },

  // =========================================================================
  // 7. The Whispering Rift — cavern · order 6 · retrieve rift_astrolabe
  // =========================================================================
  {
    version: 1,
    id: 'pack_whispering_rift',
    title: { en: 'The Whispering Rift', fr: 'La Faille Murmurante' },
    author: 'Ashen Vaults Studio',
    description: {
      en: 'Dark cavern pockets, chasm ledges, a stuck iron door, and a hidden wall sconce guarding a secret rune chamber.',
      fr: 'Des poches d’ombre, des failles béantes, une porte bloquée et un chandelier caché révélant une salle runique secrète.',
    },
    partyPreset: 'chapter',
    updatedAt: BASE_TS + 6,
    chapters: [
      {
        quest: {
          id: 'sv_whispering_rift',
          order: 6,
          biome: 'cavern',
          habitats: ['abyss', 'lair', 'serpents'],
          map: [
            //01234567890123456789012
            '#######################', // 0
            '#AAAA#BBBBBBBBBB#CCCCC#', // 1
            '#AAAA.BBBBBBBBBB.CCCCC#', // 2
            '#AAAA.BBBBBBBBBB.CCCCC#', // 3
            '#AAAA............CCCCC#', // 4
            '######...DDDD...#CCCCC#', // 5
            '#EEEE#...DDDD...#CCCCC#', // 6
            '#EEEE....DDDD....CCCCC#', // 7
            '#EEEE#...DDDD...#CCCCC#', // 8
            '#EEEE#...####...#CCCCC#', // 9
            '#EEEE............CCCCC#', // 10
            '#######################', // 11
          ],
          themes: { A: 'hall', B: 'cell', C: 'shrine', D: 'crypt', E: 'library' },
          start: [[2, 2], [3, 2], [2, 3], [3, 3]],
          exit: [20, 2],
          doors: [
            { x: 4, y: 2, d: 'E' },
            { x: 5, y: 2, d: 'E', stuck: true },
            { x: 15, y: 2, d: 'E' },
            { x: 16, y: 2, d: 'E' },
            { x: 10, y: 4, d: 'S' },
            { x: 4, y: 7, d: 'E', rune: true }, // d6: rune-sealed passage
            { x: 16, y: 7, d: 'E' },
            { x: 16, y: 10, d: 'E' },
          ],
          monsters: [
            { type: 'hound', x: 8, y: 2 },
            { type: 'orc', x: 12, y: 2 },
            { type: 'cultist', x: 11, y: 6 },
            { type: 'ghoul', x: 19, y: 3 },
            { type: 'hound', x: 19, y: 8 },
            { type: 'hoodcrest_stalker', x: 18, y: 6, fixed: true },
            { type: 'hound', x: 10, y: 1 },
            { type: 'goblin', x: 15, y: 1 },
            { type: 'orc', x: 19, y: 1 },
            { type: 'hound', x: 21, y: 3 },
            { type: 'ghoul', x: 20, y: 5 },
            { type: 'orc', x: 9, y: 7 },
            { type: 'hound', x: 1, y: 7 },
            { type: 'orc', x: 1, y: 10 },
            { type: 'cultist', x: 21, y: 7 },
            { type: 'hound', x: 21, y: 9 },
          ],
          chests: [
            { x: 2, y: 8, gold: 120, relic: 'rift_astrolabe', items: ['draught', 'smoke_bomb'] },
            { x: 20, y: 1, gold: 80, items: ['draught', 'lantern_oil'], valuables: ['jade_idol'], bounty: true },
          ],
          furniture: [
            { type: 'brazier', x: 1, y: 1 },
            { type: 'pillar', x: 10, y: 2 },
            { type: 'bookcase', x: 1, y: 6, w: 2 },
            { type: 'brazier', x: 21, y: 2 },
            { type: 'candelabrum', x: 19, y: 10 },
          ],
          traps: [
            { x: 12, y: 7, type: 'pit' },
            { x: 14, y: 10, type: 'spear' },
          ],
          terrain: [
            { type: 'dark', x: 7, y: 1, w: 2, h: 2 },
            { type: 'dark', x: 12, y: 1, w: 2, h: 2 },
            { type: 'chasm', x: 6, y: 8, w: 2, h: 1 },
          ],
          pieces: [
            { type: 'sconce', x: 10, y: 8, door: 'd6' },
          ],
          triggers: [
            {
              id: 'rift_ambush',
              when: { kind: 'round', n: 5 },
              spawn: [
                { type: 'dusk_jackal', x: 7, y: 5 },
                { type: 'dusk_jackal', x: 14, y: 5 },
              ],
              message: 'msg.rift_ambush',
            },
          ],
          objective: { kind: 'retrieve', relic: 'rift_astrolabe' },
          wanderer: 'dusk_jackal',
          prize: 'venomcoil_rune',
          traders: [{ trader: 'peddler', x: 1, y: 4 }],
          reward: 245,
        },
        i18n: {
          title: { en: 'The Whispering Rift', fr: 'La Faille Murmurante' },
          brief: {
            en: 'Deep beneath the ridge, darkness clings to the cavern walls and Szethis Hoodcrest hunts by the warmth of your blood. The peddler camped at the entrance will go no further. Find the hidden sconce to unseal the western sanctum and recover the Rift Astrolabe.',
            fr: 'Sous la crête, l’ombre s’accroche aux parois et Szethis à la crête chasse à la chaleur du sang. Le colporteur qui campe à l’entrée n’ira pas plus loin. Trouve le chandelier caché pour desceller le sanctuaire ouest et reprendre l’Astrolabe.',
          },
          goal: {
            en: 'Recover the Rift Astrolabe from the sealed cavern vault.',
            fr: 'Récupère l’Astrolabe de la Faille dans la salle scellée.',
          },
          bosses: {},
          relics: {
            rift_astrolabe: { en: 'Rift Astrolabe', fr: 'Astrolabe de la Faille' },
          },
          messages: {
            'msg.rift_ambush': {
              en: 'Howls echo through the darkness — jackals close in!',
              fr: 'Des hurlements résonnent dans le noir\u202f: les chacals attaquent\u202f!',
            },
          },
        },
        notes: 'Order 6 · retrieve · dark pockets, stuck door, hidden sconce -> rune+secret door, round-5 trigger.',
      },
    ],
  },

  // =========================================================================
  // 8. The Sunken Basilica — sunken · order 7 · seal 3 ward altars
  // =========================================================================
  {
    version: 1,
    id: 'pack_sunken_basilica',
    title: { en: 'The Sunken Basilica', fr: 'La Basilique Engloutie' },
    author: 'Ashen Vaults Studio',
    description: {
      en: 'Three flooded chapels anchor ancient sea-wards; each sealed altar triggers fresh undead rising from the nave.',
      fr: 'Trois chapelles noyées abritent d’anciens autels marins\u202f; chaque sceau éveille de nouveaux morts dans la nef.',
    },
    partyPreset: 'chapter',
    updatedAt: BASE_TS + 7,
    chapters: [
      {
        quest: {
          id: 'sv_sunken_basilica',
          order: 7,
          biome: 'sunken',
          habitats: ['orbhall', 'shoals', 'serpents'],
          map: [
            //012345678901234567890123
            '########################', // 0
            '#AAAA#BBBBBB#CCCC#DDDDD#', // 1
            '#AAAA.BBBBBB.CCCC.DDDDD#', // 2
            '#AAAA#BBBBBB#CCCC#DDDDD#', // 3
            '#AAAA###BB####CC##DDDDD#', // 4
            '######..EEEEEEEE..######', // 5
            '#FFFF#..EEEEEEEE..#GGGG#', // 6
            '#FFFF...EEEEEEEE...GGGG#', // 7
            '#FFFF#..EEEEEEEE..#GGGG#', // 8
            '#FFFF#..########..#GGGG#', // 9
            '########################', // 10
          ],
          themes: { A: 'hall', B: 'flooded', C: 'shrine', D: 'flooded', E: 'throne', F: 'shrine', G: 'shrine' },
          start: [[2, 2], [3, 2], [2, 3], [3, 3]],
          doors: [
            { x: 4, y: 2, d: 'E' },
            { x: 5, y: 2, d: 'E' },
            { x: 11, y: 2, d: 'E' },
            { x: 12, y: 2, d: 'E' },
            { x: 16, y: 2, d: 'E' },
            { x: 17, y: 2, d: 'E' },
            { x: 8, y: 4, d: 'S' },
            { x: 14, y: 4, d: 'S' },
            { x: 4, y: 7, d: 'E' },
            { x: 7, y: 7, d: 'E' },
            { x: 15, y: 7, d: 'E' },
            { x: 18, y: 7, d: 'E' },
          ],
          monsters: [
            { type: 'ghoul', x: 8, y: 2 },
            { type: 'foamhair_siren', x: 14, y: 2 },
            { type: 'revenant', x: 20, y: 2 },
            { type: 'orc', x: 11, y: 6 },
            { type: 'ghoul', x: 2, y: 7 },
            { type: 'foamhair_siren', x: 20, y: 7 },
            { type: 'alabaster_oracle', x: 10, y: 7, fixed: true },
            { type: 'skeleton', x: 11, y: 1 },
            { type: 'ghoul', x: 16, y: 1 },
            { type: 'skeleton', x: 22, y: 1 },
            { type: 'ghoul', x: 14, y: 8 },
            { type: 'skeleton', x: 15, y: 5 },
            { type: 'ghoul', x: 1, y: 9 },
            { type: 'skeleton', x: 22, y: 7 },
            { type: 'ghoul', x: 20, y: 9 },
            { type: 'ghoul', x: 19, y: 4 },
          ],
          chests: [
            { x: 21, y: 1, gold: 100, items: ['draught', 'warding_salt'], kind: 'ornate', valuables: ['star_sapphire'] },
            { x: 1, y: 8, gold: 90, items: ['draught', 'mana_vial'], bounty: true },
          ],
          furniture: [
            { type: 'brazier', x: 1, y: 1 },
            { type: 'fountain', x: 14, y: 1 },
            { type: 'brazier', x: 19, y: 1 },
            { type: 'candelabrum', x: 10, y: 8 },
            { type: 'brazier', x: 22, y: 6 },
          ],
          traps: [{ x: 9, y: 7, type: 'glyph' }],
          terrain: [
            { type: 'water', x: 7, y: 3, w: 3, h: 1 },
            { type: 'water', x: 19, y: 3, w: 2, h: 1 },
          ],
          pieces: [
            { type: 'chandelier', x: 11, y: 7 },
            { type: 'barrel', x: 10, y: 6 },
          ],
          props: [
            { id: 'basilica_north', type: 'ward_altar', x: 15, y: 2 },
            { id: 'basilica_west', type: 'ward_altar', x: 1, y: 6 },
            { id: 'basilica_east', type: 'ward_altar', x: 21, y: 8 },
          ],
          triggers: [
            {
              id: 'basilica_tide',
              when: { kind: 'sealed', count: 1 },
              spawn: [{ type: 'peatbound_dead', x: 13, y: 6 }],
              flood: { spread: 3, chill: 1 },
              message: 'msg.basilica_tide',
            },
            {
              id: 'basilica_guard',
              when: { kind: 'sealed', count: 2 },
              spawn: [
                { type: 'foamhair_siren', x: 9, y: 5 },
                { type: 'foamhair_siren', x: 14, y: 5 },
              ],
              message: 'msg.basilica_guard',
            },
          ],
          objective: { kind: 'seal' },
          wanderer: 'ghoul',
          prize: 'glacierheart_rune',
          traders: [{ trader: 'jeweller', x: 22, y: 3 }],
          reward: 270,
        },
        i18n: {
          title: { en: 'The Sunken Basilica', fr: 'La Basilique Engloutie' },
          brief: {
            en: 'Three flooded chapels still sing beneath the sea, and Marmora the Unmoved, a saint of living alabaster, watches over the drowned nave. Fight your way past her and seal all three ward altars. In the far chapel, a jeweller dives for offerings.',
            fr: 'Trois chapelles noyées résonnent encore sous la mer, et Marmora l’Immuable, une sainte d’albâtre vivant, veille sur la nef engloutie. Force le passage et scelle les trois autels de garde. Dans la chapelle du fond, quelqu’un plonge pour les offrandes et vend des joyaux.',
          },
          goal: {
            en: 'Seal all three ward altars in the basilica.',
            fr: 'Scelle les trois autels de garde dans la basilique.',
          },
          bosses: {},
          relics: {},
          messages: {
            'msg.basilica_tide': {
              en: 'Salt water surges through the nave as the first ward locks!',
              fr: 'L’eau salée envahit la nef lorsque le premier sceau se ferme\u202f!',
            },
            'msg.basilica_guard': {
              en: 'The choir awakens: sirens rise from the font, singing!',
              fr: 'Le chœur s’éveille\u202f: des sirènes montent des fonts en chantant\u202f!',
            },
          },
        },
        notes: 'Order 7 · seal · 3 altars, double escalation triggers, chandelier, barrel, flooded nave.',
      },
    ],
  },

  // =========================================================================
  // 9. Ashfall Bastion — ruin · order 8 · slayEscape boss_ash_captain
  // =========================================================================
  {
    version: 1,
    id: 'pack_ashfall_bastion',
    title: { en: 'Ashfall Bastion', fr: 'Le Bastion de Cendre' },
    author: 'Ashen Vaults Studio',
    description: {
      en: 'A ruined citadel breach combining a bone-locked armory, lever-driven portcullis, and a two-phase Ash Captain.',
      fr: 'Une citadelle en ruine mêlant armurerie verrouillée d’os, herse à levier et un Capitaine des Cendres à deux phases.',
    },
    partyPreset: 'chapter',
    updatedAt: BASE_TS + 8,
    chapters: [
      {
        quest: {
          id: 'sv_ashfall_bastion',
          order: 8,
          biome: 'ruin',
          habitats: ['strongrooms', 'elfhalls', 'drakehold'],
          map: [
            //012345678901234567890123
            '########################', // 0
            '#AAAA#BBBBBBBBBB#CCCCCC#', // 1
            '#AAAA.BBBBBBBBBB.CCCCCC#', // 2
            '#AAAA.BBBBBBBBBB.CCCCCC#', // 3
            '#AAAA............CCCCCC#', // 4
            '######...DDDD...#CCCCCC#', // 5
            '#EEEE#...DDDD...#CCCCCC#', // 6
            '#EEEE....DDDD....CCCCCC#', // 7
            '#EEEE#...DDDD...#CCCCCC#', // 8
            '#EEEE#...####...#CCCCCC#', // 9
            '#EEEE............CCCCCC#', // 10
            '########################', // 11
          ],
          themes: { A: 'hall', B: 'hall', C: 'throne', D: 'crypt', E: 'cell' },
          start: [[2, 2], [3, 2], [2, 3], [3, 3]],
          exit: [22, 10],
          doors: [
            { x: 4, y: 2, d: 'E' },
            { x: 5, y: 2, d: 'E' },
            { x: 15, y: 2, d: 'E', portcullis: true }, // d3: portcullis to citadel
            { x: 16, y: 2, d: 'E' },
            { x: 10, y: 4, d: 'S' },
            { x: 4, y: 7, d: 'E', lock: 'bone' }, // d6: bone-locked armory
            { x: 16, y: 7, d: 'E' },
            { x: 16, y: 10, d: 'E' },
          ],
          monsters: [
            { type: 'furshoulder_mercenary', x: 8, y: 2, fixed: true, body: 2 },
            { type: 'dusk_jackal', x: 11, y: 6 },
            { type: 'revenant', x: 19, y: 3 },
            { type: 'cultist', x: 9, y: 6 },
            {
              type: 'hornvisor_hellknight',
              id: 'boss_ash_captain',
              name: 'boss.ash_captain',
              x: 20,
              y: 5,
              boss: true,
              body: 5,
              atk: 4,
              def: 2,
              phase2At: 3,
              phase2Summon: ['hatchet_orc'],
            },
            { type: 'orc', x: 11, y: 1 },
            { type: 'skeleton', x: 14, y: 1 },
            { type: 'orc', x: 22, y: 1 },
            { type: 'revenant', x: 19, y: 8 },
            { type: 'skeleton', x: 22, y: 8 },
            { type: 'orc', x: 9, y: 8 },
            { type: 'orc', x: 1, y: 6 },
            { type: 'skeleton', x: 3, y: 9 },
          ],
          chests: [
            { x: 12, y: 8, gold: 80, key: 'bone', items: ['draught'] },
            { x: 1, y: 7, gold: 130, items: ['draught', 'bull_tonic'], kind: 'rack', gear: true, finds: ['ringsewn_coat'] },
            { x: 21, y: 1, gold: 90, items: ['ember_scroll'], valuables: ['gilt_chalice'], bounty: true },
          ],
          furniture: [
            { type: 'brazier', x: 1, y: 1 },
            { type: 'broken_statue', x: 9, y: 1 },
            { type: 'weapon_rack', x: 1, y: 9, w: 2 },
            { type: 'brazier', x: 18, y: 1 },
            { type: 'throne', x: 22, y: 5 },
          ],
          traps: [{ x: 10, y: 7, type: 'spear' }],
          terrain: [
            { type: 'rubble', x: 7, y: 3, w: 2, h: 1 },
            { type: 'rubble', x: 18, y: 9, w: 2, h: 1 },
          ],
          pieces: [
            { type: 'lever', x: 13, y: 1, door: 'd3' },
            { type: 'barrel', x: 19, y: 6 },
          ],
          triggers: [
            {
              id: 'bastion_horn',
              when: { kind: 'round', n: 6 },
              spawn: [
                { type: 'hatchet_orc', x: 7, y: 5 },
                { type: 'dusk_jackal', x: 14, y: 5 },
              ],
              message: 'msg.bastion_horn',
            },
          ],
          objective: { kind: 'slayEscape', target: 'boss_ash_captain' },
          wanderer: 'hatchet_orc',
          prize: 'hornbrand_rune',
          traders: [{ trader: 'smith', x: 3, y: 6 }],
          reward: 300,
        },
        i18n: {
          title: { en: 'Ashfall Bastion', fr: 'Le Bastion de Cendre' },
          brief: {
            en: 'Ash drifts over the broken keep. Captain Vorak holds it with a burning blade, and Garrick Furshoulder holds the hall for Vorak’s gold. Raise the portcullis, claim the bone key to the armory, where a smith is hiding, fell the captain, and escape.',
            fr: 'La cendre tombe sur le donjon brisé. Le capitaine Vorak le tient, l’épée en flammes, et Garrick l’Épaulé tient la salle pour l’or de Vorak. Lève la herse, prends la clé d’os de l’armurerie, où se cache une forgeronne, abats le capitaine et fuis.',
          },
          goal: {
            en: 'Slay the Ash Captain and escape by the eastern stair.',
            fr: 'Terrasse le Capitaine des Cendres et fuis par l’escalier oriental.',
          },
          bosses: {
            'boss.ash_captain': { en: 'Captain Vorak', fr: 'Capitaine Vorak' },
          },
          relics: {},
          messages: {
            'msg.bastion_horn': {
              en: 'A war-horn blasts from the courtyard — reinforcements arrive!',
              fr: 'Un cor de guerre retentit dans la cour\u202f: des renforts arrivent\u202f!',
            },
          },
        },
        notes: 'Order 8 · slayEscape · Bone lock, lever portcullis, two-phase boss, round-6 horn.',
      },
    ],
  },

  // =========================================================================
  // 10. The Crown of Embers — throne · order 9 · slay boss_cinder_monarch
  // =========================================================================
  {
    version: 1,
    id: 'pack_crown_of_embers',
    title: { en: 'The Crown of Embers', fr: 'La Couronne de Braise' },
    author: 'Ashen Vaults Studio',
    description: {
      en: 'The grand imperial finale: a rune-sealed reliquary, burning forge gallery, chandeliers, and the two-phase Hollow King.',
      fr: 'Le grand final impérial\u202f: reliquaire scellé par rune, galerie ardente, lustres suspendus et le Roi Creux à deux phases.',
    },
    partyPreset: 'veteran',
    updatedAt: BASE_TS + 9,
    chapters: [
      {
        quest: {
          id: 'sv_crown_of_embers',
          order: 9,
          biome: 'throne',
          habitats: ['pandemonium', 'hells', 'drakehold'],
          map: [
            //0123456789012345678901234
            '#########################', // 0
            '#AAAA#BBBBBB#CCCCCCCCCCC#', // 1
            '#AAAA.BBBBBB.CCCCCCCCCCC#', // 2
            '#AAAA.BBBBBB.CCCCCCCCCCC#', // 3
            '#AAAA........CCCCCCCCCCC#', // 4
            '######..DD..#CCCCCCCCCCC#', // 5
            '#EEEE#..DD..#CCCCCCCCCCC#', // 6
            '#EEEE...DD...CCCCCCCCCCC#', // 7
            '#EEEE#..DD..#CCCCCCCCCCC#', // 8
            '#EEEE#..##..#CCCCCCCCCCC#', // 9
            '#EEEE........CCCCCCCCCCC#', // 10
            '#########################', // 11
          ],
          themes: { A: 'hall', B: 'forge', C: 'throne', D: 'shrine', E: 'library' },
          start: [[2, 2], [3, 2], [2, 3], [3, 3]],
          doors: [
            { x: 4, y: 2, d: 'E' },
            { x: 5, y: 2, d: 'E' },
            { x: 11, y: 2, d: 'E' },
            { x: 12, y: 2, d: 'E' },
            { x: 8, y: 4, d: 'S' },
            { x: 4, y: 7, d: 'E', rune: true }, // d6: rune-sealed treasury
            { x: 12, y: 7, d: 'E' },
            { x: 12, y: 10, d: 'E' },
          ],
          monsters: [
            { type: 'orc', x: 8, y: 2 },
            { type: 'emberskirt_warlock', x: 16, y: 7, fixed: true },
            { type: 'cultist', x: 18, y: 2 },
            { type: 'cultist', x: 18, y: 9 },
            { type: 'revenant', x: 19, y: 5 },
            {
              type: 'hollow_king',
              id: 'boss_cinder_monarch',
              name: 'boss.cinder_monarch',
              x: 21,
              y: 5,
              boss: true,
              body: 14,
              atk: 6,
              def: 4,
              phase2At: 7,
              phase2Summon: ['cinnabar_imp', 'cinnabar_imp', 'cultist'],
            },
            { type: 'skeleton', x: 11, y: 1 },
            { type: 'skeleton', x: 15, y: 1 },
            { type: 'revenant', x: 21, y: 1 },
            { type: 'skeleton', x: 14, y: 4 },
            { type: 'skeleton', x: 1, y: 7 },
            { type: 'cultist', x: 21, y: 8 },
            { type: 'revenant', x: 15, y: 10 },
            { type: 'skeleton', x: 23, y: 1 },
          ],
          chests: [
            { x: 1, y: 8, gold: 150, items: ['draught', 'draught', 'warding_salt'], kind: 'strongbox', locked: true, valuables: ['star_sapphire'], bounty: true },
            { x: 22, y: 1, gold: 120, items: ['draught', 'mana_elixir'], valuables: ['gilt_chalice'] },
          ],
          furniture: [
            { type: 'brazier', x: 1, y: 1 },
            { type: 'brazier', x: 14, y: 1 },
            { type: 'brazier', x: 14, y: 10 },
            { type: 'bookcase', x: 1, y: 6, w: 2 },
            { type: 'throne', x: 23, y: 5 },
            { type: 'candelabrum', x: 22, y: 3 },
            { type: 'candelabrum', x: 22, y: 8 },
          ],
          traps: [
            { x: 14, y: 5, type: 'glyph' },
            { x: 17, y: 4, type: 'spear' },
          ],
          terrain: [
            { type: 'embers', x: 7, y: 1, w: 2, h: 1 },
            { type: 'embers', x: 16, y: 1, w: 2, h: 1 },
            { type: 'embers', x: 16, y: 10, w: 2, h: 1 },
          ],
          pieces: [
            { type: 'runestone', x: 9, y: 6, door: 'd6' },
            { type: 'chandelier', x: 18, y: 5 },
            { type: 'barrel', x: 17, y: 6 },
            { type: 'statue', x: 20, y: 8 },
          ],
          props: [{ id: 'throne_shrine', type: 'shrine', x: 8, y: 7 }],
          triggers: [
            {
              id: 'throne_retainers',
              when: { kind: 'round', n: 5 },
              spawn: [
                { type: 'cinnabar_imp', x: 15, y: 2 },
                { type: 'cinnabar_imp', x: 15, y: 9 },
              ],
              message: 'msg.throne_retainers',
            },
          ],
          objective: { kind: 'slay', target: 'boss_cinder_monarch' },
          wanderer: 'revenant',
          prize: 'random',
          traders: [{ trader: 'scribe', x: 3, y: 9 }],
          reward: 400,
        },
        i18n: {
          title: { en: 'The Crown of Embers', fr: 'La Couronne de Braise' },
          brief: {
            en: 'Before the imperial dais awaits the Hollow King. Unseal the royal archive, where a scribe still keeps the books, get past Zahir Emberskirt and the honour guard, and extinguish the Crown of Embers.',
            fr: 'Devant l’estrade impériale t’attend le Roi Creux. Descelle l’archive royale, où un scribe tient encore les comptes, passe Zahir Robe-de-braise et la garde d’honneur, puis éteins la Couronne de Braise.',
          },
          goal: {
            en: 'Defeat the Cinder Monarch on the throne dais.',
            fr: 'Vaincs le Monarque de Braise sur l’estrade du trône.',
          },
          bosses: {
            'boss.cinder_monarch': { en: 'The Cinder Monarch', fr: 'Le Monarque de Braise' },
          },
          relics: {},
          messages: {
            'msg.throne_retainers': {
              en: 'Ash billows from the braziers — royal retainers march to war!',
              fr: 'La cendre jaillit des braseros\u202f: les gardes royaux se lèvent\u202f!',
            },
          },
        },
        notes: 'Order 9 · Veteran · slay finale · Runestone archive, shrine, chandelier, statue, barrel, Hollow King.',
      },
    ],
  },
  ...LAND_SCENARIOS,
];

export function getBundledScenarios(): ScenarioPack[] {
  return structuredClone(BUNDLED_SCENARIOS) as ScenarioPack[];
}

/** Whether a stored pack is a bundled one nobody edited (saving a pack stamps it anew), maybe from an older version of the game. */
export const isBundledCopy = (p: ScenarioPack) => BUNDLED_SCENARIOS.some((b) => b.id === p.id && b.updatedAt === p.updatedAt);
