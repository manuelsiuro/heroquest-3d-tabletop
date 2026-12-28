import { QuestDef } from '../../engine/types';

/** Tutorial: open doors, fight, search, reach the stairs. */
export const ASHGATE: QuestDef = {
  id: 'ashgate',
  order: 0,
  tutorial: true,
  map: [
    '#################',
    '#AAAA#####BBBBB##',
    '#AAAA.....BBBBB##',
    '#AAAA####.BBBBB##',
    '#AAAA####.BBBBB##',
    '#########.#######',
    '#########.CCCCCC#',
    '#########.CCCCCC#',
    '#########.CCCCCC#',
    '#########.CCCCCC#',
    '#################',
  ],
  themes: { A: 'hall', B: 'cell', C: 'crypt' },
  biome: 'gate',
  habitats: ['warrens', 'crypts'],
  start: [
    [2, 2],
    [3, 2],
    [2, 3],
    [3, 3],
  ],
  exit: [15, 9],
  doors: [
    { x: 4, y: 2, d: 'E' },
    { x: 9, y: 3, d: 'E' },
    { x: 9, y: 7, d: 'E' },
  ],
  monsters: [
    // the first fights are always goblins, as the tips say
    { type: 'mudcreek_goblin', x: 7, y: 2, fixed: true },
    { type: 'mudcreek_goblin', x: 12, y: 3, fixed: true },
    { type: 'skeleton', x: 12, y: 8 },
  ],
  chests: [{ x: 14, y: 1, gold: 30, items: ['draught'], finds: ['watchmans_helm'] }],
  furniture: [
    { type: 'table', x: 11, y: 1, w: 2 },
    { type: 'brazier', x: 1, y: 1 },
    { type: 'sarcophagus', x: 13, y: 6, w: 2, rot: 1 },
    { type: 'brazier', x: 10, y: 1 },
  ],
  traps: [{ x: 9, y: 5, type: 'spear' }],
  // fallen stones in the ruined gatehouse (light: this is the tutorial)
  terrain: [
    { type: 'rubble', x: 13, y: 2 },
    { type: 'rubble', x: 14, y: 3 },
    { type: 'rubble', x: 11, y: 9 },
    // old bones before the tomb: they crunch underfoot
    { type: 'bones', x: 13, y: 7, w: 2 },
  ],
  // a powder barrel beside the cell's guard: a lesson in striking from afar
  // and the gatehouse's own spring, for whoever the goblins hurt
  pieces: [
    { type: 'barrel', x: 13, y: 4 },
    { type: 'spring', x: 10, y: 4 },
  ],
  objective: { kind: 'escape' },
  wanderer: 'mudcreek_goblin',
  reward: 100,
};
