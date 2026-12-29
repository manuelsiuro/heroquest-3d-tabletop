// What the people of Sunfold and Lanternhalt say (as ../../talks.ts says how).
// The company's choices: `cup:shown|sold` (the measure with a false bottom, found in the dry well: held up before the
// queue, or sold back to the house it came from), `cullet:told|kept` (whose mark is on the mirrors), `yoke:truth|kind` (who
// sold the road of the free water cart). What one hero alone could say to them: `lining:told` (Brannoc read Neve's well, and
// she said how many days are left in it), `ford:owned` (Kaela to the caravaner), `step:heard` (Sylwen to the porter),
// `sum:checked` (Maelis found the last line of Noke's sum). The last choice, once the Regent has come down from his
// tower: `noon:broken|veiled|turned` (./ending.ts).

import type { FolkId } from '../../folk';
import { about, ahead, asIt, BYE, byOne, errand, favour, heardOf, hints, legends, need, news, relic } from '../../talkKit';
import type { Reply, TalkNode } from '../../talks';
import { DUNES_CHAPTERS, type DUNES_FOLK } from './ids';

export const NOON_WAYS = ['broken', 'veiled', 'turned'] as const;

const CHAPTERS: readonly string[] = DUNES_CHAPTERS;
/** Neve can tell of the west only. */
const WEST = CHAPTERS.slice(0, 3);

/** What they say of the light, once it was decided. */
const noonNews = (folk: FolkId): TalkNode[] => NOON_WAYS.map((way) => news(folk, `word.${way}`, [`noon:${way}`]));

/** First words, said until one of the answers is given. */
const hello = (folk: FolkId, ...replies: Array<[id: string, to?: string]>): TalkNode => ({ id: 'hello', when: { not: [`met:${folk}`] }, replies: replies.map(([id, to]) => ({ id, facts: [`met:${folk}`], to })) });

const NEVE: Reply[] = [
  ...ahead('wellwarden', WEST, 'drywell'),
  ...need('longrope'),
  byOne('runesmith', 'lining', [], 'lining:told'),
  { id: 'days', when: { not: ['lining:told'] }, to: 'days' },
  { id: 'days', when: { has: ['lining:told'], not: ['won:noonthrone'] }, to: 'days.true' },
  { id: 'noon', when: { not: ['won:stilltomb'] }, to: 'noon' },
  BYE,
];
const JORY: Reply[] = [{ id: 'hands', to: 'hands' }, { id: 'tib', when: { has: ['won:glasskiln'] }, to: 'tib' }, BYE];
const AMITY: Reply[] = [{ id: 'price', to: 'price' }, { id: 'house', when: { has: ['won:glasskiln'] }, to: 'house' }, BYE];
const BRAM: Reply[] = [byOne('ranger', 'step', ['take:ninecups'], 'step:heard'), relic('salters_soles', ['won:drywell']), { id: 'feet', to: 'feet' }, BYE];
const CASPAR: Reply[] = [...ahead('caravaner', CHAPTERS, 'sandgate'), relic('gate_parasol', ['won:glasskiln']), byOne('sellsword', 'ford', ['won:ninecups'], 'ford:owned'), ...asIt('bram', 'yoke', ['truth', 'kind']), { id: 'goats', to: 'goats' }, BYE];
const NOKE: Reply[] = [...need('smokeglass'), relic('kept_night', ['won:sandgate']), byOne('arcanist', 'sum', ['won:bonemarket'], 'sum:checked'), { id: 'noon', to: 'noon' }, { id: 'work', when: { has: ['won:sandgate'] }, to: 'work' }, BYE];
const OTTOLINE: Reply[] = [{ id: 'girl', to: 'girl' }, ...asIt('cullet', 'cullet', ['told', 'kept']), { id: 'eyes', to: 'eyes' }, BYE];
const ANSELM: Reply[] = [...ahead('exile', CHAPTERS, 'mirrorfield'), ...need('signature'), { id: 'regent', to: 'regent' }, { id: 'ione', when: { has: ['won:stilltomb'] }, to: 'ione' }, { id: 'mask', to: 'mask' }, BYE];

/** An errand for someone of the waste: each fact it still wants, in turn, and who has it. */
export const ERRANDS: Record<string, Array<[fact: string, from: FolkId, needs?: string]>> = {
  longrope: [['won:longrope', 'caravaner']],
  smokeglass: [['won:smokeglass', 'glasswright']],
  ninecups: [['won:ninecups', 'caravaner']],
  signature: [['won:signature', 'waterseller']],
};

export const TALKS: Record<(typeof DUNES_FOLK)[number], TalkNode[]> = {
  // ---- Sunfold: the queue at the well, and whoever lives off it
  wellwarden: [
    hello('wellwarden', ['who', 'queue'], ['work', 'queue']),
    ...about('queue'),
    news('wellwarden', 'end', ['won:noonthrone']),
    ...noonNews('wellwarden'),
    news('wellwarden', 'tomb', ['won:stilltomb'], ['won:noonthrone']),
    news('wellwarden', 'hand', ['won:mirrorfield'], ['won:stilltomb']),
    news('wellwarden', 'mark', ['cullet:told']),
    news('wellwarden', 'cup.shown', ['cup:shown']),
    news('wellwarden', 'cup.sold', ['cup:sold']),
    news('wellwarden', 'wet', ['won:drywell'], ['won:glasskiln']),
    ...errand('saltpan', 100, { when: { has: ['won:drywell'] }, chat: NEVE.slice(0, -1) }),
    ...favour('longrope', 60, ['draught', 'draught']),
    { id: 'idle', replies: NEVE },
    ...about('days', 'days.true', 'noon', 'lining'),
    ...hints(WEST, 'drywell'),
  ],
  glasswright: [
    hello('glasswright', ['buy', 'mirrors'], ['look']),
    news('glasswright', 'end', ['won:noonthrone']),
    // his mark is on the crates in the kilns: what the guild had him make, and what it held of his
    {
      id: 'mark',
      when: { has: ['won:glasskiln'], not: ['cullet:told', 'cullet:kept'] },
      replies: [
        { id: 'tell', facts: ['cullet:told'], to: 'told' },
        { id: 'keep', facts: ['cullet:kept'], to: 'kept' },
        { id: 'think', bye: true },
      ],
    },
    { id: 'told', sub: true, replies: [BYE] },
    { id: 'kept', sub: true, replies: [BYE] },
    news('glasswright', 'glare', ['won:mirrorfield'], ['won:noonthrone']),
    { id: 'smokeglass', when: { has: ['take:smokeglass'], not: ['won:smokeglass'] }, replies: [{ id: 'dark', facts: ['won:smokeglass'] }] },
    heardOf('glasswright', 'sand', { has: ['won:drywell'] }, ['know:singing']),
    { id: 'idle.told', when: { has: ['cullet:told'] }, replies: JORY },
    { id: 'idle.kept', when: { has: ['cullet:kept'] }, replies: JORY },
    { id: 'idle', replies: JORY },
    ...about('mirrors', 'hands', 'tib'),
  ],
  waterseller: [
    hello('waterseller', ['drink'], ['how', 'source']),
    news('waterseller', 'end', ['won:noonthrone']),
    ...noonNews('waterseller'),
    // the measure from the dry well, with the house's own stamp under it
    {
      id: 'cup',
      when: { has: ['won:drywell'], not: ['cup:shown', 'cup:sold'] },
      replies: [
        { id: 'show', facts: ['cup:shown'], to: 'shown' },
        { id: 'sell', facts: ['cup:sold'], gold: 160, to: 'sold' },
        { id: 'think', bye: true },
      ],
    },
    { id: 'shown', sub: true, replies: [BYE] },
    { id: 'sold', sub: true, replies: [BYE] },
    { id: 'signature', when: { has: ['take:signature'], not: ['won:signature'] }, replies: [{ id: 'copy', facts: ['won:signature'] }] },
    news('waterseller', 'dial', ['won:stilltomb'], ['won:noonthrone']),
    news('waterseller', 'bones', ['won:bonemarket'], ['won:sandgate']),
    { id: 'idle.shown', when: { has: ['cup:shown'] }, replies: AMITY },
    { id: 'idle.sold', when: { has: ['cup:sold'] }, replies: AMITY },
    { id: 'idle', replies: AMITY },
    ...about('source', 'price', 'house'),
  ],
  porter: [
    hello('porter', ['lift'], ['jars', 'far']),
    news('porter', 'end', ['won:noonthrone']),
    // nine people on a cart that gave water away, and who sold its road
    {
      id: 'ninecups.done',
      when: { has: ['won:ninecups'], not: ['paid:ninecups'] },
      replies: [
        { id: 'truth', facts: ['paid:ninecups', 'yoke:truth', 'bless:vigour'], to: 'truth' },
        { id: 'kind', facts: ['paid:ninecups', 'yoke:kind', 'bless:mercy'], to: 'kind' },
        { id: 'think', bye: true },
      ],
    },
    { id: 'truth', sub: true, replies: [BYE] },
    { id: 'kind', sub: true, replies: [BYE] },
    news('porter', 'gate', ['won:sandgate'], ['won:noonthrone']),
    news('porter', 'boy', ['won:glasskiln'], ['won:sandgate']),
    heardOf('porter', 'jar', { has: ['road:jar'] }),
    ...errand('jackals', 70, { items: ['draught'], chat: BRAM.slice(0, -1) }),
    ...errand('ninecups', 0, { when: { has: ['won:bonemarket', 'paid:jackals'] }, chat: BRAM.slice(0, -1) }).filter((n) => n.id !== 'ninecups.done'),
    { id: 'name.truth', when: { has: ['yoke:truth'] }, replies: BRAM },
    { id: 'name.kind', when: { has: ['yoke:kind'] }, replies: BRAM },
    { id: 'idle', replies: BRAM },
    ...about('far', 'feet', 'step'),
    ...legends('salters_soles'),
  ],

  // ---- Lanternhalt: those who live on the road, and those who came out of Dial since
  caravaner: [
    hello('caravaner', ['going', 'road'], ['shade']),
    ...about('road'),
    news('caravaner', 'end', ['won:noonthrone']),
    // the waybill out of the bone market has his hand on it
    { id: 'ninecups', when: { has: ['take:ninecups'], not: ['won:ninecups'] }, replies: [{ id: 'read', facts: ['won:ninecups'], to: 'ninecups.told' }] },
    { id: 'ninecups.told', sub: true, replies: [BYE] },
    { id: 'longrope', when: { has: ['take:longrope'], not: ['won:longrope'] }, replies: [{ id: 'coil', facts: ['won:longrope'] }] },
    news('caravaner', 'dial', ['won:dialcourt'], ['won:noonthrone']),
    news('caravaner', 'gate', ['won:sandgate'], ['won:dialcourt']),
    news('caravaner', 'kiln', ['won:glasskiln'], ['won:sandgate']),
    heardOf('caravaner', 'pond', { has: ['won:bonemarket'] }, ['know:mirage']),
    ...errand('wyrmtrack', 150, { when: { has: ['won:bonemarket'] }, chat: CASPAR.slice(0, -1) }),
    { id: 'idle', replies: CASPAR },
    ...about('goats', 'ford', 'bram.truth', 'bram.kind'),
    ...legends('gate_parasol'),
    ...hints(CHAPTERS, 'sandgate'),
  ],
  astronomer: [
    hello('astronomer', ['stars', 'gone'], ['light', 'noon']),
    news('astronomer', 'end', ['won:noonthrone']),
    ...noonNews('astronomer'),
    news('astronomer', 'dusk', ['won:stilltomb'], ['won:noonthrone']),
    news('astronomer', 'eleven', ['won:mirrorfield'], ['won:stilltomb']),
    ...errand('stargazer', 190, { when: { has: ['won:glasskiln'] }, items: ['mana_vial'], chat: NOKE.slice(0, -1) }),
    ...favour('smokeglass', 60, ['glare_powder', 'mana_vial']),
    { id: 'idle', replies: NOKE },
    ...about('gone', 'noon', 'work', 'sum'),
    ...legends('kept_night'),
  ],
  mirrorer: [
    hello('mirrorer', ['safe'], ['visor']),
    news('mirrorer', 'end', ['won:noonthrone']),
    ...noonNews('mirrorer'),
    news('mirrorer', 'tomb', ['won:stilltomb'], ['won:noonthrone']),
    heardOf('mirrorer', 'sat', { has: ['road:girl'] }),
    { id: 'idle', replies: OTTOLINE },
    ...about('girl', 'cullet.told', 'cullet.kept', 'eyes'),
  ],
  exile: [
    hello('exile', ['sit'], ['title', 'now']),
    news('exile', 'end', ['won:noonthrone']),
    ...noonNews('exile'),
    news('exile', 'nurse', ['won:stilltomb'], ['won:noonthrone']),
    news('exile', 'field', ['won:mirrorfield'], ['won:stilltomb']),
    ...favour('signature', 90, ['mana_vial', 'holy_water']),
    heardOf('exile', 'steps', { has: ['paid:signature'] }, ['know:cistern']),
    { id: 'idle', replies: ANSELM },
    ...about('now', 'regent', 'ione', 'mask'),
    ...hints(CHAPTERS, 'mirrorfield'),
  ],
};
