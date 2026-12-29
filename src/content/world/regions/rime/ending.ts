// The end of *The Winter That Was Kept*: what becomes of the casket, and the epilogue's cards (as ../../../ending.ts).

import type { EndingCard } from '../../../ending';

/** All of the winter let go at once, none of it, or a little each year. */
export const WAYS = ['opened', 'kept', 'shared'] as const;

export const CARDS: readonly EndingCard[] = [
  {
    id: 'rime_winter',
    at: 'winterkeep',
    watch: 0,
    tells: [[
      { id: 'opened', when: { has: ['winter:opened'] }, at: 'frozenfleet' },
      { id: 'kept', when: { has: ['winter:kept'] } },
      { id: 'shared', at: 'hearthhold' },
    ]],
  },
  {
    id: 'rime_field',
    at: 'sleepers',
    watch: 0,
    face: 'mourner',
    tells: [[{ id: 'opened', when: { has: ['winter:opened'] } }, { id: 'kept', when: { has: ['winter:kept'] } }, { id: 'shared' }]],
  },
  // the jarl's own three, who lie with the rest
  {
    id: 'rime_children',
    at: 'winterkeep',
    watch: 2,
    face: 'housecarl',
    tells: [[{ id: 'opened', when: { has: ['winter:opened'] } }, { id: 'kept', when: { has: ['winter:kept'] } }, { id: 'shared' }]],
  },
  {
    id: 'rime_beds',
    at: 'hearthhold',
    watch: 2,
    face: 'hearthkeeper',
    // (whoever woke needs a bed; whoever did not has left one)
    tells: [
      [
        { id: 'burned_wake', when: { has: ['beds:burned'], not: ['winter:kept'] } },
        { id: 'burned_kept', when: { has: ['beds:burned'] } },
        { id: 'left_wake', when: { has: ['beds:left'], not: ['winter:kept'] } },
        { id: 'left_kept', when: { has: ['beds:left'] } },
        { id: 'never' },
      ],
      [{ id: 'stove', when: { has: ['built:tilestove'] } }],
    ],
  },
  {
    id: 'rime_stag',
    at: 'whitestag',
    watch: 0,
    face: 'trapper',
    tells: [[{ id: 'spared', when: { has: ['stag:spared'] } }, { id: 'hunted', when: { has: ['stag:hunted'] } }, { id: 'never' }]],
  },
  {
    id: 'rime_verse',
    at: 'hearthhold',
    watch: 3,
    face: 'skald',
    tells: [
      [{ id: 'sung', when: { has: ['verse:sung'] } }, { id: 'hushed', when: { has: ['verse:hushed'] } }, { id: 'never' }],
      [{ id: 'tune', when: { has: ['paid:tune'] } }],
    ],
  },
  {
    id: 'rime_letter',
    at: 'skywatch',
    watch: 1,
    face: 'housecarl',
    tells: [[{ id: 'given', when: { has: ['letter:given'] } }, { id: 'burned', when: { has: ['letter:burned'] } }, { id: 'never' }]],
  },
  {
    id: 'rime_stones',
    at: 'runerow',
    watch: 1,
    face: 'runecarver',
    tells: [[
      { id: 'painted_wake', when: { has: ['paid:stones'], not: ['winter:kept'] } },
      { id: 'painted', when: { has: ['paid:stones'] } },
      { id: 'blank' },
    ]],
  },
  {
    id: 'rime_sledges',
    at: 'farcamp',
    watch: 2,
    face: 'sledder',
    tells: [
      // (whom the thaw woke, the trapper's girl among them, had to be fetched: then the dogs did go north)
      [
        { id: 'runners_wake', when: { has: ['paid:runners', 'winter:opened'] } },
        { id: 'runners', when: { has: ['paid:runners'] } },
        { id: 'bell', when: { has: ['paid:trollbridge'] } },
        { id: 'walked', when: { not: ['winter:kept'] } },
        { id: 'never' },
      ],
      [{ id: 'houses', when: { has: ['built:turfhouse'] } }, { id: 'poles', when: { has: ['built:firepoles'] } }],
    ],
  },
  {
    id: 'rime_roads',
    at: 'hotspring',
    watch: 1,
    face: 'icefisher',
    tells: [
      [{ id: 'bridge', when: { has: ['won:trollbridge'] } }, { id: 'pass' }],
      [{ id: 'stove', when: { has: ['road:stove'] } }, { id: 'post', when: { has: ['road:post'] } }],
      [{ id: 'bear', when: { has: ['road:bear'] } }, { id: 'snowfolk', when: { has: ['road:snowfolk'] } }],
    ],
  },
  {
    id: 'rime_heroes',
    at: 'snowgate',
    watch: 0,
    tells: [[{ id: 'four' }]],
    heroes: {
      sellsword: [{ id: 'kaela_fare', when: { has: ['fare:paid'] } }, { id: 'kaela_rich', when: { has: ['purse:full'] } }, { id: 'kaela' }],
      runesmith: [{ id: 'brannoc_lock', when: { has: ['chisel:told'] } }, { id: 'brannoc_stove', when: { has: ['built:tilestove'] } }, { id: 'brannoc' }],
      ranger: [{ id: 'sylwen_tracks', when: { has: ['tracks:read'] } }, { id: 'sylwen_stag', when: { has: ['stag:spared'] } }, { id: 'sylwen' }],
      arcanist: [{ id: 'maelis_verse', when: { has: ['verse:counted'] } }, { id: 'maelis_letter', when: { has: ['letter:given'] } }, { id: 'maelis' }],
    },
  },
];
