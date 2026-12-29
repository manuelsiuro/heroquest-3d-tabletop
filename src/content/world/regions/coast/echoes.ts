// What the company did on the Wrack Coast, felt in its chapters (as ../../echoes.ts). Only the pilfered cart and the
// sold daybook cost something: they were paid for.

import type { Echo } from '../../echoes';
import type { Condition } from '../../folk';

const has = (...facts: string[]): Condition => ({ has: facts });

export const ECHOES: readonly Echo[] = [
  // ---- The Rope Works
  // the drum that is still full: behind it a sconce, and what it opens, between the tar house and the counting room
  {
    id: 'full_drum',
    quest: 'ropewalk',
    signs: [[21, 1], [22, 1]],
    change: {
      dig: { x: 13, y: 1, rows: ['FFF', 'FFF', 'FFF'], theme: 'cell' },
      doors: [{ x: 14, y: 3, d: 'S', secret: true, rune: true }],
      chests: [{ x: 14, y: 1, gold: 0, bounty: true }],
      pieces: [{ type: 'sconce', x: 28, y: 2, door: 'd9', hidden: true }],
    },
  },

  // ---- The Wreckers' Cove
  { id: 'key_basket', quest: 'wreckers', when: has('key:asked'), who: 'lampwright', signs: [[10, 3]], change: { chests: [{ x: 10, y: 3, gold: 0, items: ['draught', 'lantern_oil'], finds: [] }] } },
  { id: 'key_lamp', quest: 'wreckers', when: has('key:returned'), who: 'harbourmaster', signs: [[15, 8], [16, 8]], change: { clear: [[15, 8]], furniture: [{ type: 'candelabrum', x: 16, y: 8 }] } },

  // ---- Old Port
  { id: 'cart_stall', quest: 'brinehall', when: has('road:cart'), who: 'peddler', signs: [[9, 5]], change: { traders: [{ trader: 'peddler', x: 9, y: 5 }] } },
  {
    id: 'cart_word',
    quest: 'brinehall',
    when: has('road:pilfered'),
    who: 'peddler',
    change: { trigger: { id: 'clerks', when: { kind: 'round', n: 6 }, spawn: [{ type: 'peatbound_dead', x: 1, y: 5 }, { type: 'peatbound_dead', x: 26, y: 5 }] } },
  },

  // ---- The Prison Hulk
  { id: 'strake_bolt', quest: 'hulk', when: has('strake:named'), who: 'netwife', signs: [[16, 4], [16, 5]], change: { open: ['d5', 'd6'] } },
  { id: 'strake_box', quest: 'hulk', when: has('strake:covered'), who: 'wrecker', signs: [[24, 3]], change: { chests: [{ x: 24, y: 3, gold: 0, items: ['draught', 'poultice'], finds: [] }] } },

  // ---- The Deep
  { id: 'book_rest', quest: 'kelpdeep', when: has('daybook:read'), who: 'bellringer', change: { trigger: { id: 'row', when: { kind: 'round', n: 9 }, spawn: [] } } },
  {
    id: 'book_sold',
    quest: 'kelpdeep',
    when: has('daybook:sold'),
    who: 'chandler',
    change: { trigger: { id: 'row', when: { kind: 'round', n: 7 }, spawn: [{ type: 'peatbound_dead', x: 28, y: 12 }, { type: 'peatbound_dead', x: 21, y: 11 }] } },
  },
  { id: 'seal_gift', quest: 'kelpdeep', when: has('road:seal'), signs: [[18, 11]], change: { chests: [{ x: 18, y: 11, gold: 0, items: ['draught', 'holy_water'], finds: [] }] } },

  // ---- The Patience
  { id: 'sail_names', quest: 'fathom', when: has('tapes:sewn'), who: 'netwife', change: { trigger: { id: 'muster', when: { kind: 'round', n: 5 }, spawn: [{ type: 'rattling_bones', x: 5, y: 10 }] } } },
  { id: 'ash_flask', quest: 'fathom', when: has('tapes:burned'), who: 'netwife', signs: [[11, 18]], change: { chests: [{ x: 11, y: 18, gold: 0, items: ['draught', 'draught', 'holy_water'], finds: [] }] } },
];
