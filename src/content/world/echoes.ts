// What the company did in the vale, felt in the campaign's chapters: a fact (./talks.ts), the chapter it
// reaches, and what is otherwise on its board. The board as written is the one of a company that never went
// there. Those without a `when` are on every board of their chapter: small puzzles, whose line is the clue.
// Texts: `echo.<id>`, said when the company comes upon it ("Because you ..."), and `tale.echo.<id>` in the
// logbook (./log.ts). Applied by engine/echoes.ts.
//
// A choice is felt either way it went, and neither way is the better one: what one brings in kind the
// other brings in peace. Only the stolen purse and the sold stone cost something: they were paid for.
//
// A game under way keeps the ids it began with, and its things by their place in these lists: once one has
// shipped, add to the end of its lists, never reorder or remove (as for a quest: engine/types.ts QuestDef).

import type { ChestDef, DoorDef, FurnitureDef, PieceDef, SidequestDef, Theme, TraderDef, TriggerDef } from '../../engine/types';
import type { TraderId } from '../traders';
import type { Condition, FolkId } from './folk';

export interface BoardChange {
  /** Rock dug out: `rows` of the map from (x, y) on (a new room's letter, with its theme). */
  dig?: { x: number; y: number; rows: string[]; theme: Theme };
  /** Added after the quest's own. */
  doors?: DoorDef[];
  chests?: ChestDef[];
  furniture?: FurnitureDef[];
  pieces?: PieceDef[];
  traders?: TraderDef[];
  sidequests?: SidequestDef[];
  /** In place of the quest's trigger of the same id. */
  trigger?: TriggerDef;
  /** The terrain that starts on these tiles is gone: a dark corner lit, a floor bailed dry. */
  clear?: Array<[number, number]>;
  /** Doors (`d<n>`) that stand open from the start, or, secret ones, that are known. */
  open?: string[];
  known?: string[];
}

export interface Echo {
  id: string;
  quest: string;
  /** None: on every board of the quest. */
  when?: Condition;
  /** Whose face stands beside the words. */
  who?: FolkId | TraderId;
  /** Told once one of these tiles was seen; none: when the trigger in `change` fires. */
  signs?: Array<[number, number]>;
  change: BoardChange;
}

const has = (...facts: string[]): Condition => ({ has: facts });

export const ECHOES: readonly Echo[] = [
  // ---- Lanterns Below
  // the family with the bed had a cellar in the ruins
  { id: 'family_cellar', quest: 'lanterns', when: has('road:family'), signs: [[3, 11]], change: { chests: [{ x: 3, y: 11, gold: 0, items: ['draught', 'lantern_oil'], finds: [] }] } },
  // the one lamp of the shrine that does not smoke: a hidden sconce, and the way it opens
  {
    id: 'lamp_smoke',
    quest: 'lanterns',
    signs: [[11, 11], [11, 12]],
    change: {
      dig: { x: 21, y: 3, rows: ['GG', 'GG', 'GG'], theme: 'shrine' },
      doors: [{ x: 21, y: 5, d: 'S', secret: true, rune: true }],
      chests: [{ x: 22, y: 3, gold: 0, bounty: true }],
      pieces: [{ type: 'sconce', x: 19, y: 10, door: 'd7', hidden: true }],
    },
  },

  // ---- The Bellfield
  {
    id: 'pell_lights',
    quest: 'bellfield',
    when: has('book:kept'),
    who: 'pell',
    signs: [[8, 1], [16, 12]],
    change: { clear: [[8, 1], [15, 11]], furniture: [{ type: 'candelabrum', x: 8, y: 1 }, { type: 'candelabrum', x: 16, y: 12 }] },
  },
  { id: 'pell_parcel', quest: 'bellfield', when: has('book:burned'), who: 'pell', signs: [[8, 13]], change: { chests: [{ x: 8, y: 13, gold: 0, items: ['draught', 'holy_water'], finds: [] }] } },
  { id: 'stone_quiet', quest: 'bellfield', when: has('stone:given'), who: 'priest', change: { trigger: { id: 'bell', when: { kind: 'round', n: 7 }, spawn: [] } } },
  {
    id: 'stone_cold',
    quest: 'bellfield',
    when: has('stone:sold'),
    who: 'priest',
    change: {
      trigger: {
        id: 'bell',
        when: { kind: 'round', n: 5 },
        spawn: [
          { type: 'rattling_bones', x: 1, y: 6 },
          { type: 'rattling_bones', x: 1, y: 7 },
          { type: 'rattling_bones', x: 1, y: 8 },
        ],
      },
    },
  },

  // ---- The Chained Cartographer
  { id: 'perrin_bar', quest: 'cartographer', when: has('won:burners'), signs: [[11, 14]], change: { open: ['d8'] } },

  // ---- The Rope Galleries
  { id: 'pip_trades', quest: 'galleries', when: has('road:axle'), who: 'peddler', signs: [[17, 6]], change: { traders: [{ trader: 'peddler', x: 17, y: 6 }] } },
  {
    id: 'pip_cousins',
    quest: 'galleries',
    when: { has: ['road:robbed'], not: ['road:squared'] },
    who: 'peddler',
    change: {
      trigger: {
        id: 'climbers',
        when: { kind: 'round', n: 7 },
        spawn: [
          { type: 'hatchet_orc', x: 17, y: 13 },
          { type: 'mudcreek_goblin', x: 15, y: 13 },
        ],
        message: 'msg.galleries.climbers',
      },
    },
  },
  { id: 'grey_wolf', quest: 'galleries', when: has('road:wolf'), change: { trigger: { id: 'hounds', when: { kind: 'round', n: 5 }, spawn: [{ type: 'orc', x: 21, y: 13 }], message: 'msg.hounds' } } },

  // ---- Hall of Cinders
  // the wall Odo does not trust
  { id: 'perrin_chalk', quest: 'cinders', when: has('paid:supper'), who: 'odo', signs: [[6, 15]], change: { known: ['d10'] } },

  // ---- The Sunken Quarter
  { id: 'wendle_bells', quest: 'sunken', when: has('wendle:told'), who: 'wendle', change: { trigger: { id: 'bells', when: { kind: 'round', n: 8 }, spawn: [] } } },
  { id: 'wendle_apples', quest: 'sunken', when: has('wendle:spared'), who: 'wendle', signs: [[6, 4]], change: { chests: [{ x: 6, y: 4, gold: 0, items: ['draught', 'holy_water'], finds: [] }] } },

  // ---- The Drowned Archive
  { id: 'house_buckets', quest: 'archive', when: has('built:houses'), who: 'keeper', signs: [[5, 9], [14, 14]], change: { clear: [[5, 9], [13, 14]] } },
  // three fires of five: where one comes in, where one reads, where the dead lie
  {
    id: 'three_fires',
    quest: 'archive',
    signs: [[8, 2], [10, 3]],
    change: {
      dig: { x: 20, y: 2, rows: ['ZZZ', 'ZZZ', 'ZZZ'], theme: 'library' },
      doors: [{ x: 21, y: 4, d: 'S', portcullis: true }],
      chests: [{ x: 22, y: 2, gold: 0, bounty: true }],
      furniture: [{ type: 'brazier', x: 18, y: 1 }, { type: 'brazier', x: 19, y: 13 }],
      sidequests: [{ id: 'three_fires', kind: 'braziers', x: 22, y: 2, braziers: ['f8', 'f9', 'f10'], vault: 'd10', gold: 0 }],
    },
  },

  // ---- The Falling Hall
  { id: 'giant_grille', quest: 'fallinghall', when: has('road:giant'), signs: [[4, 3]], change: { open: ['d3'] } },

  // ---- Throne of the Hollow King
  { id: 'ralf_truth', quest: 'throne', when: has('aldith:truth'), who: 'reeve', change: { trigger: { id: 'revenant', when: { kind: 'round', n: 8 }, spawn: [], message: 'msg.revenant' } } },
  { id: 'ralf_kind', quest: 'throne', when: has('aldith:kind'), who: 'reeve', signs: [[7, 17]], change: { chests: [{ x: 7, y: 17, gold: 0, items: ['draught', 'draught'], finds: [] }] } },
];

/** What a company may remember of the vale as it goes down: nothing, every good turn and hard truth, or the other way each time (for measuring and the developer drawer). */
export const PASTS: Record<'none' | 'good' | 'other', readonly string[]> = {
  none: [],
  good: ['stone:given', 'book:kept', 'wendle:told', 'aldith:truth', 'road:family', 'road:axle', 'road:wolf', 'road:giant', 'won:burners', 'paid:supper', 'built:houses'],
  other: ['stone:sold', 'book:burned', 'wendle:spared', 'aldith:kind', 'road:robbed'],
};
