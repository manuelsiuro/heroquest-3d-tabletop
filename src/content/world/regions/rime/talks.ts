// What the people of Hearthhold and Farcamp say (as ../../talks.ts says how).
// The company's choices: `beds:burned|left` (the four hundred beds behind the hall), `stag:spared|hunted` (whether the
// trapper shoots what leads strangers away from the graves), `verse:sung|hushed` (what the village did, in the skald's
// lay), `letter:given|burned` (the physician's answer, ten years late, for the jarl).
// What one hero alone could say to them: `tracks:read` (Sylwen knows what the pass was used for), `chisel:told`
// (Brannoc knows whose hand cut the jarl's lock), `verse:counted` (Maelis has counted the lines), `fare:paid`
// (Kaela asks who paid for forty trips).
// The last choice, once the jarl has sat down: `winter:opened|kept|shared` (./ending.ts).

import type { FolkId } from '../../folk';
import { about, ahead, asIt, BYE, byOne, errand, favour, heardOf, hints, legends, need, news, relic } from '../../talkKit';
import type { Reply, TalkNode } from '../../talks';
import { WAYS } from './ending';
import { RIME_CHAPTERS, type RIME_FOLK } from './ids';

/** What they say of what became of the winter. */
const winterNews = (folk: FolkId): TalkNode[] => WAYS.map((way) => news(folk, `word.${way}`, [`winter:${way}`]));

/** The trapper knows the way as far as the pass, the sledder from there on. */
const SOUTH = RIME_CHAPTERS.slice(0, 3);
const NORTH = RIME_CHAPTERS.slice(2);

const MARTA: Reply[] = [{ id: 'jarl', to: 'jarl' }, relic('unburnt_staff', ['won:wolfpass']), { id: 'bar', when: { has: ['won:snowgate'] }, to: 'bar' }, ...asIt('stag', 'stag', ['spared', 'hunted']), BYE];
const JOS: Reply[] = [
  ...ahead('trapper', SOUTH, 'snowgate'),
  relic('long_patience', ['won:stillmill']),
  byOne('ranger', 'tracks', ['won:wolfpass'], 'tracks:read'),
  { id: 'pine', when: { has: ['won:wolfpass'] }, facts: ['know:lastpine'], to: 'pine' },
  ...asIt('beds', 'beds', ['burned', 'left']),
  BYE,
];
const HASK: Reply[] = [...need('stones'), byOne('runesmith', 'chisel', ['won:icenave'], 'chisel:told'), { id: 'blank', to: 'blank' }, ...asIt('verse', 'verse', ['sung', 'hushed']), BYE];
const IVO: Reply[] = [...need('tune'), byOne('arcanist', 'count', [], 'verse:counted'), { id: 'jarl', to: 'jarl' }, ...asIt('letter', 'letter', ['given', 'burned']), BYE];
const TIBB: Reply[] = [
  ...ahead('sledder', NORTH, 'icenave'),
  ...need('runners'),
  relic('last_door'),
  byOne('sellsword', 'fare', ['won:sleepers'], 'fare:paid'),
  { id: 'dogs', to: 'dogs' },
  ...asIt('stag', 'stag', ['spared', 'hunted']),
  BYE,
];
const NAT: Reply[] = [{ id: 'catch', to: 'catch' }, { id: 'water', when: { has: ['won:wolfpass'] }, to: 'water' }, ...asIt('verse', 'verse', ['sung', 'hushed']), BYE];
const ELSBET: Reply[] = [{ id: 'cord', to: 'cord' }, { id: 'under', to: 'under' }, ...asIt('beds', 'beds', ['burned', 'left']), ...asIt('letter', 'letter', ['given', 'burned']), BYE];
const MAUD: Reply[] = [...ahead('housecarl', RIME_CHAPTERS, 'frozenfleet'), { id: 'children', to: 'children' }, ...asIt('verse', 'verse', ['sung', 'hushed']), BYE];

/** Favours done by asking around: each fact one still wants, and who has it. */
export const ERRANDS: Record<string, Array<[fact: string, from: FolkId, needs?: string]>> = {
  runners: [['won:runners', 'trapper']],
  tune: [['won:tune', 'icefisher']],
  stones: [['won:stones', 'mourner', 'won:sleepers']],
};

export const TALKS: Record<(typeof RIME_FOLK)[number], TalkNode[]> = {
  hearthkeeper: [
    { id: 'hello', when: { not: ['met:hearthkeeper'] }, replies: ['chairs', 'work'].map((id) => ({ id, facts: ['met:hearthkeeper', 'heard:hearthkeeper.trouble'], to: 'trouble' })) },
    { id: 'trouble', sub: true, replies: [BYE] },
    ...winterNews('hearthkeeper'),
    news('hearthkeeper', 'end', ['won:winterkeep']),
    // four hundred good beds, in a village that burns its chairs
    {
      id: 'beds',
      when: { has: ['won:stillmill'], not: ['beds:burned', 'beds:left', 'won:winterkeep'] },
      replies: [
        { id: 'burn', facts: ['beds:burned'], to: 'burned' },
        { id: 'leave', facts: ['beds:left'], to: 'left' },
        { id: 'think', bye: true },
      ],
    },
    { id: 'burned', sub: true, replies: [BYE] },
    { id: 'left', sub: true, replies: [BYE] },
    news('hearthkeeper', 'field', ['won:sleepers'], ['won:winterkeep']),
    news('hearthkeeper', 'gate', ['won:snowgate'], ['won:stillmill']),
    heardOf('hearthkeeper', 'stove', { has: ['road:stove'] }),
    heardOf('hearthkeeper', 'snowfolk', { has: ['road:snowfolk'] }),
    { id: 'end.idle', when: { has: ['won:winterkeep'] }, replies: MARTA },
    { id: 'idle.burned', when: { has: ['beds:burned'] }, replies: MARTA },
    { id: 'idle.left', when: { has: ['beds:left'] }, replies: MARTA },
    { id: 'idle', replies: MARTA },
    ...about('jarl', 'bar', 'stag.spared', 'stag.hunted'),
    ...legends('unburnt_staff'),
  ],
  trapper: [
    { id: 'hello', when: { not: ['met:trapper'] }, replies: [{ id: 'on', facts: ['met:trapper'] }] },
    news('trapper', 'end', ['won:winterkeep']),
    news('trapper', 'field', ['won:sleepers'], ['won:winterkeep']),
    // the stag stood still for him at last: it leads whoever follows it away from the field of graves
    {
      id: 'stag',
      when: { has: ['won:whitestag'], not: ['paid:whitestag'] },
      replies: [
        { id: 'spare', facts: ['paid:whitestag', 'take:whitestag', 'stag:spared', 'bless:mercy'], gold: 60, to: 'spared' },
        { id: 'hunt', facts: ['paid:whitestag', 'take:whitestag', 'stag:hunted'], gold: 200, to: 'hunted' },
        { id: 'think', bye: true },
      ],
    },
    { id: 'spared', sub: true, replies: [BYE] },
    { id: 'hunted', sub: true, replies: [BYE] },
    { id: 'runners', when: { has: ['take:runners'], not: ['won:runners'] }, replies: [{ id: 'fat', facts: ['won:runners'] }] },
    heardOf('trapper', 'bear', { has: ['road:bear'] }, ['know:denhollow']),
    ...errand('whitestag', 60, { chat: [...ahead('trapper', SOUTH, 'snowgate'), relic('long_patience', ['won:stillmill'])] }).filter((n) => n.id !== 'whitestag.done'),
    { id: 'end.idle', when: { has: ['won:winterkeep'] }, replies: JOS },
    { id: 'idle.told', when: { has: ['tracks:read'] }, replies: JOS },
    { id: 'idle', replies: JOS },
    ...about('tracks', 'pine', 'beds.burned', 'beds.left'),
    ...legends('long_patience'),
    ...hints(SOUTH, 'snowgate'),
  ],
  runecarver: [
    { id: 'hello', when: { not: ['met:runecarver'] }, replies: [{ id: 'on', facts: ['met:runecarver'] }] },
    ...favour('stones', 120, ['mana_vial']),
    news('runecarver', 'end', ['won:winterkeep']),
    news('runecarver', 'row', ['won:sleepers'], ['won:winterkeep']),
    heardOf('runecarver', 'scarves', { has: ['road:scarves'] }),
    { id: 'end.idle', when: { has: ['won:winterkeep'] }, replies: HASK },
    { id: 'idle.painted', when: { has: ['paid:stones'] }, replies: HASK },
    { id: 'idle', replies: HASK },
    ...about('chisel', 'blank', 'verse.sung', 'verse.hushed'),
  ],
  skald: [
    { id: 'hello', when: { not: ['met:skald'] }, replies: [{ id: 'on', facts: ['met:skald'] }] },
    news('skald', 'end', ['won:winterkeep']),
    // he was fourteen when he was paid for a lay that ends one verse too soon
    {
      id: 'verse',
      when: { has: ['won:sleepers'], not: ['verse:sung', 'verse:hushed', 'won:winterkeep'] },
      replies: [
        { id: 'sing', facts: ['verse:sung'], to: 'sung' },
        { id: 'hush', facts: ['verse:hushed'], to: 'hushed' },
        { id: 'think', bye: true },
      ],
    },
    { id: 'sung', sub: true, replies: [BYE] },
    { id: 'hushed', sub: true, replies: [BYE] },
    news('skald', 'mill', ['won:stillmill'], ['won:sleepers']),
    ...errand('witchlights', 170, { items: ['mana_vial'], when: { has: ['won:icenave'] } }),
    ...favour('tune', 80, ['draught']),
    { id: 'end.idle', when: { has: ['won:winterkeep'] }, replies: IVO },
    { id: 'idle.sung', when: { has: ['verse:sung'] }, replies: IVO },
    { id: 'idle.hushed', when: { has: ['verse:hushed'] }, replies: IVO },
    { id: 'idle', replies: IVO },
    ...about('count', 'jarl', 'letter.given', 'letter.burned'),
  ],
  sledder: [
    { id: 'hello', when: { not: ['met:sledder'] }, replies: [{ id: 'north', facts: ['met:sledder'], to: 'dogs' }, { id: 'on', facts: ['met:sledder'] }] },
    ...winterNews('sledder'),
    news('sledder', 'end', ['won:winterkeep']),
    news('sledder', 'lantern', ['won:sleepers'], ['won:winterkeep']),
    ...errand('trollbridge', 130, { items: ['poultice'], chat: [...ahead('sledder', NORTH, 'icenave'), relic('last_door')] }),
    ...favour('runners', 70, ['poultice', 'lantern_oil']),
    heardOf('sledder', 'post', { has: ['road:post'] }),
    { id: 'end.idle', when: { has: ['won:winterkeep'] }, replies: TIBB },
    { id: 'idle.runners', when: { has: ['paid:runners'] }, replies: TIBB },
    { id: 'idle', replies: TIBB },
    ...about('fare', 'dogs', 'stag.spared', 'stag.hunted'),
    ...legends('last_door'),
    ...hints(NORTH, 'icenave'),
  ],
  icefisher: [
    { id: 'hello', when: { not: ['met:icefisher'] }, replies: [{ id: 'bucket', facts: ['met:icefisher'], to: 'bucket' }, { id: 'on', facts: ['met:icefisher'] }] },
    news('icefisher', 'end', ['won:winterkeep']),
    { id: 'tune', when: { has: ['take:tune'], not: ['won:tune'] }, replies: [{ id: 'hum', facts: ['won:tune'] }] },
    news('icefisher', 'warm', ['won:icenave'], ['won:frozenfleet']),
    ...errand('mammoth', 130, { items: ['fire_flask'], when: { has: ['won:wolfpass'] } }),
    heardOf('icefisher', 'flowers', { has: ['won:frozenfleet'] }, ['know:amberlake']),
    { id: 'end.idle', when: { has: ['won:winterkeep'] }, replies: NAT },
    { id: 'idle', replies: NAT },
    ...about('bucket', 'catch', 'water', 'verse.sung', 'verse.hushed'),
  ],
  mourner: [
    { id: 'hello', when: { not: ['met:mourner'] }, replies: [{ id: 'live', facts: ['met:mourner'], to: 'lived' }, { id: 'on', facts: ['met:mourner'] }] },
    ...winterNews('mourner'),
    news('mourner', 'end', ['won:winterkeep']),
    { id: 'stones', when: { has: ['take:stones'], not: ['won:stones'] }, replies: [{ id: 'blankets', facts: ['won:stones'] }] },
    news('mourner', 'ships', ['won:frozenfleet'], ['won:winterkeep']),
    { id: 'end.idle', when: { has: ['won:winterkeep'] }, replies: ELSBET },
    { id: 'idle', replies: ELSBET },
    ...about('lived', 'cord', 'under', 'beds.burned', 'beds.left', 'letter.given', 'letter.burned'),
  ],
  housecarl: [
    { id: 'hello', when: { not: ['met:housecarl'] }, replies: [{ id: 'on', facts: ['met:housecarl'] }] },
    ...winterNews('housecarl'),
    news('housecarl', 'end', ['won:winterkeep']),
    // the physician's answer: she has had it for ten years
    {
      id: 'letter',
      when: { not: ['letter:given', 'letter:burned', 'won:winterkeep'] },
      replies: [
        { id: 'give', facts: ['letter:given'], to: 'given' },
        { id: 'burn', facts: ['letter:burned'], to: 'burned' },
        { id: 'think', bye: true },
      ],
    },
    { id: 'given', sub: true, replies: [BYE] },
    { id: 'burned', sub: true, replies: [BYE] },
    { id: 'end.idle', when: { has: ['won:winterkeep'] }, replies: MAUD },
    { id: 'idle', replies: MAUD },
    ...about('children', 'verse.sung', 'verse.hushed'),
    ...hints(RIME_CHAPTERS, 'frozenfleet'),
  ],
};
