// How the campaign of the Wrack Coast ends: what becomes of the bell, and its epilogue (as content/ending.ts).

import type { EndingCard } from '../../../ending';
import type { FolkId } from '../../folk';
import type { RegionEnding } from '../../region';
import { BELL_WAYS } from './talks';

/** Who speaks for each way: the one who has the names, the one who would sleep again, and the one who has a boat. */
const VOICE: Record<(typeof BELL_WAYS)[number], FolkId> = { told: 'bellringer', silenced: 'harbourmaster', given: 'ferryman' };

const CARDS: readonly EndingCard[] = [
  {
    id: 'coast_bell',
    at: 'saltchapel',
    watch: 2,
    face: 'bellringer',
    tells: [[
      { id: 'told', when: { has: ['bell:told'] } },
      { id: 'silenced', when: { has: ['bell:silenced'] }, at: 'fathom' },
      { id: 'given', at: 'saltmere' },
    ]],
  },
  {
    id: 'coast_thole',
    at: 'lampfall',
    watch: 3,
    face: 'harbourmaster',
    tells: [
      [
        { id: 'told_asked', when: { has: ['bell:told', 'key:asked'] } },
        { id: 'told', when: { has: ['bell:told'] } },
        { id: 'silenced_returned', when: { has: ['bell:silenced', 'key:returned'] } },
        { id: 'silenced', when: { has: ['bell:silenced'] } },
        { id: 'given', at: 'saltmere' },
      ],
      [{ id: 'counted', when: { has: ['road:counted'] } }, { id: 'misled', when: { has: ['road:misled'] } }],
    ],
  },
  {
    id: 'coast_minnow',
    at: 'bottle',
    watch: 0,
    face: 'saltchild',
    tells: [
      [
        { id: 'boat', when: { has: ['won:starboat', 'bell:told'] }, at: 'saltmere' },
        { id: 'boat_quiet', when: { has: ['won:starboat'] }, at: 'saltmere' },
        { id: 'letters', when: { has: ['met:saltchild'] } },
        { id: 'never' },
      ],
      [{ id: 'crab', when: { has: ['won:clawpit'] } }],
    ],
  },
  {
    id: 'coast_dorcas',
    at: 'gullrest',
    watch: 1,
    face: 'netwife',
    tells: [
      [{ id: 'sewn', when: { has: ['tapes:sewn'] } }, { id: 'burned', when: { has: ['tapes:burned'] } }, { id: 'bag', when: { has: ['met:netwife'] } }, { id: 'never' }],
      [{ id: 'col', when: { has: ['won:smugglers'] } }],
    ],
  },
  {
    id: 'coast_nan',
    at: 'wreckers',
    watch: 3,
    face: 'wrecker',
    tells: [[{ id: 'named', when: { has: ['strake:named'] } }, { id: 'covered', when: { has: ['strake:covered'] } }, { id: 'met', when: { has: ['met:wrecker'] } }, { id: 'never' }]],
  },
  {
    id: 'coast_daybook',
    at: 'brinehall',
    watch: 2,
    face: 'chandler',
    tells: [[{ id: 'sold', when: { has: ['daybook:sold'] } }, { id: 'read', when: { has: ['daybook:read'] }, at: 'saltchapel' }, { id: 'kept' }]],
  },
  {
    id: 'coast_roads',
    at: 'ferrystage',
    watch: 0,
    face: 'ferryman',
    tells: [
      [{ id: 'coat', when: { has: ['won:sealskin'] }, at: 'sealskin' }, { id: 'water' }],
      [{ id: 'fog', when: { has: ['won:foglight'] }, at: 'foglight' }],
      [{ id: 'lifeboat', when: { has: ['built:lifeboat'] }, at: 'saltmere' }, { id: 'cart', when: { has: ['road:cart'] } }, { id: 'pilfered', when: { has: ['road:pilfered'] } }],
    ],
  },
  {
    id: 'coast_heroes',
    at: 'saltmere',
    watch: 0,
    tells: [[{ id: 'four' }]],
    heroes: {
      sellsword: [
        { id: 'kaela_pilfered', when: { has: ['road:pilfered'] } },
        { id: 'kaela_headland', when: { has: ['headland:told'] } },
        { id: 'kaela_rich', when: { has: ['purse:full'] } },
        { id: 'kaela' },
      ],
      runesmith: [
        { id: 'brannoc_bell', when: { has: ['bronze:told', 'bell:told'] } },
        { id: 'brannoc_slip', when: { has: ['built:lifeboat'] } },
        { id: 'brannoc' },
      ],
      ranger: [{ id: 'sylwen_tracks', when: { has: ['tracks:told'] } }, { id: 'sylwen_seal', when: { has: ['road:seal'] } }, { id: 'sylwen' }],
      arcanist: [
        { id: 'maelis_lens', when: { has: ['lens:told'] } },
        { id: 'maelis_told', when: { has: ['bell:told'] } },
        { id: 'maelis_silenced', when: { has: ['bell:silenced'] } },
        { id: 'maelis_given' },
      ],
    },
  },
];

export const ENDING: RegionEnding = { chapter: 'fathom', fact: 'bell', ways: BELL_WAYS.map((id) => ({ id, voice: VOICE[id] })), cards: CARDS };
