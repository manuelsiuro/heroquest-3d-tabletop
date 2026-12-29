// What the people of Saltmere and Gullrest say (as ../../talks.ts says how).
// The company's choices: `key:asked|returned` (the harbour's key, found in Lampfall's door: put to its master before
// everybody, or handed back in private), `strake:named|covered` (whose lanterns they were), `daybook:sold|read` (the salvage
// book, to the chandler or to the bellringer), `tapes:sewn|burned` (the names cut from the drowned's collars).
// What one hero alone could say to them: `lens:told` (Maelis), `bronze:told` (Brannoc), `headland:told` (Kaela), `tracks:told` (Sylwen).
// The last choice, once the captain has fallen: `bell:told|silenced|given`.
// Nobody here lies. They stop talking a little too soon.

import type { FolkId } from '../../folk';
import { about, ahead, asIt, BYE, byOne, errand, favour, heardOf, hints, legends, need, news, relic } from '../../talkKit';
import type { Reply, TalkNode } from '../../talks';
import { COAST_CHAPTERS, type COAST_FOLK } from './ids';

export const BELL_WAYS = ['told', 'silenced', 'given'] as const;

const END = ['won:fathom'];
/** What they say once the captain has fallen, while the bell still waits, and then of what became of it. */
const ends = (folk: FolkId): TalkNode[] => [news(folk, 'end', END, BELL_WAYS.map((way) => `bell:${way}`)), ...BELL_WAYS.map((way) => news(folk, `word.${way}`, [`bell:${way}`]))];
/** Not decided yet: they talk of something else. */
const THINK: Reply = { id: 'think', to: 'idle' };
const aside = (...ids: string[]): TalkNode[] => ids.map((id) => ({ id, sub: true, replies: [BYE] }));

/** The first words with somebody, whatever is asked. */
const hello = (folk: FolkId, to: string): TalkNode => ({ id: 'hello', when: { not: [`met:${folk}`] }, replies: ['who', 'work'].map((id) => ({ id, facts: [`met:${folk}`], to })) });

/** Errands of words: each fact still wanted, in turn, and who has it. */
export const ERRANDS: Record<string, Array<[fact: string, from: FolkId, needs?: string]>> = {
  wicks: [['won:wicks', 'netwife']],
  boot: [['won:boot', 'chandler']],
  starboat: [['won:starboat', 'ferryman']],
};
/** What is asked of somebody else on an errand's behalf. */
const askFor = (quest: string): Reply => ({ id: quest, when: { has: [`take:${quest}`], not: [`won:${quest}`] }, facts: [`won:${quest}`], to: quest });

/** The salvage daybook, shown to somebody who would rather have it on a shelf. */
const BOOK: Reply = { id: 'book', when: { has: ['won:brinehall'], not: ['daybook:sold', 'daybook:read'] }, to: 'daybook' };

export const TALKS: Record<(typeof COAST_FOLK)[number], TalkNode[]> = {
  harbourmaster: [
    hello('harbourmaster', 'tide'),
    { id: 'tide', sub: true, replies: [{ id: 'keeper', to: 'keeper' }, BYE] },
    ...aside('keeper'),
    ...ends('harbourmaster'),
    news('harbourmaster', 'chalk', ['won:kelpdeep'], END),
    news('harbourmaster', 'bread', ['won:hulk'], ['won:kelpdeep']),
    heardOf('harbourmaster', 'counted', { has: ['road:counted'] }),
    heardOf('harbourmaster', 'misled', { has: ['road:misled'] }),
    {
      id: 'key',
      when: { has: ['won:lampfall'], not: ['key:asked', 'key:returned'] },
      replies: [{ id: 'asked', facts: ['key:asked'], to: 'asked' }, { id: 'returned', facts: ['key:returned'], to: 'returned' }, THINK],
    },
    ...aside('asked', 'returned'),
    ...errand('clawpit', 120, { when: { has: ['won:lampfall'] }, items: ['draught'], chat: [{ id: 'child', to: 'child' }] }),
    { id: 'idle', replies: [{ id: 'next', to: 'next' }, { id: 'child', to: 'child' }, BYE] },
    ...about('next', 'child'),
  ],
  lampwright: [
    hello('lampwright', 'trade'),
    ...aside('trade'),
    ...ends('lampwright'),
    news('lampwright', 'cocks', ['won:brinehall'], END),
    news('lampwright', 'green', ['won:wreckers'], ['won:brinehall']),
    news('lampwright', 'wick', ['won:lampfall'], ['won:wreckers']),
    heardOf('lampwright', 'lit', { has: ['lit:lampfall'] }),
    ...errand('foglight', 200, { when: { has: ['won:ropewalk'] }, items: ['lantern_oil', 'mana_vial'], chat: [...ahead('lampwright', COAST_CHAPTERS, 'lampfall'), relic('bottled_fog', ['won:ropewalk'])] }),
    ...favour('wicks', 40, ['lantern_oil', 'lantern_oil']),
    {
      id: 'idle',
      replies: [...ahead('lampwright', COAST_CHAPTERS, 'lampfall'), ...need('wicks'), relic('bottled_fog', ['won:ropewalk']), ...asIt('thole', 'key', ['asked', 'returned']), byOne('arcanist', 'lens', ['won:wreckers'], 'lens:told'), BYE],
    },
    ...about('thole.asked', 'thole.returned', 'lens'),
    ...legends('bottled_fog'),
    ...hints(COAST_CHAPTERS, 'lampfall'),
  ],
  netwife: [
    hello('netwife', 'isle'),
    ...aside('isle'),
    ...ends('netwife'),
    news('netwife', 'purser', ['won:hulk'], END),
    news('netwife', 'col', ['won:smugglers']),
    news('netwife', 'plaques', ['won:saltchapel'], ['won:hulk']),
    // her bag, now that there is a man in the loft who knows whose the names were
    {
      id: 'tapes',
      when: { has: ['won:hulk'], not: ['tapes:sewn', 'tapes:burned'] },
      replies: [{ id: 'sewn', facts: ['tapes:sewn'], to: 'sewn' }, { id: 'burned', facts: ['tapes:burned'], to: 'burned' }, THINK],
    },
    ...aside('sewn', 'burned'),
    { id: 'idle', replies: [askFor('wicks'), { id: 'bag', when: { not: ['won:hulk'] }, to: 'bag' }, ...asIt('strake', 'strake', ['named', 'covered']), BYE] },
    ...about('wicks', 'bag', 'strake.named', 'strake.covered'),
  ],
  bellringer: [
    hello('bellringer', 'tolls'),
    ...aside('tolls'),
    ...ends('bellringer'),
    news('bellringer', 'bell', ['won:kelpdeep'], END),
    heardOf('bellringer', 'sold', { has: ['daybook:sold'] }),
    news('bellringer', 'service', ['won:saltchapel'], ['won:hulk']),
    news('bellringer', 'count', ['won:lampfall'], ['won:saltchapel']),
    heardOf('bellringer', 'whale', { has: ['won:ropewalk'] }, ['know:whalefall']),
    { id: 'daybook', when: { has: ['won:brinehall'], not: ['daybook:sold', 'daybook:read'] }, replies: [{ id: 'read', facts: ['daybook:read', 'bless:mercy'], gold: 60, to: 'reading' }, THINK] },
    ...aside('reading'),
    { id: 'idle', replies: [{ id: 'book', to: 'book' }, byOne('runesmith', 'bronze', ['won:saltchapel'], 'bronze:told'), ...asIt('tapes', 'tapes', ['sewn', 'burned']), BYE] },
    ...about('book', 'bronze', 'tapes.sewn', 'tapes.burned'),
  ],
  ferryman: [
    hello('ferryman', 'water'),
    ...aside('water'),
    ...ends('ferryman'),
    news('ferryman', 'oars', ['won:brinehall'], END),
    news('ferryman', 'row', ['won:lampfall'], ['won:brinehall']),
    heardOf('ferryman', 'bottles', { has: ['won:saltchapel'] }, ['know:bottle']),
    ...errand('sealskin', 90, { items: ['poultice', 'poultice'], chat: [askFor('starboat')] }),
    ...favour('boot', 30, ['draught']),
    { id: 'idle', replies: [askFor('starboat'), ...ahead('ferryman', COAST_CHAPTERS, 'wreckers'), ...need('boot'), ...asIt('strake', 'strake', ['named', 'covered']), BYE] },
    ...about('starboat', 'strake.named', 'strake.covered'),
    ...hints(COAST_CHAPTERS, 'wreckers'),
  ],
  wrecker: [
    { id: 'hello', when: { not: ['met:wrecker'] }, replies: ['who', 'lamp'].map((id) => ({ id, facts: ['met:wrecker'], to: 'shed' })) },
    ...aside('shed'),
    ...ends('wrecker'),
    news('wrecker', 'line', ['won:kelpdeep'], END),
    news('wrecker', 'patience', ['won:hulk'], ['won:kelpdeep']),
    {
      id: 'strake',
      when: { not: ['strake:named', 'strake:covered'] },
      replies: [{ id: 'named', facts: ['strake:named'], to: 'named' }, { id: 'covered', facts: ['strake:covered'], to: 'covered' }, THINK],
    },
    ...aside('named', 'covered'),
    { id: 'idle', replies: [{ id: 'trade', to: 'trade' }, relic('strake_pole', ['won:ropewalk']), byOne('sellsword', 'headland', [], 'headland:told'), BYE] },
    ...about('trade', 'headland'),
    ...legends('strake_pole'),
  ],
  chandler: [
    hello('chandler', 'shop'),
    ...aside('shop'),
    ...ends('chandler'),
    { id: 'daybook', sub: true, replies: [{ id: 'sell', facts: ['daybook:sold'], gold: 200, to: 'sold' }, { id: 'no', bye: true }] },
    ...aside('sold'),
    heardOf('chandler', 'read', { has: ['daybook:read'] }),
    news('chandler', 'bread', ['won:hulk'], END),
    news('chandler', 'rope', ['won:ropewalk'], ['won:brinehall']),
    ...errand('smugglers', 110, { when: { has: ['won:ropewalk'] }, items: ['fire_flask', 'smoke_bomb'], asks: [BOOK], chat: [BOOK, askFor('boot'), relic('dry_coat', ['won:saltchapel'])] }),
    { id: 'idle', replies: [BOOK, askFor('boot'), relic('dry_coat', ['won:saltchapel']), { id: 'wet', to: 'wet' }, ...asIt('thole', 'key', ['asked', 'returned']), BYE] },
    ...about('boot', 'wet', 'thole.asked', 'thole.returned'),
    ...legends('dry_coat'),
  ],
  saltchild: [
    hello('saltchild', 'bottle'),
    ...aside('bottle'),
    ...ends('saltchild'),
    news('saltchild', 'list', ['won:hulk'], END),
    news('saltchild', 'lamp', ['won:wreckers'], ['won:hulk']),
    news('saltchild', 'crab', ['won:clawpit']),
    heardOf('saltchild', 'seal', { has: ['road:seal'] }, ['know:grotto']),
    ...errand('starboat', 10, { when: { has: ['won:lampfall'] }, items: ['draught', 'holy_water'], chat: [{ id: 'house', to: 'house' }] }),
    { id: 'idle', replies: [{ id: 'house', to: 'house' }, { id: 'letters', to: 'letters' }, byOne('ranger', 'tracks', ['won:saltchapel'], 'tracks:told'), BYE] },
    ...about('house', 'letters', 'tracks'),
  ],
};
