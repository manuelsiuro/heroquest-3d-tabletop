import { QuestDef } from '../../engine/types';

/** A drowned town quarter: fetch the ledger from the counting house before the water rises over the quay. */
export const SUNKEN: QuestDef = {
  id: 'sunken',
  order: 6,
  map: [
    '########################',
    '#AAAA#BBBBB#..#CCCCCCCC#',
    '#AAAA#BBBBB#..#CCCCCCCC#',
    '#AAAA#BBBBB#..#CCCCCCCC#',
    '#AAAA#BBBBB#..#CCCCCCCC#',
    '#AAAA#BBBBB#..#CCCCCCCC#',
    '#AAAA..................#',
    '#AAAA..................#',
    '######DDDDD#..#EEEEGGGG#',
    '#FFFFFDDDDD#..#EEEEGGGG#',
    '#FFFFFDDDDD#..#EEEEGGGG#',
    '#FFFFFDDDDD#..#EEEEGGGG#',
    '#FFFFFDDDDD#..#EEEEGGGG#',
    '#FFFFFDDDDD#..#EEEEGGGG#',
    '########################',
  ],
  // the dry quay, a chandler's, the guildhall, the tannery, the counting house and its vault, a cellar
  themes: { A: 'hall', B: 'cell', C: 'hall', D: 'flooded', E: 'library', F: 'cell', G: 'flooded' },
  biome: 'sunken',
  habitats: ['shoals', 'swamp', 'slimes'],
  start: [
    [2, 2],
    [3, 2],
    [2, 3],
    [3, 3],
  ],
  exit: [1, 7],
  doors: [
    { x: 4, y: 6, d: 'E' },
    { x: 8, y: 5, d: 'S' },
    { x: 18, y: 5, d: 'S' },
    { x: 8, y: 8, d: 'N' },
    { x: 5, y: 11, d: 'E' },
    { x: 16, y: 8, d: 'N' },
    { x: 18, y: 10, d: 'E' },
    { x: 21, y: 8, d: 'N' },
  ],
  monsters: [
    { type: 'foamhair_siren', x: 9, y: 7 },
    { type: 'ghoul', x: 13, y: 3 },
    { type: 'spitgland_slug', x: 9, y: 2 },
    // Prince Gulliver Croak, holding court in the guildhall
    { type: 'crownlet_bullfrog', x: 20, y: 3, fixed: true },
    { type: 'spitgland_slug', x: 8, y: 11 },
    { type: 'spitgland_slug', x: 16, y: 12 },
    { type: 'ghoul', x: 21, y: 6 },
    { id: 'reeve', type: 'peatbound_dead', x: 20, y: 11, name: 'boss.reeve', body: 4, atk: 3, def: 2, boss: true },
    { type: 'spitgland_slug', x: 3, y: 11 },
  ],
  chests: [
    { id: 'ledger_chest', x: 22, y: 13, gold: 120, relic: 'drowned_ledger' },
    { x: 10, y: 1, gold: 70, items: ['draught'], finds: ['tidefork'] },
    { x: 1, y: 13, gold: 60, items: ['holy_water'], kind: 'strongbox', locked: true, valuables: ['coin_purse', 'moonstone'] },
  ],
  furniture: [
    { type: 'table', x: 16, y: 10, w: 2 },
    { type: 'bookcase', x: 15, y: 13, w: 2 },
    { type: 'table', x: 19, y: 2, w: 2 },
    { type: 'well', x: 7, y: 3 },
    { type: 'rubble', x: 10, y: 10 },
    { type: 'brazier', x: 1, y: 1 },
    { type: 'brazier', x: 22, y: 1 },
  ],
  traps: [
    { x: 6, y: 7, type: 'pit' },
    { x: 16, y: 9, type: 'spear' },
  ],
  // the streets stand in black water; the low houses are half under it
  terrain: [
    { type: 'water', x: 7, y: 7, w: 16 },
    { type: 'water', x: 12, y: 1, w: 2, h: 5 },
    { type: 'water', x: 12, y: 8, w: 2, h: 6 },
    { type: 'water', x: 14, y: 6, w: 4 },
    { type: 'water', x: 6, y: 11, w: 5, h: 3 },
    { type: 'water', x: 19, y: 10, w: 2, h: 4 },
    { type: 'water', x: 15, y: 4, w: 3, h: 2 },
    { type: 'rubble', x: 2, y: 10, w: 2 },
    { type: 'dark', x: 21, y: 11, w: 2, h: 2 },
  ],
  // powder barrels stacked on the quay, a chandelier over the counting tables
  pieces: [
    { type: 'barrel', x: 4, y: 1 },
    { type: 'barrel', x: 1, y: 5 },
    { type: 'chandelier', x: 16, y: 11 },
  ],
  objective: { kind: 'retrieve', relic: 'drowned_ledger' },
  wanderer: 'rattling_bones',
  triggers: [
    {
      id: 'rising',
      when: { kind: 'every', n: 3, from: 4 },
      spawn: [],
      flood: { spread: 5, chill: 1 },
      message: 'msg.sunken.rising',
    },
    {
      id: 'bells',
      when: { kind: 'round', n: 8 },
      spawn: [
        { type: 'rattling_bones', x: 22, y: 7 },
        { type: 'rattling_bones', x: 22, y: 6 },
      ],
      message: 'msg.sunken.bells',
    },
  ],
  prize: 'strongbox_rune',
  // still trading on the dry quay
  traders: [{ trader: 'peddler', x: 1, y: 4 }],
  reward: 325,
};
