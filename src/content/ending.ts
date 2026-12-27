// How the campaign ends: what becomes of the king's ledger, and an epilogue of short cards, each told
// as the company's facts have it (content/world/talks.ts says what those are). Texts: `epilogue.<card>`
// is a card's title, `epilogue.<card>.<line>` a line; `opening.<page>` and `.text` the prologue's pages.

import type { HeroClass } from '../engine/types';
import type { Condition, FolkId } from './world/folk';
import type { PlaceId } from './world/places';

/** What the company does with the ledger (the fact `ledger:<way>`), and who speaks for it. */
export const LEDGER_WAYS = ['burned', 'read', 'kept'] as const;
export type LedgerWay = (typeof LEDGER_WAYS)[number];
export const LEDGER_VOICE: Record<LedgerWay, FolkId> = { burned: 'keeper', read: 'wendle', kept: 'archivist' };

/** The gold from which a company comes home rich: its facts then hold `purse:full`. */
export const FULL_PURSE = 800;

export interface EndingLine {
  id: string;
  when?: Condition;
  /** Told of another place than the card's. */
  at?: PlaceId;
}

export interface EndingCard {
  id: string;
  /** Where the map looks meanwhile, and the hour there (0 morning … 3 night). */
  at: PlaceId;
  watch: number;
  /** Whose picture stands beside the words. */
  face?: FolkId | 'peddler';
  /** Of each list the first line that holds is told: the first list always has one, the others may have nothing to say. */
  tells: ReadonlyArray<readonly EndingLine[]>;
  /** What becomes of each hero, told the same way (`bond:<pair>`: two who had their last talk by the fire, ./fireside.ts). */
  heroes?: Record<HeroClass, readonly EndingLine[]>;
}

export const EPILOGUE: readonly EndingCard[] = [
  {
    id: 'ledger',
    at: 'lastlight',
    watch: 3,
    face: 'archivist',
    tells: [[
      { id: 'burned', when: { has: ['ledger:burned'] } },
      { id: 'read', when: { has: ['ledger:read'] }, at: 'ashgate' },
      { id: 'kept', at: 'archive' },
    ]],
  },
  {
    id: 'aldith',
    at: 'crown',
    watch: 2,
    face: 'reeve',
    tells: [[
      { id: 'truth', when: { has: ['aldith:truth'] } },
      // what she was not told: burned with the rest, called out at the gate, or lying in a library
      // (`page:saved`: that page never was in the fire)
      { id: 'kind_burned', when: { has: ['aldith:kind', 'ledger:burned'], not: ['page:saved'] } },
      { id: 'kind_read', when: { has: ['aldith:kind', 'ledger:read'] } },
      { id: 'kind_kept', when: { has: ['aldith:kind'] } },
      { id: 'untold', when: { has: ['won:tally'] }, at: 'alderwick' },
      { id: 'beacon', when: { has: ['won:crown'] } },
      { id: 'dark', when: { has: ['met:reeve'] } },
      { id: 'never', at: 'alderwick' },
    ]],
  },
  {
    id: 'wendle',
    at: 'bellfield',
    watch: 0,
    face: 'wendle',
    tells: [[{ id: 'told', when: { has: ['wendle:told'] } }, { id: 'spared', when: { has: ['wendle:spared'] } }, { id: 'asked' }]],
  },
  {
    id: 'pell',
    at: 'lastlight',
    watch: 2,
    face: 'pell',
    tells: [[{ id: 'burned', when: { has: ['book:burned'] }, at: 'alderwick' }, { id: 'kept', when: { has: ['book:kept'] }, at: 'sisters' }, { id: 'shut' }]],
  },
  {
    id: 'lastlight',
    at: 'lastlight',
    watch: 1,
    face: 'keeper',
    tells: [
      [{ id: 'houses', when: { has: ['built:houses'] } }, { id: 'bread', when: { has: ['paid:flour'] } }, { id: 'tents', when: { has: ['met:keeper'] } }, { id: 'never' }],
      [
        { id: 'names_read', when: { has: ['built:names', 'ledger:read'] } },
        { id: 'names_burned', when: { has: ['built:names', 'ledger:burned'] } },
        { id: 'names', when: { has: ['built:names'] } },
      ],
    ],
  },
  {
    id: 'stone',
    at: 'sisters',
    watch: 3,
    face: 'priest',
    tells: [[
      { id: 'given', when: { has: ['stone:given'] } },
      { id: 'sold', when: { has: ['stone:sold'] } },
      { id: 'pocket', when: { has: ['won:sisters'] } },
      { id: 'never' },
    ]],
  },
  {
    id: 'works',
    at: 'alderwick',
    watch: 1,
    face: 'innkeeper',
    tells: [[
      { id: 'roof', when: { has: ['built:roof'] } },
      { id: 'palisade', when: { has: ['built:palisade'] } },
      { id: 'same', when: { has: ['met:innkeeper'] } },
      { id: 'same', when: { has: ['met:reeve'] } },
      { id: 'never' },
    ]],
  },
  {
    id: 'roads',
    at: 'pass',
    watch: 0,
    face: 'peddler',
    tells: [
      [
        { id: 'open', when: { has: ['won:pass', 'won:wolves'] } },
        { id: 'howl', when: { has: ['won:pass'] } },
        { id: 'toll', when: { has: ['won:wolves'] } },
        { id: 'shut' },
      ],
      [{ id: 'axle', when: { has: ['road:axle'] } }, { id: 'squared', when: { has: ['road:squared'] } }, { id: 'robbed', when: { has: ['road:robbed'] } }],
      [{ id: 'family', when: { has: ['road:family'] } }, { id: 'giant', when: { has: ['road:giant'] } }],
    ],
  },
  {
    id: 'heroes',
    at: 'throne',
    watch: 0,
    tells: [[{ id: 'four' }]],
    heroes: {
      sellsword: [{ id: 'kaela_robbed', when: { has: ['road:robbed'], not: ['road:squared'] } }, { id: 'kaela_linnet', when: { has: ['bond:sellsword.ranger'] } }, { id: 'kaela_rich', when: { has: ['purse:full'] } }, { id: 'kaela' }],
      runesmith: [
        { id: 'brannoc_ford', when: { has: ['bond:sellsword.runesmith'] } },
        { id: 'brannoc_names', when: { has: ['built:names'] } },
        { id: 'brannoc_works', when: { has: ['built:palisade'] } },
        { id: 'brannoc_works', when: { has: ['built:houses'] } },
        { id: 'brannoc' },
      ],
      ranger: [{ id: 'sylwen_nine', when: { has: ['bond:ranger.arcanist'] } }, { id: 'sylwen_wolf', when: { has: ['road:wolf'] } }, { id: 'sylwen_wood', when: { has: ['won:wolves'] } }, { id: 'sylwen' }],
      arcanist: [{ id: 'maelis_letter', when: { has: ['bond:sellsword.arcanist'] } }, { id: 'maelis_burned', when: { has: ['ledger:burned'] } }, { id: 'maelis_read', when: { has: ['ledger:read'] } }, { id: 'maelis_kept' }],
    },
  },
];

/** The pages a new campaign opens on. */
export const OPENING = ['fall', 'spring', 'four'] as const;
/** The page a company that has begun again opens on. */
export const OPENING_AGAIN = ['again'] as const;
