// What the company did in the White Marches, felt in their chapters (as ../../echoes.ts).

import type { Echo } from '../../echoes';
import type { Condition } from '../../folk';

const has = (...facts: string[]): Condition => ({ has: facts });

export const ECHOES: readonly Echo[] = [
  // ---- The Still Mill
  { id: 'gate_light', quest: 'stillmill', when: has('lit:snowgate'), signs: [[16, 10]], change: { clear: [[16, 10]], furniture: [{ type: 'candelabrum', x: 16, y: 9 }] } },
  // the fortieth stroke on the wall of the long room, and the candle under it
  {
    id: 'mill_tally',
    quest: 'stillmill',
    signs: [[16, 13], [16, 12]],
    change: {
      dig: { x: 21, y: 1, rows: ['VV', 'VV', 'VV'], theme: 'cell' },
      doors: [{ x: 20, y: 2, d: 'E', secret: true, rune: true }],
      chests: [{ x: 22, y: 1, gold: 0, bounty: true }],
      pieces: [{ type: 'sconce', x: 16, y: 13, door: 'd14', hidden: true }],
    },
  },

  // ---- The Ice Nave
  {
    id: 'beds_burned',
    quest: 'icenave',
    when: has('beds:burned'),
    who: 'hearthkeeper',
    signs: [[2, 2], [23, 2]],
    change: { clear: [[1, 2], [23, 2]], furniture: [{ type: 'candelabrum', x: 1, y: 2 }, { type: 'candelabrum', x: 24, y: 2 }] },
  },
  { id: 'beds_left', quest: 'icenave', when: has('beds:left'), who: 'hearthkeeper', signs: [[15, 14]], change: { chests: [{ x: 15, y: 14, gold: 0, items: ['draught', 'holy_water'], finds: [] }] } },

  // ---- Those Who Sleep
  { id: 'stag_leads', quest: 'sleepers', when: has('stag:spared'), who: 'trapper', change: { trigger: { id: 'diggers', when: { kind: 'round', n: 6 }, spawn: [] } } },
  {
    id: 'stag_gone',
    quest: 'sleepers',
    when: has('stag:hunted'),
    who: 'trapper',
    change: {
      trigger: {
        id: 'diggers',
        when: { kind: 'round', n: 5 },
        spawn: [
          { type: 'orc', x: 25, y: 5, atk: 5, body: 2 },
          { type: 'orc', x: 25, y: 11, atk: 5, body: 2 },
          { type: 'goblin', x: 24, y: 4, atk: 4 },
        ],
        message: 'msg.sleepers.diggers',
      },
    },
  },
  { id: 'bear_dug', quest: 'sleepers', when: has('road:bear'), signs: [[4, 14]], change: { chests: [{ x: 4, y: 14, gold: 0, items: ['draught', 'poultice'], finds: [] }] } },

  // ---- The Skywatch
  { id: 'post_path', quest: 'skywatch', when: has('road:post'), signs: [[19, 13], [19, 5]], change: { clear: [[19, 13], [20, 10], [19, 5]] } },
  { id: 'stove_left', quest: 'skywatch', when: has('road:stove'), signs: [[8, 17]], change: { chests: [{ x: 8, y: 17, gold: 0, items: ['draught', 'lantern_oil'], finds: [] }] } },

  // ---- The Frozen Fleet
  { id: 'verse_rowed', quest: 'frozenfleet', when: has('verse:sung'), who: 'skald', change: { trigger: { id: 'rowers', when: { kind: 'round', n: 8 }, spawn: [] } } },
  { id: 'verse_ring', quest: 'frozenfleet', when: has('verse:hushed'), who: 'skald', signs: [[2, 9]], change: { chests: [{ x: 2, y: 9, gold: 0, items: ['draught', 'holy_water'], finds: [] }] } },

  // ---- The Winter Keep
  { id: 'letter_read', quest: 'winterkeep', when: has('letter:given'), who: 'housecarl', change: { trigger: { id: 'housecarls', when: { kind: 'round', n: 7 }, spawn: [] } } },
  { id: 'letter_ash', quest: 'winterkeep', when: has('letter:burned'), who: 'housecarl', signs: [[4, 18]], change: { chests: [{ x: 4, y: 18, gold: 0, items: ['draught', 'draught'], finds: [] }] } },
  // three fires of six: the kitchen's, the housecarls', and the small one by the beds
  {
    id: 'night_fires',
    quest: 'winterkeep',
    signs: [[2, 14], [3, 14]],
    change: {
      dig: { x: 7, y: 15, rows: ['VVV', 'VVV'], theme: 'cell' },
      doors: [{ x: 9, y: 14, d: 'S', portcullis: true }],
      chests: [{ x: 7, y: 16, gold: 0, bounty: true }],
      furniture: [{ type: 'brazier', x: 1, y: 3 }],
      sidequests: [{ id: 'night_fires', kind: 'braziers', x: 7, y: 16, braziers: ['f10', 'f12', 'f15'], vault: 'd22', gold: 0 }],
    },
  },
];
