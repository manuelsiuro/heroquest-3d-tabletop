// What the people of Rootfast and Highbough say (as ../../talks.ts says how).
// The truth, which nobody here tells whole: each great tree stands on a grave and keeps what those near it remember;
// each heartwood felled takes somebody's own along. Garrow Kerf has had the days in his cutting book since the third.
// Marn Tully felled the tree over his wife Ellin on purpose, to forget her, and lost their boy Corrie too, who had
// shown him the way to it. Isaude is Ellin's sister. Liss is the childhood that the last gardener put away.
// The company's choices: `log:pillows|returned` (the last heartwood boards), `slip:read|burned` (what Marn wrote to
// himself), `seed:sown|sealed` (the old people's grain, a life in each). On the way to the first: `days:book` (Kerf
// lends his cutting book), `days:slips` (Marn's paper slips say which tree took what).
// What one hero alone could say to them: `wages:said` (Kaela, to Kerf), `shoe:told` (Brannoc, to Marn),
// `stump:told` (Sylwen, to Corrie), `list:told` (Maelis, to Nettie).
// The last choice, once the gardener has let go: `grove:forgotten|grafted|written`.

import type { FolkId } from '../../folk';
import { about, ahead, asIt, BYE, byOne, errand, favour, heardOf, hints, legends, need, news, relic } from '../../talkKit';
import type { Reply, TalkNode } from '../../talks';
import { DEEP_CHAPTERS, type DEEP_FOLK } from './ids';

export const GROVE_WAYS = ['forgotten', 'grafted', 'written'] as const;

/** What they say of what became of the grove. */
const groveNews = (folk: FolkId): TalkNode[] => GROVE_WAYS.map((way) => news(folk, `word.${way}`, [`grove:${way}`]));
const groveIs = (id: string): Reply[] => asIt(id, 'grove', [...GROVE_WAYS]);

const KERF: Reply[] = [...ahead('sawyer', DEEP_CHAPTERS, 'sawpit'), relic('twelfth_axe', ['won:weepingwood']), { id: 'trees', to: 'trees' }, ...asIt('marn', 'slip', ['read', 'burned']), byOne('sellsword', 'wages', ['won:sawpit'], 'wages:said'), BYE];
const NETTIE: Reply[] = [{ id: 'tea', to: 'tea' }, ...asIt('kerf', 'log', ['pillows', 'returned']), byOne('arcanist', 'list', ['take:days'], 'list:told'), BYE];
const MARN: Reply[] = [...need('pins'), { id: 'slips', to: 'slips' }, byOne('runesmith', 'shoe', [], 'shoe:told'), BYE];
const CORRIE: Reply[] = [{ id: 'toads', to: 'toads' }, relic('thirteenth_step', ['won:sawpit']), ...asIt('father', 'slip', ['read', 'burned']), byOne('ranger', 'heel', ['paid:toadmere'], 'stump:told'), BYE];
const WILMET: Reply[] = [...need('dust'), relic('vespers_veil'), { id: 'honey', to: 'honey' }, { id: 'spoon', cost: 10, facts: ['bless:calm'], to: 'spoon' }, ...asIt('grain', 'seed', ['sown', 'sealed']), BYE];
const ISAUDE: Reply[] = [...ahead('boughwarden', DEEP_CHAPTERS, 'sporehall'), { id: 'fall', when: { not: ['lit:lanternfall'] }, facts: ['heard:boughwarden.fall'], to: 'fall' }, { id: 'sister', when: { has: ['won:pins'] }, to: 'sister' }, ...asIt('marn', 'slip', ['read', 'burned']), BYE];
const QUINCE: Reply[] = [{ id: 'arm', to: 'arm' }, { id: 'brother', to: 'brother' }, ...asIt('boards', 'log', ['pillows', 'returned']), BYE];
const LISS: Reply[] = [...need('verse'), { id: 'age', when: { not: ['won:rootthrone'] }, to: 'age' }, ...groveIs('age'), ...asIt('grain', 'seed', ['sown', 'sealed']), BYE];

/** An errand of words: each fact it still wants, in turn, and who has it. */
export const ERRANDS: Record<string, Array<[fact: string, from: FolkId, needs?: string]>> = {
  pins: [['won:pins', 'boughwarden']],
  dust: [['won:dust', 'sawyer']],
  verse: [['won:verse', 'herbwife']],
  days: [['days:book', 'sawyer'], ['days:slips', 'forgetter'], ['won:days', 'sawyer']],
};

export const TALKS: Record<(typeof DEEP_FOLK)[number], TalkNode[]> = {
  // ---- Rootfast, where the trees come down
  sawyer: [
    { id: 'hello', when: { not: ['met:sawyer'] }, replies: ['who', 'work'].map((id) => ({ id, facts: ['met:sawyer', 'heard:sawyer.trouble'], to: 'trouble' })) },
    { id: 'trouble', sub: true, replies: [{ id: 'ask' }, BYE] },
    news('sawyer', 'end', ['won:rootthrone']),
    ...groveNews('sawyer'),
    news('sawyer', 'tine', ['won:heartwood'], ['won:rootthrone']),
    news('sawyer', 'quiet', ['won:sporehall'], ['won:heartwood']),
    news('sawyer', 'book', ['won:sawpit'], ['won:sporehall']),
    { id: 'dust', when: { has: ['take:dust'], not: ['won:dust'] }, replies: [{ id: 'sack', facts: ['won:dust'] }] },
    // his own hand, day by day: he lends it, and later hears it read back
    { id: 'days.book', when: { has: ['take:days'], not: ['days:book'] }, replies: [{ id: 'lend', facts: ['days:book'], to: 'days.lent' }] },
    { id: 'days.lent', sub: true, replies: [BYE] },
    { id: 'days.eleven', when: { has: ['days:slips'], not: ['won:days'] }, replies: [{ id: 'knew', facts: ['won:days'], to: 'days.knew' }] },
    { id: 'days.knew', sub: true, replies: [BYE] },
    heardOf('sawyer', 'cart', { has: ['road:tine'], not: ['won:heartwood'] }),
    { id: 'pillows', when: { has: ['log:pillows'], not: ['won:heartwood'] }, replies: KERF },
    { id: 'returned', when: { has: ['log:returned'], not: ['won:heartwood'] }, replies: KERF },
    { id: 'planting', when: { has: ['won:heartwood'] }, replies: KERF },
    { id: 'idle', replies: KERF },
    ...about('trees', 'marn.read', 'marn.burned', 'wages'),
    ...legends('twelfth_axe'),
    ...hints(DEEP_CHAPTERS, 'sawpit'),
  ],
  herbwife: [
    { id: 'hello', when: { not: ['met:herbwife'] }, replies: [{ id: 'who', facts: ['met:herbwife'], to: 'doses' }] },
    { id: 'doses', sub: true, replies: [{ id: 'more', to: 'door' }, BYE] },
    news('herbwife', 'end', ['won:rootthrone']),
    ...groveNews('herbwife'),
    news('herbwife', 'sleepers', ['won:weepingwood'], ['won:heartwood']),
    // the last heartwood boards: a night's memory for whoever lost theirs, or home to the grove they were cut from
    {
      id: 'days.done',
      when: { has: ['won:days'], not: ['paid:days'] },
      replies: [
        { id: 'pillows', facts: ['paid:days', 'log:pillows', 'bless:mercy'], to: 'pillows' },
        { id: 'returned', facts: ['paid:days', 'log:returned', 'bless:mercy'], to: 'returned' },
        { id: 'think', bye: true },
      ],
    },
    { id: 'pillows', sub: true, replies: [BYE] },
    { id: 'returned', sub: true, replies: [BYE] },
    { id: 'verse', when: { has: ['take:verse'], not: ['won:verse'] }, replies: [{ id: 'hum', facts: ['won:verse'] }] },
    ...errand('leechfen', 90, { items: ['poultice', 'poultice'] }),
    heardOf('herbwife', 'walker', { has: ['road:sleeper'] }),
    ...errand('days', 0, { when: { has: ['won:weepingwood', 'paid:leechfen'] }, chat: [byOne('arcanist', 'list', [], 'list:told')] }).filter((n) => n.id !== 'days.done'),
    { id: 'grove', when: { has: ['won:heartwood'] }, replies: NETTIE },
    { id: 'idle', replies: NETTIE },
    ...about('door', 'tea', 'kerf.pillows', 'kerf.returned', 'list'),
  ],
  forgetter: [
    { id: 'hello', when: { not: ['met:forgetter'] }, replies: [{ id: 'name', facts: ['met:forgetter'], to: 'coat' }] },
    { id: 'coat', sub: true, replies: [{ id: 'more', to: 'child' }, BYE] },
    news('forgetter', 'end', ['won:rootthrone']),
    ...groveNews('forgetter'),
    { id: 'days', when: { has: ['days:book'], not: ['days:slips'] }, replies: [{ id: 'try', facts: ['days:slips'], to: 'days.read' }] },
    { id: 'days.read', sub: true, replies: [BYE] },
    ...favour('pins', 30, ['draught', 'lantern_oil']),
    // what he wrote to himself, sealed, before he forgot: read out, or into the lamp
    { id: 'slip', when: { has: ['paid:pins', 'won:weepingwood'], not: ['slip:read', 'slip:burned'] }, replies: [{ id: 'read', facts: ['slip:read'], to: 'read' }, { id: 'burn', facts: ['slip:burned'], to: 'burned' }, { id: 'think', bye: true }] },
    { id: 'read', sub: true, replies: [BYE] },
    { id: 'burned', sub: true, replies: [BYE] },
    heardOf('forgetter', 'voice', { has: ['won:sporehall'], not: ['won:heartwood'] }),
    { id: 'tree', when: { has: ['won:heartwood'] }, replies: MARN },
    { id: 'idle.read', when: { has: ['slip:read'] }, replies: MARN },
    { id: 'idle.burned', when: { has: ['slip:burned'] }, replies: MARN },
    { id: 'idle', replies: MARN },
    ...about('child', 'slips', 'shoe'),
  ],
  toadcatcher: [
    { id: 'hello', when: { not: ['met:toadcatcher'] }, replies: [{ id: 'hat', facts: ['met:toadcatcher'], to: 'names' }] },
    { id: 'names', sub: true, replies: [{ id: 'more' }, BYE] },
    news('toadcatcher', 'end', ['won:rootthrone']),
    ...groveNews('toadcatcher'),
    news('toadcatcher', 'steps', ['won:drownedsteps'], ['won:sporehall']),
    ...errand('toadmere', 45, { items: ['lantern_oil', 'smoke_bomb'], chat: [relic('thirteenth_step', ['won:sawpit'])] }),
    heardOf('toadcatcher', 'pool', { has: ['paid:toadmere'] }, ['know:glowpool']),
    // whom he showed the way, three years ago
    news('toadcatcher', 'stump', ['paid:toadmere', 'won:weepingwood']),
    { id: 'tall', when: { has: ['won:heartwood'] }, replies: CORRIE },
    { id: 'idle', replies: CORRIE },
    ...about('toads', 'father.read', 'father.burned', 'heel'),
    ...legends('thirteenth_step'),
  ],

  // ---- Highbough, where nobody may cut so much as a twig
  beekeeper: [
    { id: 'hello', when: { not: ['met:beekeeper'] }, replies: [{ id: 'we', facts: ['met:beekeeper'], to: 'we' }] },
    { id: 'we', sub: true, replies: [{ id: 'more' }, BYE] },
    news('beekeeper', 'end', ['won:rootthrone']),
    ...groveNews('beekeeper'),
    news('beekeeper', 'caps', ['won:sporehall'], ['won:heartwood']),
    ...errand('mothfield', 110, { items: ['mana_vial', 'draught'], chat: [relic('vespers_veil')] }),
    ...favour('dust', 40, ['smoke_bomb', 'smoke_bomb']),
    heardOf('beekeeper', 'apple', { has: ['paid:mothfield'] }, ['know:firstseed']),
    { id: 'hum', when: { has: ['won:heartwood'] }, replies: WILMET },
    { id: 'idle', replies: WILMET },
    ...about('honey', 'spoon', 'grain.sown', 'grain.sealed'),
    ...legends('vespers_veil'),
  ],
  boughwarden: [
    { id: 'hello', when: { not: ['met:boughwarden'] }, replies: [{ id: 'who', facts: ['met:boughwarden'], to: 'rule' }, { id: 'steel', facts: ['met:boughwarden'], to: 'steel' }] },
    ...about('rule', 'steel'),
    news('boughwarden', 'end', ['won:rootthrone']),
    ...groveNews('boughwarden'),
    news('boughwarden', 'idols', ['won:idolway'], ['won:heartwood']),
    { id: 'pins', when: { has: ['take:pins'], not: ['won:pins'] }, replies: [{ id: 'who', facts: ['won:pins'], to: 'pins.box' }] },
    { id: 'pins.box', sub: true, replies: [BYE] },
    ...errand('vinebridge', 120, { items: ['draught', 'poultice'] }),
    heardOf('boughwarden', 'bog', { has: ['road:bogged'], not: ['won:heartwood'] }),
    heardOf('boughwarden', 'nest', { has: ['paid:vinebridge'] }, ['know:oldnest']),
    { id: 'tree', when: { has: ['won:heartwood'] }, replies: ISAUDE },
    { id: 'idle', replies: ISAUDE },
    ...about('fall', 'sister', 'marn.read', 'marn.burned'),
    ...hints(DEEP_CHAPTERS, 'sporehall'),
  ],
  // (out of the spore hall)
  grafter: [
    { id: 'hello', when: { not: ['met:grafter'] }, replies: [{ id: 'pot', facts: ['met:grafter'], to: 'pot' }] },
    { id: 'pot', sub: true, replies: [{ id: 'more', to: 'twig' }, BYE] },
    news('grafter', 'end', ['won:rootthrone']),
    ...groveNews('grafter'),
    // the old people's grain, a life in each: put in the ground, or left shut
    { id: 'seed', when: { has: ['won:seedvault'], not: ['seed:sown', 'seed:sealed'] }, replies: [{ id: 'sow', facts: ['seed:sown'], to: 'sown' }, { id: 'seal', facts: ['seed:sealed'], to: 'sealed' }, { id: 'think', bye: true }] },
    { id: 'sown', sub: true, replies: [BYE] },
    { id: 'sealed', sub: true, replies: [BYE] },
    news('grafter', 'crown', ['won:heartwood'], ['won:rootthrone']),
    { id: 'chair', when: { has: ['won:heartwood'] }, replies: QUINCE },
    { id: 'idle', replies: QUINCE },
    ...about('twig', 'arm', 'brother', 'boards.pillows', 'boards.returned'),
  ],
  // (from under the weeping trees)
  rootsinger: [
    { id: 'hello', when: { not: ['met:rootsinger'] }, replies: [{ id: 'well', facts: ['met:rootsinger'], to: 'found' }] },
    { id: 'found', sub: true, replies: [{ id: 'more', to: 'left' }, BYE] },
    news('rootsinger', 'end', ['won:rootthrone']),
    ...groveNews('rootsinger'),
    ...favour('verse', 50, ['holy_water', 'mana_vial']),
    news('rootsinger', 'voice', ['won:heartwood'], ['won:rootthrone']),
    { id: 'near', when: { has: ['won:heartwood'] }, replies: LISS },
    { id: 'song', when: { has: ['paid:verse'] }, replies: LISS },
    { id: 'idle', replies: LISS },
    ...about('left', 'age', ...GROVE_WAYS.map((way) => `age.${way}`), 'grain.sown', 'grain.sealed'),
  ],
};
