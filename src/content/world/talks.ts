// What the people of Alderwick and Lastlight say, as data. A villager opens with the first node whose `when`
// holds; an answer may lead to another node (`to`), else the talk goes back to their first words, or
// ends (`bye`). Texts: `talk.<folk>.<node>` and `talk.<folk>.<node>.<reply>`, or `talk.any.<reply>` for
// an answer that is given in many places.
// Facts: `met:<folk>`, `take:<quest>` (promised), `won:<quest>` (done: written by engine/vale.ts for a quest
// or a chapter of the campaign, by the one it was for when it is an errand), `paid:<quest>`, `know:<place>`
// (put on the map), `bless:<blessing>` (rests on the company at once), `heard:<folk>.<node>` (news told once).
// The company's choices: `stone:given|sold` (the ring's heartstone), `wendle:told|spared` (what he did in the
// bellfield), `book:burned|kept` (Pell's), `aldith:truth|kind` (how her brother died). On the way to the last:
// `tally:seen` (the keeper knows the Mantle's wage tally) and `page:read` (its line in the drowned ledger).
// What one hero alone could say to them: `gate:told` (Brannoc made the gate Hanne shut), `watch:relieved` (Kaela
// took her watch), `chair:told` (Quill knows Maelis again).
// The last choice, once the king has fallen (engine/ending.ts): `ledger:burned|read|kept`; `page:saved`: one page was not in the fire.
// `oakes:known`: where the inn's lanterns came from. `late:<folk>`: a choice made after the forge went cold.
// What the logbook writes of them, and of what is `heard`: ./log.ts.

import type { ConsumableId, HeroClass } from '../../engine/types';
import { LEDGER_WAYS } from '../ending';
import { RELIC_IDS, RELICS, type RelicId } from '../finds/legends';
import type { Condition, FolkId } from './folk';

export interface Reply {
  id: string;
  /** Only this hero can say it: their portrait stands beside it. */
  hero?: HeroClass;
  when?: Condition;
  facts?: string[];
  /** Gold the company is paid (engine/talk.ts `pledge` grows it with the level), or the hero pays. */
  gold?: number;
  cost?: number;
  items?: ConsumableId[];
  to?: string;
  bye?: true;
}

export interface TalkNode {
  id: string;
  when?: Condition;
  /** Only reached by an answer. */
  sub?: true;
  replies: Reply[];
}

const BYE: Reply = { id: 'bye', bye: true };
const BACK: Reply = { id: 'back' };

/** A villager's errand: reward due, then offered, then under way. */
const errand = (quest: string, gold: number, extra: { items?: ConsumableId[]; when?: Condition; asks?: Reply[]; chat?: Reply[] } = {}): TalkNode[] => [
  { id: `${quest}.done`, when: { has: [`won:${quest}`], not: [`paid:${quest}`] }, replies: [{ id: 'take', facts: [`paid:${quest}`, `take:${quest}`], gold, items: extra.items }] },
  {
    id: `${quest}.ask`,
    when: { has: extra.when?.has, not: [`take:${quest}`, `won:${quest}`, ...(extra.when?.not ?? [])] },
    replies: [{ id: 'yes', facts: [`take:${quest}`, `know:${quest}`], to: `${quest}.told` }, ...(extra.asks ?? []), { id: 'later', bye: true }],
  },
  { id: `${quest}.told`, sub: true, replies: [BYE] },
  { id: `${quest}.wait`, when: { has: [`take:${quest}`], not: [`won:${quest}`] }, replies: [...(extra.chat ?? []), BYE] },
];

/** The same, but only spoken of when the company asks what is needed (`need`): it never stands before their other words. */
const favour = (quest: string, gold: number, items: ConsumableId[]): TalkNode[] => errand(quest, gold, { items }).map((n) => (n.id.endsWith('.done') ? n : { ...n, sub: true }));
const need = (quest: string): Reply[] => [
  { id: 'need', when: { not: [`take:${quest}`, `won:${quest}`] }, to: `${quest}.ask` },
  { id: 'need', when: { has: [`take:${quest}`], not: [`won:${quest}`] }, to: `${quest}.wait` },
];

/** Something they answer to a question, before the talk goes back to where it was. */
const about = (...ids: string[]): TalkNode[] => ids.map((id) => ({ id, sub: true, replies: [BACK, BYE] }));

/** What they make of something that has happened: said once, before all else, unless it is old news (`old`) by now. */
const news = (folk: FolkId, id: string, has: string[], old: string[] = []): TalkNode => ({ id, when: { has, not: [`heard:${folk}.${id}`, ...old] }, replies: [{ id: 'on', facts: [`heard:${folk}.${id}`] }] });

/** What they say of what became of the king's ledger. */
const ledgerNews = (folk: FolkId): TalkNode[] => LEDGER_WAYS.map((way) => news(folk, `word.${way}`, [`ledger:${way}`]));

/** What they have heard of whom the company met on the roads (meetings.ts), or of a place off them, which is then on the map (`tells`). Said after the news of the story. */
const heardOf = (folk: FolkId, id: string, when: Condition, tells: string[] = []): TalkNode => ({ id, when: { has: when.has, not: [`heard:${folk}.${id}`, ...tells, ...(when.not ?? [])] }, replies: [{ id: 'on', facts: [`heard:${folk}.${id}`, ...tells] }] });

/** The same question, answered as one of the company's choices went (`<fact>:<way>` leads to `<id>.<way>`). */
const asIt = (id: string, fact: string, ways: string[]): Reply[] => ways.map((way) => ({ id, when: { has: [`${fact}:${way}`] }, to: `${id}.${way}` }));

/** A choice whose echo comes with the forge going cold: made after that, it is too fresh to have one (`late:<folk>`). */
const inTime = (folk: FolkId, id: string, fact: string, to: string): Reply[] => [
  { id, when: { not: ['won:cinders'] }, facts: [fact], to },
  { id, when: { has: ['won:cinders'] }, facts: [fact, `late:${folk}`], to },
];

/** What waits in the next chapter, from someone who can tell. */
const CHAPTERS = ['ashgate', 'lanterns', 'bellfield', 'cartographer', 'galleries', 'cinders', 'sunken', 'archive', 'fallinghall', 'throne'];
const ahead = (folk: FolkId, from: string): Reply[] =>
  CHAPTERS.slice(CHAPTERS.indexOf(from)).map((q) => ({ id: 'ahead', when: { has: CHAPTERS.slice(0, CHAPTERS.indexOf(q)).slice(-1).map((x) => `won:${x}`), not: [`won:${q}`] }, facts: [`heard:${folk}.ahead.${q}`], to: `ahead.${q}` }));
const hints = (from: string) => about(...CHAPTERS.slice(CHAPTERS.indexOf(from)).map((q) => `ahead.${q}`));

/**
 * A relic (../finds/legends.ts) someone tells of once the company has come to its quest (`has`): one at a time (the
 * first of several answers alike), for as long as it was neither heard nor found. Where to look is then in the logbook.
 */
const relic = (id: RelicId, has: string[] = []): Reply => ({ id: 'relic', when: { has, not: [`heard:${RELICS[id].teller}.relic.${id}`, `relic:${id}`] }, facts: [`heard:${RELICS[id].teller}.relic.${id}`], to: `relic.${id}` });
const toldBy = (folk: FolkId): RelicId[] => RELIC_IDS.filter((id) => RELICS[id].teller === folk);
/** Those of the chapters, by someone at Lastlight. */
const relics = (folk: FolkId): Reply[] =>
  toldBy(folk).map((id) => relic(id, CHAPTERS.slice(0, CHAPTERS.indexOf(RELICS[id].home)).slice(-1).map((x) => `won:${x}`)));
const legends = (folk: FolkId) => about(...toldBy(folk).map((id) => `relic.${id}`));

const COBB: Reply[] = [relic('shepherds_cast')];
const EAST: Reply[] = [{ id: 'east', when: { not: ['won:ashgate'] }, facts: ['heard:reeve.east'], to: 'east' }, { id: 'east', when: { has: ['won:ashgate'], not: ['won:throne'] }, to: 'east.back' }, relic('moonhowl_medal', ['won:pass'])];
/** Said once, by the one hero it is about. */
const byOne = (hero: HeroClass, id: string, has: string[], fact: string): Reply => ({ id, hero, when: { has, not: [fact] }, facts: [fact], to: id });
const HANNE: Reply[] = [byOne('runesmith', 'gate', ['won:ashgate'], 'gate:told'), byOne('sellsword', 'watch', ['won:bellfield', 'gate:told'], 'watch:relieved')];
const KEEPER: Reply[] = [...ahead('keeper', 'ashgate'), ...relics('keeper'), ...need('flour'), { id: 'king', to: 'king' }, { id: 'others', when: { has: ['won:lanterns'] }, to: 'others' }, ...HANNE, BYE];
const PELL: Reply[] = [{ id: 'king', to: 'king' }, ...asIt('wendle', 'wendle', ['told', 'spared']), BYE];
const WENDLE: Reply[] = [...need('names'), { id: 'king', to: 'king' }, ...asIt('stone', 'stone', ['given', 'sold']), BYE];
const ODO: Reply[] = [...ahead('odo', 'galleries'), ...relics('odo'), ...need('supper'), { id: 'king', to: 'king' }, ...asIt('pell', 'book', ['burned', 'kept']), { id: 'columns', hero: 'runesmith', when: { has: ['won:fallinghall'] }, to: 'columns' }, BYE];
/** The page about her brother: brought back to him, unless it lay in the ledger when that was burned. */
const CRANE: Reply[] = [
  // (his recorded words say the vale's debts were burned: not when the ledger was read out or kept whole)
  ...(['ledger:read', 'ledger:kept'] as const).map((way): Reply => ({ id: 'crane', when: { has: ['aldith:truth', way] }, to: 'crane.whole' })),
  { id: 'crane', when: { has: ['aldith:truth'], not: ['ledger:read', 'ledger:kept'] }, to: 'crane.truth' },
  { id: 'crane', when: { has: ['aldith:kind', 'ledger:burned'], not: ['page:saved'] }, to: 'crane.ash' },
  { id: 'crane', when: { has: ['aldith:kind'] }, to: 'crane.kind' },
];
const QUILL: Reply[] = [{ id: 'ledger', when: { not: ['won:throne'] }, facts: ['oakes:known'], to: 'ledger' }, { id: 'ledger', when: { has: ['won:throne'], not: LEDGER_WAYS.map((way) => `ledger:${way}`) }, facts: ['oakes:known'], to: 'ledger.closed' }, ...asIt('ledger', 'ledger', [...LEDGER_WAYS]).map((r) => ({ ...r, facts: ['oakes:known'] })), { id: 'king', to: 'king' }, ...CRANE, byOne('arcanist', 'chair', [], 'chair:told'), BYE];
const TAM: Reply[] = [relic('unblinking_ring', ['know:barrow']), { id: 'news', facts: ['heard:innkeeper.news'], to: 'news' }, { id: 'lanterns', when: { has: ['oakes:known'] }, facts: ['heard:innkeeper.lanterns'], to: 'lanterns' }, BYE];
const ROUND: Reply[] = [{ id: 'round', cost: 10, facts: ['met:innkeeper', 'know:barrow'], to: 'rumour' }, ...TAM];
const SORLEY: Reply[] = [{ id: 'shrine', facts: ['heard:priest.shrine'], to: 'shrine' }, ...asIt('aldith', 'aldith', ['truth', 'kind']), BYE];

/** An errand for someone of the vale: each fact it still wants, in turn, and who has it. */
export const ERRANDS: Partial<Record<string, Array<[fact: string, from: FolkId, needs?: string]>>> = {
  flour: [['won:flour', 'reeve']],
  names: [['won:names', 'priest']],
  supper: [['won:supper', 'burner']],
  tally: [['tally:seen', 'keeper'], ['page:read', 'archivist', 'won:archive'], ['won:tally', 'keeper']],
};

export const TALKS: Record<FolkId, TalkNode[]> = {
  reeve: [
    { id: 'hello', when: { not: ['met:reeve'] }, replies: ['who', 'work'].flatMap((id) => [{ id, when: { not: ['won:wolves'] }, facts: ['met:reeve', 'heard:reeve.trouble'], to: 'trouble' }, { id, when: { has: ['won:wolves'] }, facts: ['met:reeve'] }]) },
    { id: 'trouble', sub: true, replies: [{ id: 'ask' }, BYE] },
    news('reeve', 'end', ['won:throne']),
    ...ledgerNews('reeve'),
    news('reeve', 'smoke', ['won:cinders'], ['won:throne']),
    news('reeve', 'gate', ['won:ashgate'], ['won:cinders']),
    ...errand('pass', 130).filter((n) => n.id === 'pass.done'),
    { id: 'crown.done', when: { has: ['won:crown'], not: ['paid:crown'] }, replies: [{ id: 'take', facts: ['paid:crown', 'take:crown'], gold: 260, items: ['draught', 'draught'] }] },
    { id: 'flour', when: { has: ['take:flour'], not: ['won:flour'] }, replies: [{ id: 'cart', facts: ['won:flour'] }] },
    // her brother, who kept the beacon and let it go dark: the page as it is written, or only its better half
    {
      id: 'tally.done',
      when: { has: ['won:tally'], not: ['paid:tally'] },
      replies: [
        { id: 'truth', facts: ['paid:tally', 'aldith:truth', 'bless:fortune'], to: 'truth' },
        { id: 'kind', facts: ['paid:tally', 'aldith:kind', 'bless:fortune'], to: 'kind' },
        { id: 'think', bye: true },
      ],
    },
    { id: 'truth', sub: true, replies: [BYE] },
    { id: 'kind', sub: true, replies: [BYE] },
    heardOf('reeve', 'axle', { has: ['road:axle'] }),
    ...errand('pass', 130, { when: { has: ['won:wolves'] }, chat: EAST }).filter((n) => n.id !== 'pass.done'),
    ...errand('crown', 260, { when: { has: ['won:pass'] }, asks: [relic('moonhowl_medal')], chat: EAST }).filter((n) => n.id !== 'crown.done'),
    ...errand('tally', 0, { when: { has: ['paid:crown'] }, chat: EAST }).filter((n) => n.id !== 'tally.done'),
    { id: 'name.truth', when: { has: ['aldith:truth'] }, replies: [...EAST, BYE] },
    { id: 'name.kind', when: { has: ['aldith:kind'] }, replies: [...EAST, BYE] },
    { id: 'idle', replies: [{ id: 'news', to: 'news' }, ...EAST, BYE] },
    { id: 'news', sub: true, replies: [BYE] },
    { id: 'east', sub: true, replies: [BYE] },
    ...about('east.back'),
    ...legends('reeve'),
  ],
  shepherd: [
    news('shepherd', 'end', ['won:throne']),
    news('shepherd', 'grass', ['won:cinders'], ['won:throne']),
    news('shepherd', 'dog', ['won:ashgate'], ['won:cinders']),
    news('shepherd', 'blankets', ['paid:flour']),
    ...errand('wolves', 80, { asks: COBB, chat: [...COBB, { id: 'track', hero: 'ranger', to: 'track' }] }),
    ...about('track'),
    heardOf('shepherd', 'wolf', { has: ['road:wolf'] }),
    { id: 'after', when: { has: ['won:crown'] }, replies: [...COBB, BYE] },
    { id: 'idle', replies: [{ id: 'pass', facts: ['heard:shepherd.pass'], to: 'pass' }, ...COBB, BYE] },
    { id: 'pass', sub: true, replies: [BYE] },
    ...legends('shepherd'),
  ],
  burner: [
    news('burner', 'end', ['won:throne']),
    news('burner', 'forge', ['won:cinders'], ['won:throne']),
    news('burner', 'cages', ['won:cartographer'], ['won:cinders']),
    ...errand('burners', 60, { items: ['fire_flask', 'fire_flask', 'lantern_oil'], chat: [{ id: 'coat', hero: 'ranger', to: 'coat' }] }),
    ...about('coat'),
    { id: 'supper', when: { has: ['take:supper', 'won:burners'], not: ['won:supper'] }, replies: [{ id: 'five', facts: ['won:supper'] }] },
    heardOf('burner', 'bird', { has: ['paid:burners'] }, ['know:hermit']),
    { id: 'idle', replies: [BYE] },
  ],
  priest: [
    news('priest', 'end', ['won:throne']),
    ...ledgerNews('priest'),
    news('priest', 'sock', ['won:sunken'], ['won:throne']),
    news('priest', 'bell', ['won:bellfield'], ['won:sunken']),
    { id: 'names', when: { has: ['take:names'], not: ['won:names'] }, replies: [{ id: 'read', facts: ['won:names'] }] },
    // the heartstone the company brought back from the ring: given up, or kept to sell
    {
      id: 'stone',
      when: { has: ['won:sisters'], not: ['paid:sisters'] },
      replies: [
        { id: 'give', facts: ['paid:sisters', 'take:sisters', 'stone:given', 'bless:mercy'], gold: 60, to: 'given' },
        { id: 'keep', facts: ['paid:sisters', 'take:sisters', 'stone:sold'], gold: 200, to: 'kept' },
        { id: 'think', bye: true },
      ],
    },
    { id: 'given', sub: true, replies: [BYE] },
    { id: 'kept', sub: true, replies: [BYE] },
    heardOf('priest', 'purse', { has: ['road:robbed'], not: ['road:squared'] }),
    ...errand('sisters', 60).filter((n) => n.id !== 'sisters.done'),
    { id: 'cold', when: { has: ['stone:sold'] }, replies: SORLEY },
    { id: 'warm', replies: SORLEY },
    { id: 'shrine', sub: true, replies: [BYE] },
    ...about('aldith.truth', 'aldith.kind'),
  ],
  innkeeper: [
    news('innkeeper', 'end', ['won:throne']),
    ...ledgerNews('innkeeper'),
    news('innkeeper', 'pot', ['won:throne', 'book:burned']),
    news('innkeeper', 'lights', ['won:throne', 'book:kept']),
    news('innkeeper', 'boots', ['won:galleries'], ['won:throne']),
    news('innkeeper', 'dragon', ['won:ashgate'], ['won:galleries']),
    news('innkeeper', 'uncle', ['paid:names']),
    { id: 'barrow.done', when: { has: ['won:barrow'], not: ['paid:barrow'] }, replies: [{ id: 'take', facts: ['paid:barrow'], items: ['draught'] }] },
    // (met only once the beacon burns, he has his third lantern already)
    { id: 'late', when: { has: ['won:crown'], not: ['met:innkeeper'] }, replies: ROUND },
    { id: 'hello', when: { not: ['met:innkeeper'] }, replies: ROUND },
    { id: 'rumour', sub: true, replies: [BYE] },
    heardOf('innkeeper', 'eels', { has: ['met:innkeeper', 'paid:barrow'] }, ['know:weir']),
    { id: 'news', sub: true, replies: [{ id: 'round', when: { not: ['know:barrow'] }, cost: 10, facts: ['met:innkeeper', 'know:barrow'], to: 'rumour' }, BYE] },
    ...about('lanterns'),
    ...legends('innkeeper'),
    { id: 'after', when: { has: ['won:crown'] }, replies: TAM },
    { id: 'idle', replies: TAM },
  ],

  // ---- Lastlight: whoever holds it together, and those who came out of the city since
  keeper: [
    { id: 'hello', when: { not: ['met:keeper'] }, replies: [{ id: 'who', facts: ['met:keeper'], to: 'camp' }, { id: 'going', facts: ['met:keeper'], to: 'going' }] },
    ...about('camp', 'going'),
    ...favour('flour', 40, ['draught', 'holy_water']),
    // the Mantle's wage tally, off the beacon; and later what the ledger says of the gate she shut
    { id: 'tally.read', when: { has: ['take:tally'], not: ['tally:seen'] }, replies: [{ id: 'quill', when: { has: ['won:archive'] }, facts: ['tally:seen'], to: 'tally.quill' }, { id: 'wait', when: { not: ['won:archive'] }, facts: ['tally:seen'], to: 'tally.later' }] },
    ...about('tally.quill', 'tally.later'),
    { id: 'purse', when: { has: ['page:read'], not: ['won:tally'] }, replies: [{ id: 'brother', facts: ['won:tally'], to: 'purse.told' }] },
    { id: 'purse.told', sub: true, replies: [BYE] },
    ...ledgerNews('keeper'),
    news('keeper', 'beacon', ['won:crown']),
    news('keeper', 'letter', ['won:cartographer'], ['won:cinders']),
    heardOf('keeper', 'bed', { has: ['road:family'] }),
    { id: 'end', when: { has: ['won:throne'] }, replies: [...asIt('after', 'aldith', ['truth', 'kind']), { id: 'after', when: { not: ['aldith:truth', 'aldith:kind'] }, to: 'after.plain' }, ...KEEPER] },
    { id: 'last', when: { has: ['won:fallinghall'] }, replies: KEEPER },
    { id: 'crowd', when: { has: ['won:archive'] }, replies: KEEPER },
    { id: 'smoke', when: { has: ['won:cinders'] }, replies: KEEPER },
    { id: 'bell', when: { has: ['won:bellfield'] }, replies: KEEPER },
    { id: 'bowls', when: { has: ['won:ashgate'] }, replies: KEEPER },
    { id: 'idle', replies: KEEPER },
    { id: 'others', sub: true, replies: [...asIt('wendle', 'wendle', ['told', 'spared']), ...asIt('pell', 'book', ['burned', 'kept']), BACK] },
    ...about('king', 'wendle.told', 'wendle.spared', 'pell.burned', 'pell.kept', 'after.truth', 'after.kind', 'after.plain', 'gate', 'watch'),
    ...hints('ashgate'),
    ...legends('keeper'),
  ],
  pell: [
    { id: 'hello', when: { not: ['met:pell'] }, replies: [{ id: 'calm', facts: ['met:pell'] }] },
    heardOf('pell', 'giant', { has: ['road:giant'] }),
    { id: 'end.burned', when: { has: ['won:throne', 'book:burned'] }, replies: PELL },
    { id: 'end.kept', when: { has: ['won:throne', 'book:kept'] }, replies: PELL },
    { id: 'end.book', when: { has: ['won:throne'] }, replies: PELL },
    { id: 'smoke.burned', when: { has: ['won:cinders', 'book:burned'] }, replies: PELL },
    { id: 'smoke.kept', when: { has: ['won:cinders', 'book:kept'], not: ['late:pell'] }, replies: PELL },
    { id: 'idle.burned', when: { has: ['book:burned'] }, replies: PELL },
    { id: 'idle.kept', when: { has: ['book:kept'] }, replies: PELL },
    { id: 'idle', replies: [{ id: 'book', to: 'book' }, ...PELL] },
    // the book that read itself aloud through him: into the fire, or one page of it learnt properly
    { id: 'book', when: { not: ['book:burned', 'book:kept', 'won:throne'] }, sub: true, replies: [{ id: 'burn', facts: ['book:burned'], to: 'burned' }, ...inTime('pell', 'keep', 'book:kept', 'kept'), { id: 'look', hero: 'arcanist', to: 'book.look' }, { id: 'think' }] },
    { id: 'book.look', sub: true, replies: [{ id: 'choose', to: 'book' }, BYE] },
    ...about('burned', 'kept', 'king', 'wendle.told', 'wendle.spared'),
  ],
  wendle: [
    // he asks if he hurt anyone: what he did with the scythe, or a kinder answer
    { id: 'hello', when: { not: ['wendle:told', 'wendle:spared'] }, replies: [{ id: 'tell', facts: ['wendle:told'], to: 'told' }, ...inTime('wendle', 'spare', 'wendle:spared', 'spared'), { id: 'think', bye: true }] },
    // what it does to him shows another day
    { id: 'told', sub: true, replies: [BYE] },
    { id: 'spared', sub: true, replies: [BYE] },
    ...favour('names', 60, ['holy_water', 'holy_water']),
    { id: 'end', when: { has: ['won:throne'] }, replies: [...asIt('self', 'wendle', ['told', 'spared']), ...WENDLE] },
    { id: 'sleep', when: { has: ['won:cinders', 'wendle:told'] }, replies: WENDLE },
    { id: 'notch', when: { has: ['won:cinders'], not: ['late:wendle'] }, replies: WENDLE },
    { id: 'idle', replies: WENDLE },
    ...about('king', 'stone.given', 'stone.sold', 'self.told', 'self.spared'),
  ],
  odo: [
    { id: 'hello', when: { not: ['met:odo'] }, replies: [{ id: 'walked', facts: ['met:odo'] }] },
    ...favour('supper', 70, ['lantern_oil', 'mana_vial']),
    heardOf('odo', 'bones', { has: ['know:bones'] }),
    { id: 'end', when: { has: ['won:throne'] }, replies: ODO },
    { id: 'hall', when: { has: ['won:fallinghall'] }, replies: ODO },
    { id: 'river', when: { has: ['won:sunken'] }, replies: ODO },
    { id: 'idle', replies: ODO },
    ...about('king', 'pell.burned', 'pell.kept', 'columns'),
    ...hints('galleries'),
    ...legends('odo'),
  ],
  archivist: [
    { id: 'hello', when: { not: ['met:archivist'] }, replies: [{ id: 'dry', facts: ['met:archivist'] }] },
    ...ledgerNews('archivist'),
    { id: 'page', when: { has: ['take:tally', 'tally:seen'], not: ['page:read', 'ledger:burned'] }, replies: [{ id: 'read', facts: ['page:read'], to: 'page.two' }] },
    { id: 'page.saved', when: { has: ['take:tally', 'tally:seen', 'ledger:burned'], not: ['page:read'] }, replies: [{ id: 'read', facts: ['page:read', 'page:saved'], to: 'page.two' }] },
    { id: 'page.two', sub: true, replies: [BYE] },
    { id: 'end', when: { has: ['won:throne'] }, replies: QUILL },
    { id: 'idle', replies: QUILL },
    ...about('ledger', 'ledger.closed', ...LEDGER_WAYS.map((way) => `ledger.${way}`), 'king', 'crane.truth', 'crane.whole', 'crane.kind', 'crane.ash', 'chair'),
  ],
};
