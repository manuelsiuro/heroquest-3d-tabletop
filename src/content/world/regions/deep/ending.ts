// How the Greendeep's campaign ends (as ../../../ending.ts): what becomes of the grove, and what of everybody. A line for
// each choice the company made (./talks.ts), and one for what it never came to.

import type { EndingCard } from '../../../ending';
import type { RegionEnding } from '../../region';

const CARDS: readonly EndingCard[] = [
  {
    id: 'deep_grove',
    at: 'rootthrone',
    watch: 0,
    face: 'rootsinger',
    tells: [[{ id: 'forgotten', when: { has: ['grove:forgotten'] } }, { id: 'grafted', when: { has: ['grove:grafted'] } }, { id: 'written' }]],
  },
  {
    id: 'deep_tullys',
    at: 'ringstump',
    watch: 1,
    face: 'forgetter',
    tells: [
      [
        { id: 'read', when: { has: ['slip:read'] } },
        // the paper is ash, but that is not the only place it was written
        { id: 'burned_written', when: { has: ['slip:burned', 'grove:written'] } },
        { id: 'burned', when: { has: ['slip:burned'] } },
        { id: 'sealed', when: { has: ['met:forgetter'] } },
        { id: 'never', at: 'rootfast' },
      ],
      [{ id: 'box', when: { has: ['paid:pins'] } }],
    ],
  },
  {
    id: 'deep_boards',
    at: 'rootfast',
    watch: 3,
    face: 'herbwife',
    tells: [[
      { id: 'pillows_forgotten', when: { has: ['log:pillows', 'grove:forgotten'] } },
      { id: 'pillows', when: { has: ['log:pillows'] } },
      { id: 'returned', when: { has: ['log:returned'] } },
      { id: 'untold' },
    ]],
  },
  {
    id: 'deep_kerf',
    at: 'sawpit',
    watch: 1,
    face: 'sawyer',
    tells: [
      [{ id: 'days', when: { has: ['paid:days'] } }, { id: 'silent', when: { has: ['met:sawyer'] } }, { id: 'never' }],
      [{ id: 'cart', when: { has: ['road:tine'] } }, { id: 'settled', when: { has: ['road:settled'] } }, { id: 'bogged', when: { has: ['road:bogged'] } }],
    ],
  },
  {
    id: 'deep_grain',
    at: 'seedvault',
    watch: 0,
    face: 'grafter',
    tells: [[
      { id: 'sown_grafted', when: { has: ['seed:sown', 'grove:grafted'] } },
      { id: 'sown', when: { has: ['seed:sown'] } },
      { id: 'sealed', when: { has: ['seed:sealed'] } },
      { id: 'pocket' },
    ]],
  },
  {
    id: 'deep_highbough',
    at: 'highbough',
    watch: 2,
    face: 'beekeeper',
    tells: [
      [{ id: 'sliphouse', when: { has: ['built:sliphouse'] } }, { id: 'honey', when: { has: ['paid:mothfield'] } }, { id: 'plain' }],
      [{ id: 'verse', when: { has: ['paid:verse'] } }],
    ],
  },
  {
    id: 'deep_roads',
    at: 'weepingwood',
    watch: 3,
    face: 'toadcatcher',
    tells: [
      [
        { id: 'both', when: { has: ['built:handrail', 'lit:lanternfall'] } },
        { id: 'rail', when: { has: ['built:handrail'] } },
        { id: 'fall', when: { has: ['lit:lanternfall'] }, at: 'lanternfall' },
        { id: 'dark' },
      ],
      [{ id: 'sleeper', when: { has: ['road:sleeper'] } }, { id: 'porter', when: { has: ['road:porter'] } }],
      [{ id: 'duchess', when: { has: ['won:toadmere'] } }],
    ],
  },
  {
    id: 'deep_heroes',
    at: 'rootfast',
    watch: 0,
    tells: [[{ id: 'four' }]],
    heroes: {
      sellsword: [{ id: 'kaela_wages', when: { has: ['wages:said'] } }, { id: 'kaela_rich', when: { has: ['purse:full'] } }, { id: 'kaela' }],
      runesmith: [{ id: 'brannoc_shoe', when: { has: ['shoe:told'] } }, { id: 'brannoc_works', when: { has: ['built:stoves'] } }, { id: 'brannoc' }],
      ranger: [{ id: 'sylwen_tracks', when: { has: ['stump:told'] } }, { id: 'sylwen_sleeper', when: { has: ['road:sleeper'] } }, { id: 'sylwen' }],
      arcanist: [{ id: 'maelis_written', when: { has: ['grove:written'] } }, { id: 'maelis_list', when: { has: ['list:told'] } }, { id: 'maelis' }],
    },
  },
];

export const ENDING: RegionEnding = {
  chapter: 'rootthrone',
  fact: 'grove',
  ways: [
    { id: 'forgotten', voice: 'herbwife' },
    { id: 'grafted', voice: 'grafter' },
    { id: 'written', voice: 'forgetter' },
  ],
  cards: CARDS,
};
