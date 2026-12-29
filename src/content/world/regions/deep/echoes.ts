// What the company did in the Greendeep, felt in its chapters (as ../../echoes.ts).

import type { Echo } from '../../echoes';
import type { Condition } from '../../folk';

const has = (...facts: string[]): Condition => ({ has: facts });

export const ECHOES: readonly Echo[] = [
  // ---- The Drowned Steps
  { id: 'duchess_steps', quest: 'drownedsteps', when: has('won:toadmere'), who: 'toadcatcher', signs: [[2, 6]], change: { chests: [{ x: 2, y: 6, gold: 0, items: ['draught', 'lantern_oil'], finds: [] }] } },

  // ---- The Weeping Wood
  { id: 'sleeper_basket', quest: 'weepingwood', when: has('road:sleeper'), signs: [[14, 9]], change: { chests: [{ x: 14, y: 9, gold: 0, items: ['poultice', 'poultice'], finds: [] }] } },

  // ---- The Spore Hall
  // smoke goes where there is a way
  { id: 'bee_smoke', quest: 'sporehall', when: has('paid:dust'), who: 'beekeeper', signs: [[17, 5]], change: { known: ['d9'] } },

  // ---- The Idol Way
  { id: 'porter_sits', quest: 'idolway', when: has('road:porter'), change: { trigger: { id: 'fourth', when: { kind: 'round', n: 4 }, spawn: [] } } },

  // ---- The Seed Vault
  { id: 'vine_ropes', quest: 'seedvault', when: has('won:vinebridge'), who: 'boughwarden', signs: [[12, 7]], change: { open: ['d9'] } },
  // the lamp of the hunters' room is no lamp: a hidden sconce, and the way it opens
  {
    id: 'one_lamp',
    quest: 'seedvault',
    signs: [[4, 9], [4, 10]],
    change: {
      dig: { x: 1, y: 13, rows: ['ZZZ', 'ZZZ', 'ZZZ'], theme: 'shrine' },
      doors: [{ x: 4, y: 14, d: 'W', secret: true, rune: true }],
      chests: [{ x: 1, y: 14, gold: 0, bounty: true }],
      pieces: [{ type: 'sconce', x: 26, y: 5, door: 'd15', hidden: true }],
    },
  },

  // ---- The Last Heartwood
  // the board that was cut up for pillows, or went home
  { id: 'pillow_shift', quest: 'heartwood', when: has('log:pillows'), who: 'herbwife', change: { trigger: { id: 'shift', when: { kind: 'round', n: 7 }, spawn: [] } } },
  { id: 'grove_rain', quest: 'heartwood', when: has('log:returned'), signs: [[19, 10], [20, 10]], change: { clear: [[19, 9], [20, 10]] } },
  { id: 'two_names', quest: 'heartwood', when: has('slip:read'), who: 'forgetter', signs: [[4, 9]], change: { chests: [{ x: 4, y: 9, gold: 0, items: ['draught', 'holy_water'], finds: [] }] } },
  { id: 'old_hands', quest: 'heartwood', when: has('slip:burned'), who: 'forgetter', signs: [[20, 8]], change: { pieces: [{ type: 'barrel', x: 20, y: 8 }, { type: 'barrel', x: 23, y: 12 }] } },

  // ---- The Root Throne
  { id: 'grain_path', quest: 'rootthrone', when: has('seed:sown'), who: 'grafter', signs: [[9, 9], [17, 9]], change: { clear: [[10, 8], [15, 8], [9, 9], [17, 9]] } },
  { id: 'grain_quiet', quest: 'rootthrone', when: has('seed:sealed'), who: 'rootsinger', change: { trigger: { id: 'called', when: { kind: 'round', n: 5 }, spawn: [] } } },
];
