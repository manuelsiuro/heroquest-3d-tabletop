// What the company did in the Amber Waste, felt in its chapters (as ../../echoes.ts).

import type { Echo } from '../../echoes';
import type { Condition } from '../../folk';

const has = (...facts: string[]): Condition => ({ has: facts });

export const ECHOES: readonly Echo[] = [
  // ---- The Glass Kilns: the night shift, paid by the cup
  { id: 'cup_shift', quest: 'glasskiln', when: has('cup:shown'), who: 'porter', change: { trigger: { id: 'shift', when: { kind: 'round', n: 9 }, spawn: [] } } },
  {
    id: 'cup_guards',
    quest: 'glasskiln',
    when: has('cup:sold'),
    who: 'waterseller',
    change: {
      trigger: {
        id: 'shift',
        when: { kind: 'round', n: 6 },
        spawn: [
          { type: 'mudcreek_goblin', x: 1, y: 6 },
          { type: 'hatchet_orc', x: 1, y: 7 },
          { type: 'hatchet_orc', x: 1, y: 8 },
        ],
      },
    },
  },

  // ---- The Sand Gate
  { id: 'lamps_ledge', quest: 'sandgate', when: has('built:waylamps'), who: 'wellwarden', signs: [[2, 13], [1, 14]], change: { clear: [[1, 13], [2, 13]], furniture: [{ type: 'candelabrum', x: 3, y: 12 }] } },

  // ---- The Mirror Field
  // the cloths of Sunfold, hung over the first posts by those who had learnt whose mirrors they were
  { id: 'cullet_cloths', quest: 'mirrorfield', when: has('cullet:told'), who: 'wellwarden', signs: [[6, 16], [20, 16]], change: { clear: [[6, 16], [16, 16], [11, 13], [15, 13]] } },
  { id: 'cullet_crate', quest: 'mirrorfield', when: has('cullet:kept'), who: 'glasswright', signs: [[9, 19]], change: { chests: [{ x: 9, y: 19, gold: 0, items: ['draught', 'glare_powder'], finds: [] }] } },

  // ---- The Still Tomb
  { id: 'yoke_rope', quest: 'stilltomb', when: has('yoke:truth'), who: 'porter', change: { trigger: { id: 'bell', when: { kind: 'round', n: 9 }, spawn: [] } } },
  { id: 'yoke_jars', quest: 'stilltomb', when: has('yoke:kind'), who: 'caravaner', signs: [[13, 19]], change: { chests: [{ x: 13, y: 19, gold: 0, items: ['draught', 'holy_water'], finds: [] }] } },
  // the one lamp bracket of the ring walk that is not dusty: what the nurse kept for the child's next birthday
  {
    id: 'ninth_lamp',
    quest: 'stilltomb',
    signs: [[5, 13], [5, 12]],
    change: {
      dig: { x: 19, y: 8, rows: ['GGG', 'GGG'], theme: 'shrine' },
      doors: [{ x: 19, y: 8, d: 'W', secret: true, rune: true }],
      chests: [{ x: 21, y: 8, gold: 0, bounty: true }],
      pieces: [{ type: 'sconce', x: 4, y: 13, door: 'd9', hidden: true }],
    },
  },

  // ---- The Court of the Dial
  { id: 'cloths_court', quest: 'dialcourt', when: has('built:shadecloth'), who: 'wellwarden', signs: [[9, 9], [17, 9]], change: { clear: [[9, 9], [17, 9]] } },
  { id: 'scorpion_gate', quest: 'dialcourt', when: has('road:scorpion'), change: { trigger: { id: 'west', when: { kind: 'round', n: 7 }, spawn: [{ type: 'brandmask_summoner', x: 3, y: 13 }] } } },

  // ---- The Noon Throne
  { id: 'girl_door', quest: 'noonthrone', when: has('road:girl'), signs: [[5, 8]], change: { known: ['d2'] } },
];
