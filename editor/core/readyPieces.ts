// The pieces that come with the editor. Each stands on its own: laid on rock beside anything the heroes can
// reach, with the corridor that is dug to it, it passes the game's checks as it is (tests/editor/prefabs.test.ts).

import type { QuestDef, Theme } from '../../src/engine/types';
import { emptyPiece, type Fragment } from './fragment';

export interface Prefab {
  id: string;
  name: string;
  hint: string;
  fragment: Fragment;
}

type Parts = Partial<Omit<QuestDef, 'id' | 'order' | 'map' | 'themes' | 'reward'>>;

const ready = (id: string, name: string, hint: string, map: string[], themes: Record<string, Theme>, parts: Parts): Prefab => ({
  id: `ready:${id}`,
  name,
  hint,
  fragment: { quest: { ...emptyPiece(map, parts.biome ?? 'gate'), themes, ...parts }, texts: {} },
});

export const READY_PIECES: readonly Prefab[] = [
  ready('guard-room', 'Guard room', 'Three guards, a table and their weapon rack', ['AAAAAA', 'AAAAAA', 'AAAAAA', 'AAAAAA'], { A: 'hall' }, {
    doors: [{ x: 0, y: 2, d: 'W' }],
    furniture: [{ type: 'table', x: 2, y: 1, w: 2 }, { type: 'brazier', x: 5, y: 0 }, { type: 'crate_stack', x: 0, y: 0 }],
    monsters: [{ type: 'goblin', x: 3, y: 2 }, { type: 'goblin', x: 1, y: 1 }, { type: 'orc', x: 4, y: 2 }],
    chests: [{ x: 5, y: 3, gold: 30, kind: 'rack', gear: true }],
  }),
  ready('barracks', 'Barracks', 'A long room of stores, a mess table and its garrison', ['AAAAAAAA', 'AAAAAAAA', 'AAAAAAAA', 'AAAAAAAA', 'AAAAAAAA'], { A: 'hall' }, {
    doors: [{ x: 3, y: 4, d: 'S' }],
    furniture: [
      { type: 'weapon_rack', x: 0, y: 0, w: 2 },
      { type: 'weapon_rack', x: 6, y: 0, w: 2 },
      { type: 'table', x: 3, y: 2, w: 2 },
      { type: 'crate_stack', x: 0, y: 4 },
      { type: 'crate_stack', x: 7, y: 4 },
      { type: 'brazier', x: 0, y: 2 },
      { type: 'brazier', x: 7, y: 2 },
    ],
    monsters: [{ type: 'orc', x: 2, y: 2 }, { type: 'orc', x: 5, y: 2 }, { type: 'goblin', x: 3, y: 1 }, { type: 'orc_crusher', x: 4, y: 3 }],
    chests: [{ x: 4, y: 0, gold: 60, items: ['draught'] }],
    pieces: [{ type: 'chandelier', x: 4, y: 3 }],
  }),
  ready('crypt', 'Crypt', 'Sarcophagi between candles, and the dead that keep them', ['AAAAAAA', 'AAAAAAA', 'AAAAAAA', 'AAAAAAA', 'AAAAAAA'], { A: 'crypt' }, {
    biome: 'catacomb',
    doors: [{ x: 3, y: 4, d: 'S' }],
    furniture: [
      { type: 'sarcophagus', x: 1, y: 1, h: 2, rot: 1 },
      { type: 'sarcophagus', x: 5, y: 1, h: 2, rot: 1 },
      { type: 'candelabrum', x: 0, y: 0 },
      { type: 'candelabrum', x: 6, y: 0 },
      { type: 'broken_statue', x: 0, y: 4 },
    ],
    monsters: [{ type: 'skeleton', x: 2, y: 2 }, { type: 'skeleton', x: 4, y: 2 }, { type: 'bone_knight', x: 3, y: 1 }],
    chests: [{ x: 3, y: 0, gold: 60, kind: 'ornate' }],
  }),
  ready('vault', 'Locked treasure vault', 'A guard carries the key of the vault behind him', ['AAAA#BBB', 'AAAABBBB', 'AAAA#BBB'], { A: 'hall', B: 'cell' }, {
    doors: [{ x: 0, y: 1, d: 'W' }, { x: 3, y: 1, d: 'E', lock: 'brass' }],
    furniture: [{ type: 'brazier', x: 0, y: 0 }, { type: 'pillar', x: 5, y: 0 }],
    monsters: [{ type: 'orc', x: 2, y: 1, key: 'brass' }, { type: 'goblin', x: 1, y: 2 }],
    chests: [{ x: 7, y: 1, gold: 90, kind: 'strongbox', locked: true }, { x: 7, y: 0, gold: 40, kind: 'pile' }, { x: 7, y: 2, gold: 50, bounty: true }],
    traps: [{ x: 6, y: 1, type: 'glyph' }],
  }),
  ready('gate', 'Lever and portcullis', 'The lever stands on this side; what it frees stands on the other', ['AAAAA', 'AAAAA', 'AAAAA', 'BBBBB', 'BBBBB', 'BBBBB'], { A: 'hall', B: 'hall' }, {
    doors: [{ x: 0, y: 1, d: 'W' }, { x: 2, y: 2, d: 'S', portcullis: true }],
    furniture: [{ type: 'brazier', x: 0, y: 5 }, { type: 'brazier', x: 4, y: 5 }],
    pieces: [{ type: 'lever', x: 4, y: 0, door: 'd2' }],
    monsters: [{ type: 'sentinel', x: 2, y: 4 }],
    chests: [{ x: 2, y: 5, gold: 70, items: ['draught'] }],
  }),
  ready('chasm', 'Chasm with a rope bridge', 'One way over, and an archer on the far side', ['AAAAAAAAA', 'AAAAAAAAA', 'AAAAAAAAA', 'AAAAAAAAA', 'AAAAAAAAA'], { A: 'hall' }, {
    biome: 'cavern',
    doors: [{ x: 0, y: 2, d: 'W' }],
    terrain: [{ type: 'chasm', x: 3, y: 0, w: 3, h: 2 }, { type: 'chasm', x: 3, y: 3, w: 3, h: 2 }],
    pieces: [{ type: 'bridge', x: 3, y: 2, tiles: [[3, 2], [4, 2], [5, 2]] }],
    furniture: [{ type: 'brazier', x: 8, y: 0 }, { type: 'rubble', x: 0, y: 4 }],
    monsters: [{ type: 'bone_archer', x: 7, y: 2 }, { type: 'hound', x: 6, y: 3 }],
    chests: [{ x: 8, y: 4, gold: 60 }],
  }),
  ready('throne-room', 'Throne room', 'A lord on his seat between two rows of pillars', ['AAAAAAA', 'AAAAAAA', 'AAAAAAA', 'AAAAAAA', 'AAAAAAA', 'AAAAAAA', 'AAAAAAA', 'AAAAAAA'], { A: 'throne' }, {
    biome: 'throne',
    doors: [{ x: 3, y: 7, d: 'S' }],
    furniture: [
      { type: 'throne', x: 3, y: 0 },
      { type: 'pillar', x: 1, y: 2 },
      { type: 'pillar', x: 5, y: 2 },
      { type: 'pillar', x: 1, y: 4 },
      { type: 'pillar', x: 5, y: 4 },
      { type: 'brazier', x: 0, y: 0 },
      { type: 'brazier', x: 6, y: 0 },
    ],
    monsters: [{ type: 'revenant', x: 3, y: 1, boss: true, id: 'throne_lord' }, { type: 'bone_knight', x: 2, y: 3 }, { type: 'bone_knight', x: 4, y: 3 }],
    chests: [{ x: 1, y: 0, gold: 120, kind: 'ornate' }],
    pieces: [{ type: 'chandelier', x: 3, y: 4 }],
  }),
  ready('shrine', 'Shrine', 'A quiet round room: praying there heals once', ['#AAA#', 'AAAAA', 'AAAAA', 'AAAAA', '#AAA#'], { A: 'shrine' }, {
    doors: [{ x: 2, y: 4, d: 'S' }],
    props: [{ id: 'shrine', type: 'shrine', x: 2, y: 1 }],
    furniture: [{ type: 'candelabrum', x: 0, y: 1 }, { type: 'candelabrum', x: 4, y: 1 }, { type: 'fountain', x: 0, y: 3 }],
  }),
  ready('cells', 'Prison cells', 'Three cells on a passage; one door has swollen shut', ['BBCCDD', 'BBCCDD', 'AAAAAA', 'AAAAAA'], { A: 'hall', B: 'cell', C: 'cell', D: 'cell' }, {
    doors: [{ x: 0, y: 3, d: 'W' }, { x: 0, y: 1, d: 'S' }, { x: 2, y: 1, d: 'S', stuck: true }, { x: 4, y: 1, d: 'S' }],
    furniture: [{ type: 'cage', x: 1, y: 0 }, { type: 'cage', x: 5, y: 0 }, { type: 'brazier', x: 5, y: 3 }],
    monsters: [{ type: 'ghoul', x: 0, y: 0 }, { type: 'goblin', x: 3, y: 2 }, { type: 'goblin', x: 4, y: 3 }],
    chests: [{ x: 3, y: 0, gold: 50, bounty: true }],
  }),
  ready('library', 'Library', 'Rows of shelves, a reader and what he hid', ['AAAAAAA', 'AAAAAAA', 'AAAAAAA', 'AAAAAAA', 'AAAAAAA'], { A: 'library' }, {
    doors: [{ x: 6, y: 2, d: 'E' }],
    furniture: [
      { type: 'bookcase', x: 0, y: 0, w: 2 },
      { type: 'bookcase', x: 3, y: 0, w: 2 },
      { type: 'bookcase', x: 1, y: 2, w: 2 },
      { type: 'bookcase', x: 0, y: 4, w: 2 },
      { type: 'alchemy_bench', x: 3, y: 4, w: 2 },
      { type: 'candelabrum', x: 6, y: 0 },
    ],
    monsters: [{ type: 'cultist', x: 4, y: 2 }, { type: 'goblin_hexer', x: 3, y: 3 }],
    chests: [{ x: 0, y: 2, gold: 40, items: ['draught'], trap: 1 }],
  }),
  ready('flooded-hall', 'Flooded hall', 'Water to the knees, and a dry way round for those who look', ['AAAAAAAA', 'AAAAAAAA', 'AAAAAAAA', 'AAAAAAAA', 'AAAAAAAA', 'AAAAAAAA'], { A: 'flooded' }, {
    biome: 'flooded',
    doors: [{ x: 0, y: 0, d: 'W' }],
    terrain: [{ type: 'water', x: 1, y: 1, w: 6, h: 4 }, { type: 'dark', x: 6, y: 5, w: 1 }],
    furniture: [{ type: 'broken_statue', x: 7, y: 2 }, { type: 'brazier', x: 0, y: 5 }, { type: 'rubble', x: 3, y: 5 }],
    monsters: [{ type: 'ghoul', x: 3, y: 2 }, { type: 'ghoul', x: 5, y: 3 }, { type: 'wraith', x: 5, y: 1 }],
    chests: [{ x: 7, y: 5, gold: 70 }],
  }),
  ready('trapped-corridor', 'Trapped corridor', 'Spears, a pit and a glyph, with something at the end to walk for', ['...... ', '    .. ', '    ...'], {}, {
    traps: [{ x: 2, y: 0, type: 'spear' }, { x: 4, y: 1, type: 'pit' }, { x: 5, y: 2, type: 'glyph' }],
    chests: [{ x: 6, y: 2, gold: 60, bounty: true }],
  }),
  ready('sealed-passage', 'Rune-sealed chamber', 'A rune stone in the outer room opens the inner one', ['AAAABBB', 'AAAABBB', 'AAAABBB', 'AAAABBB'], { A: 'crypt', B: 'shrine' }, {
    biome: 'catacomb',
    doors: [{ x: 0, y: 2, d: 'W' }, { x: 3, y: 1, d: 'E', rune: true }],
    pieces: [{ type: 'runestone', x: 1, y: 0, door: 'd2' }],
    furniture: [{ type: 'candelabrum', x: 6, y: 0 }, { type: 'altar', x: 6, y: 2 }],
    monsters: [{ type: 'cultist', x: 2, y: 2 }, { type: 'cultist', x: 3, y: 3 }],
    chests: [{ x: 6, y: 3, gold: 80, kind: 'ornate', trinket: true }],
  }),
  ready('smithy', 'Forge', 'Embers underfoot and powder where it should not be', ['AAAAAA', 'AAAAAA', 'AAAAAA', 'AAAAAA', 'AAAAAA'], { A: 'forge' }, {
    biome: 'forge',
    doors: [{ x: 5, y: 3, d: 'E' }],
    terrain: [{ type: 'embers', x: 1, y: 1, w: 2, h: 2 }],
    furniture: [{ type: 'brazier', x: 0, y: 0 }, { type: 'weapon_rack', x: 3, y: 0, w: 2 }, { type: 'table', x: 3, y: 2, w: 2 }],
    pieces: [{ type: 'barrel', x: 0, y: 4 }, { type: 'barrel', x: 1, y: 4 }],
    monsters: [{ type: 'orc_crusher', x: 2, y: 3 }, { type: 'hound', x: 4, y: 3 }],
    chests: [{ x: 0, y: 2, gold: 50, kind: 'rack', gear: true }],
  }),
  ready('cottage', 'Cottage and yard', 'For the open air: a thatched house, a cart and a path to the door', ['......', '.###..', '.###..', '.###.#', '..,...', '..,...'], {}, {
    biome: 'village',
    scenery: [{ kind: 'cottage', x: 1, y: 1, w: 3, h: 3 }, { kind: 'cart', x: 5, y: 3 }],
  }),
  ready('camp', 'Camp', 'For the open air: two tents about a fire, and those who sleep in them', ['.......', '.##.##.', '.##.##.', '.......', '.......'], {}, {
    biome: 'forest',
    scenery: [{ kind: 'tent', x: 1, y: 1, w: 2, h: 2 }, { kind: 'tent', x: 4, y: 1, w: 2, h: 2 }],
    furniture: [{ type: 'brazier', x: 3, y: 3 }],
    monsters: [{ type: 'goblin', x: 1, y: 3 }, { type: 'goblin', x: 5, y: 3 }, { type: 'orc', x: 3, y: 4 }],
    chests: [{ x: 3, y: 0, gold: 40 }],
  }),
  // ---- the coast
  ready('tide-pool', 'Tide pool', 'What the sea left behind it, and those who came for it', ['.......', '.......', '.......', '.......', '.......'], {}, {
    biome: 'shore',
    terrain: [{ type: 'water', x: 2, y: 1, w: 3, h: 2 }, { type: 'grass', x: 0, y: 0, w: 2 }],
    monsters: [{ type: 'goblin', x: 1, y: 3, band: 'pool' }, { type: 'ghoul', x: 3, y: 2, band: 'pool' }],
    chests: [{ x: 5, y: 1, gold: 40, bounty: true }],
  }),
  ready('lamp-house', 'Lamp house', 'A lighthouse and its yard, with a path to the door', ['.......', '..###..', '..###..', '..###..', '...,...', '...,...'], {}, {
    biome: 'skerries',
    scenery: [{ kind: 'lighthouse', x: 2, y: 1, w: 3, h: 3 }],
    furniture: [{ type: 'crate_stack', x: 5, y: 4 }, { type: 'brazier', x: 1, y: 4 }],
  }),
  ready('hull', 'Wreck on the sand', 'Half a ship, its last watch, and what was in the hold', ['.......', '.####..', '.####..', '.......', '.......'], {}, {
    biome: 'shore',
    scenery: [{ kind: 'hull', x: 1, y: 1, w: 4, h: 2 }],
    monsters: [{ type: 'skeleton', x: 2, y: 3, band: 'crew' }, { type: 'skeleton', x: 5, y: 2, band: 'crew' }, { type: 'bone_archer', x: 1, y: 0, band: 'crew' }],
    chests: [{ x: 3, y: 0, gold: 60 }],
  }),
  // ---- the waste
  ready('slot-ledge', 'Slot canyon ledge', 'A drop on one side, an archer at the end, and loose stone for those who wait', ['.........', '.........', '.........', '.........'], {}, {
    biome: 'canyon',
    terrain: [{ type: 'chasm', x: 2, y: 1, w: 5, h: 2 }, { type: 'rubble', x: 3, y: 3, w: 3 }],
    traps: [{ x: 4, y: 0, type: 'boulder' }],
    monsters: [{ type: 'bone_archer', x: 8, y: 1, band: 'ledge' }, { type: 'orc', x: 7, y: 0, band: 'ledge' }],
    chests: [{ x: 8, y: 3, gold: 50, bounty: true }],
  }),
  ready('oasis', 'Oasis', 'A clear spring, long grass and an awning to sit under', ['.......', '.##....', '.##....', '.......', '.......'], {}, {
    biome: 'dunes',
    scenery: [{ kind: 'awning', x: 1, y: 1, w: 2, h: 2 }],
    pieces: [{ type: 'spring', x: 5, y: 2 }],
    terrain: [{ type: 'grass', x: 4, y: 1, w: 3 }, { type: 'grass', x: 4, y: 3, w: 2 }],
  }),
  ready('mirrors', 'Row of mirrors', 'Three great mirrors, and those paid to keep them turned', ['.......', '.#.#.#.', '.......', '.......'], {}, {
    biome: 'dunes',
    scenery: [{ kind: 'mirror', x: 1, y: 1 }, { kind: 'mirror', x: 3, y: 1 }, { kind: 'mirror', x: 5, y: 1 }],
    monsters: [{ type: 'cultist', x: 2, y: 2, band: 'keepers' }, { type: 'orc', x: 4, y: 2, band: 'keepers' }],
    traps: [{ x: 3, y: 2, type: 'glyph' }],
  }),
  // ---- the marches
  ready('crevasse', 'Crevasse bridge', 'Blue ice split from side to side, and boards over it', ['.........', '.........', '.........', '.........', '.........'], {}, {
    biome: 'glacier',
    terrain: [{ type: 'chasm', x: 4, y: 0, w: 2, h: 2 }, { type: 'chasm', x: 4, y: 3, w: 2, h: 2 }, { type: 'ice', x: 1, y: 1, w: 2, h: 2 }],
    pieces: [{ type: 'bridge', x: 4, y: 2, tiles: [[4, 2], [5, 2]] }],
    monsters: [{ type: 'skeleton', x: 6, y: 2, band: 'far side' }, { type: 'bone_archer', x: 8, y: 1, band: 'far side' }],
    chests: [{ x: 8, y: 4, gold: 60 }],
  }),
  ready('longhouse', 'Longhouse', 'A hall under the snow, with firewood by the door', ['.......', '.#####.', '.#####.', '.#####.', '...,...', '...,...'], {}, {
    biome: 'tundra',
    scenery: [{ kind: 'longhouse', x: 1, y: 1, w: 5, h: 3 }],
    furniture: [{ type: 'crate_stack', x: 5, y: 4 }, { type: 'brazier', x: 1, y: 5 }],
  }),
  ready('pond', 'Frozen pond', 'A chest in the middle, and no way to it that does not slide', ['.......', '.......', '.......', '.......', '.......'], {}, {
    biome: 'tundra',
    terrain: [{ type: 'ice', x: 1, y: 1, w: 5 }, { type: 'ice', x: 1, y: 2, w: 2 }, { type: 'ice', x: 4, y: 2, w: 2 }, { type: 'ice', x: 1, y: 3, w: 5 }],
    monsters: [{ type: 'hound', x: 0, y: 4, band: 'pack' }, { type: 'hound', x: 6, y: 0, band: 'pack' }],
    chests: [{ x: 3, y: 2, gold: 60, bounty: true }],
  }),
  // ---- the great wood
  ready('root-bridge', 'Root bridge', 'One root over the drop, as broad as a cart, and a web at the end of it', ['.........', '.........', '.........', '.........', '.........'], {}, {
    biome: 'greendeep',
    terrain: [{ type: 'chasm', x: 3, y: 0, w: 3, h: 2 }, { type: 'chasm', x: 3, y: 3, w: 3, h: 2 }, { type: 'web', x: 6, y: 2 }, { type: 'brambles', x: 1, y: 4 }],
    pieces: [{ type: 'bridge', x: 3, y: 2, tiles: [[3, 2], [4, 2], [5, 2]] }],
    monsters: [{ type: 'goblin_hexer', x: 8, y: 2, band: 'far roots' }, { type: 'hound', x: 7, y: 1, band: 'far roots' }],
    chests: [{ x: 8, y: 4, gold: 60 }],
  }),
  ready('mushroom-ring', 'Mushroom ring', 'Four glowing caps about a crystal that hums', ['..#..', '.....', '#...#', '.....', '..#..'], {}, {
    biome: 'mire',
    scenery: [{ kind: 'giantcap', x: 2, y: 0 }, { kind: 'giantcap', x: 0, y: 2 }, { kind: 'giantcap', x: 4, y: 2 }, { kind: 'giantcap', x: 2, y: 4 }],
    pieces: [{ type: 'mana_crystal', x: 2, y: 2 }],
    terrain: [{ type: 'mud', x: 1, y: 3 }, { type: 'mud', x: 3, y: 1 }],
  }),
  ready('idol', 'Forgotten idol', 'A stone face under moss, and a place to leave it something', ['......', '..##..', '..##..', '......', '......'], {}, {
    biome: 'greendeep',
    scenery: [{ kind: 'idol', x: 2, y: 1, w: 2, h: 2 }],
    furniture: [{ type: 'candelabrum', x: 1, y: 2 }, { type: 'candelabrum', x: 4, y: 2 }],
    pieces: [{ type: 'offering', x: 2, y: 3 }],
  }),
];
