// How The Longest Noon ends: what is done with the light, once the Regent has come down (the fact `noon:<way>`), and
// what becomes of everybody after it (as ../../../ending.ts).

import type { RegionEnding } from '../../region';

export const ENDING: RegionEnding = {
  chapter: 'noonthrone',
  fact: 'noon',
  ways: [
    { id: 'broken', voice: 'mirrorer' },
    { id: 'veiled', voice: 'exile' },
    { id: 'turned', voice: 'wellwarden' },
  ],
  cards: [
    {
      id: 'amber_light',
      at: 'noonthrone',
      watch: 2,
      face: 'astronomer',
      tells: [[{ id: 'broken', when: { has: ['noon:broken'] } }, { id: 'veiled', when: { has: ['noon:veiled'] } }, { id: 'turned', at: 'mirrorfield' }]],
    },
    {
      id: 'amber_girl',
      at: 'stilltomb',
      watch: 3,
      face: 'exile',
      tells: [
        [{ id: 'broken', when: { has: ['noon:broken'] } }, { id: 'veiled', when: { has: ['noon:veiled'] }, at: 'noonthrone' }, { id: 'turned', at: 'mirrorfield' }],
        [{ id: 'sat', when: { has: ['road:girl'] } }],
      ],
    },
    {
      id: 'amber_wells',
      at: 'sunfold',
      watch: 0,
      face: 'wellwarden',
      tells: [
        [{ id: 'turned', when: { has: ['noon:turned'] } }, { id: 'veiled', when: { has: ['noon:veiled'] } }, { id: 'broken' }],
        [{ id: 'lining', when: { has: ['lining:told'] } }],
        [{ id: 'cloth', when: { has: ['built:shadecloth'] } }, { id: 'lamps', when: { has: ['built:waylamps'] } }],
      ],
    },
    {
      id: 'amber_cup',
      at: 'sunfold',
      watch: 1,
      face: 'waterseller',
      tells: [[{ id: 'shown', when: { has: ['cup:shown'] } }, { id: 'sold', when: { has: ['cup:sold'] } }, { id: 'neither' }]],
    },
    {
      id: 'amber_glass',
      at: 'glasskiln',
      watch: 1,
      face: 'glasswright',
      tells: [[{ id: 'told', when: { has: ['cullet:told'] } }, { id: 'kept', when: { has: ['cullet:kept'] } }, { id: 'neither' }]],
    },
    {
      id: 'amber_yoke',
      at: 'wyrmtrack',
      watch: 0,
      face: 'porter',
      tells: [
        [{ id: 'truth', when: { has: ['yoke:truth'] } }, { id: 'kind', when: { has: ['yoke:kind'] } }, { id: 'read', when: { has: ['won:ninecups'] } }, { id: 'never' }],
        [{ id: 'ford', when: { has: ['ford:owned'] }, at: 'lanternhalt' }],
      ],
    },
    {
      id: 'amber_halt',
      at: 'lanternhalt',
      watch: 2,
      face: 'caravaner',
      tells: [
        [{ id: 'bell', when: { has: ['built:duskbell'] } }, { id: 'well', when: { has: ['built:wellhouse'] } }, { id: 'lanterns' }],
        [{ id: 'lens', when: { has: ['paid:stargazer'] }, at: 'stargazer' }, { id: 'sum', when: { has: ['sum:checked'] } }],
      ],
    },
    {
      id: 'amber_road',
      at: 'cistern',
      watch: 0,
      face: 'peddler',
      tells: [
        [{ id: 'scorpion', when: { has: ['road:scorpion'] } }, { id: 'jar', when: { has: ['road:jar'] }, at: 'figgrove' }, { id: 'pickers', when: { has: ['won:glasskiln'] }, at: 'colossus' }, { id: 'quiet', at: 'bonemarket' }],
        [{ id: 'quiet_roads', when: { has: ['won:jackals', 'won:wyrmtrack'] }, at: 'wyrmtrack' }],
      ],
    },
    {
      id: 'amber_four',
      at: 'lanternhalt',
      watch: 3,
      tells: [[{ id: 'four' }]],
      heroes: {
        sellsword: [{ id: 'kaela_ford', when: { has: ['ford:owned'] } }, { id: 'kaela_rich', when: { has: ['purse:full'] } }, { id: 'kaela' }],
        runesmith: [{ id: 'brannoc_well', when: { has: ['lining:told'] } }, { id: 'brannoc_bell', when: { has: ['built:duskbell'] } }, { id: 'brannoc' }],
        ranger: [{ id: 'sylwen_steps', when: { has: ['road:girl'] } }, { id: 'sylwen_bram', when: { has: ['step:heard'] } }, { id: 'sylwen' }],
        arcanist: [{ id: 'maelis_sum', when: { has: ['sum:checked'] } }, { id: 'maelis_words', when: { has: ['noon:broken'] } }, { id: 'maelis' }],
      },
    },
  ],
};
