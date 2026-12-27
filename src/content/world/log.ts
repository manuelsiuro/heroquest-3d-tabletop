// The company's logbook (engine/logbook.ts): what is written in it, as data. It is read from what the
// vale remembers (./talks.ts on facts), so an old campaign has its past too. Beside those facts it knows
// `meet:<meeting>` (met on the road), `deed:<place>` (the place's deed was done),
// `bond:<pair>` (their last talk by the fire is over, ../fireside.ts), and of the relics
// (../finds/legends.ts) `relic:<id>` (the company has it) and `woke:<id>`.
// A new fact needs a row here, or a word in tests/logbook.test.ts on why it has none.

import { PAIR_IDS } from '../bonds';
import type { Condition, FolkId } from './folk';
import { FOLK_HOME } from './folk';
import { RELIC_IDS, RELICS } from '../finds/legends';
import { placeOf, type PlaceId } from './places';

/** What sort of thing it was: its sign on the page. */
export type TaleKind = 'chapter' | 'victory' | 'choice' | 'kept' | 'meeting' | 'work' | 'back' | 'echo' | 'bond' | 'relic';

/**
 * The story so far: a fact and its sort. Texts: `tale.<fact>`, with dots for its colons, one or two sentences
 * the company writes itself ("we"). Told in the order things happened.
 */
export const TALES: ReadonlyArray<readonly [fact: string, kind: TaleKind]> = [
  // Alderwick and its quests
  ['met:reeve', 'meeting'],
  ['met:innkeeper', 'meeting'],
  ['won:wolves', 'victory'],
  ['won:burners', 'victory'],
  ['won:sisters', 'victory'],
  ['stone:given', 'choice'],
  ['stone:sold', 'choice'],
  ['won:barrow', 'victory'],
  ['won:pass', 'victory'],
  ['won:crown', 'victory'],
  // Varnhold, chapter by chapter, and who came out of it
  ['won:ashgate', 'chapter'],
  ['met:keeper', 'meeting'],
  ['won:flour', 'kept'],
  ['heard:shepherd.blankets', 'kept'],
  ['won:lanterns', 'chapter'],
  ['met:pell', 'meeting'],
  ['book:burned', 'choice'],
  ['book:kept', 'choice'],
  ['won:bellfield', 'chapter'],
  ['wendle:told', 'choice'],
  ['wendle:spared', 'choice'],
  ['won:names', 'kept'],
  ['heard:innkeeper.uncle', 'kept'],
  ['won:cartographer', 'chapter'],
  ['met:odo', 'meeting'],
  ['won:supper', 'kept'],
  ['won:galleries', 'chapter'],
  ['won:cinders', 'chapter'],
  ['won:sunken', 'chapter'],
  ['heard:priest.sock', 'kept'],
  ['won:archive', 'chapter'],
  ['met:archivist', 'meeting'],
  // what one hero had to say to them
  ['gate:told', 'meeting'],
  ['watch:relieved', 'kept'],
  ['chair:told', 'meeting'],
  // the king's wages
  ['page:read', 'meeting'],
  ['won:tally', 'meeting'],
  ['aldith:truth', 'choice'],
  ['aldith:kind', 'choice'],
  ['won:fallinghall', 'chapter'],
  ['won:throne', 'chapter'],
  ['heard:innkeeper.pot', 'choice'],
  ['heard:innkeeper.lights', 'choice'],
  // the last word
  ['ledger:burned', 'choice'],
  ['ledger:read', 'choice'],
  ['ledger:kept', 'choice'],
  ['page:saved', 'meeting'],
  // what was built or lit for good
  ['lit:ashgate', 'work'],
  ['built:palisade', 'work'],
  ['built:roof', 'work'],
  ['built:houses', 'work'],
  ['built:names', 'work'],
  // foes who came back
  ['again:wolves', 'back'],
  ['again:barrow', 'back'],
  ['again:pass', 'back'],
  ['again:crown', 'back'],
  // the relics, awake
  ...RELIC_IDS.map((id) => [`woke:${id}`, 'relic'] as const),
  // two heroes who have told each other everything
  ...PAIR_IDS.map((p) => [`bond:${p}`, 'bond'] as const),
  // on the road
  ['road:axle', 'choice'],
  ['meet:axle_paid', 'meeting'],
  ['road:robbed', 'choice'],
  ['meet:axle_sour', 'meeting'],
  ['road:squared', 'choice'],
  ['road:giant', 'choice'],
  ['meet:giant_wakes', 'meeting'],
  ['road:family', 'choice'],
  ['meet:family_fire', 'meeting'],
  ['road:wolf', 'choice'],
  ['meet:wolf_guide', 'meeting'],
  ['meet:goose', 'meeting'],
  ['meet:deadlight', 'meeting'],
  ['meet:guard', 'meeting'],
  ['meet:scholar', 'meeting'],
  ['meet:satyr', 'meeting'],
  ['meet:goblins', 'meeting'],
  ['meet:goblins_3', 'meeting'],
  ['meet:sphinx', 'meeting'],
  ['meet:sphinx_3', 'meeting'],
  ['meet:cyclops', 'meeting'],
  ['meet:weir', 'meeting'],
  ['meet:hermit', 'meeting'],
  ['meet:bones', 'meeting'],
  // what the company came upon in the chapters, of its own doing (./echoes.ts)
  ['echo:family_cellar', 'echo'],
  ['echo:pell_lights', 'echo'],
  ['echo:pell_parcel', 'echo'],
  ['echo:stone_quiet', 'echo'],
  ['echo:stone_cold', 'echo'],
  ['echo:perrin_bar', 'echo'],
  ['echo:pip_trades', 'echo'],
  ['echo:pip_cousins', 'echo'],
  ['echo:grey_wolf', 'echo'],
  ['echo:perrin_chalk', 'echo'],
  ['echo:wendle_bells', 'echo'],
  ['echo:wendle_apples', 'echo'],
  ['echo:house_buckets', 'echo'],
  ['echo:giant_grille', 'echo'],
  ['echo:ralf_truth', 'echo'],
  ['echo:ralf_kind', 'echo'],
];

/** Something the company was told of, that points somewhere. Text: `lead.<id>`. */
export interface Lead {
  id: string;
  /** What shows that somebody did tell it: any of these. */
  heard: readonly Condition[];
  /** Any of these facts: it was followed up, and is struck off. */
  done: readonly string[];
  /** Where it points. */
  at: PlaceId;
  /** Who told it, or whom it is about. */
  who?: FolkId;
}

const fact = (f: string): Condition[] => [{ has: [f] }];

/** The three Aldith names. (Before `heard:reeve.trouble` was noted, only a company that had not met the wolves yet was told of them.) */
const named = (id: FolkId, quest: string): Lead => ({
  id,
  heard: [{ has: ['heard:reeve.trouble'] }, { has: ['met:reeve'], not: ['won:wolves'] }],
  done: [`take:${quest}`, `won:${quest}`],
  at: FOLK_HOME[id],
  who: id,
});

/** What somebody at Lastlight says waits in a chapter. */
const ahead = (who: FolkId, ...chapters: PlaceId[]): Lead[] =>
  chapters.map((at) => ({ id: `${who}.${at}`, heard: fact(`heard:${who}.ahead.${at}`), done: [`won:${at}`], at, who }));

export const LEADS: readonly Lead[] = [
  named('shepherd', 'wolves'),
  named('burner', 'burners'),
  named('priest', 'sisters'),
  { id: 'heartstone', heard: fact('take:sisters'), done: ['paid:sisters'], at: 'alderwick', who: 'priest' },
  { id: 'oilcoat', heard: fact('take:burners'), done: ['won:cartographer'], at: 'cartographer', who: 'burner' },
  { id: 'ledge', heard: fact('heard:shepherd.pass'), done: ['won:pass'], at: 'pass', who: 'shepherd' },
  { id: 'mill', heard: fact('heard:innkeeper.news'), done: ['deed:mill'], at: 'mill', who: 'innkeeper' },
  { id: 'shrine', heard: fact('heard:priest.shrine'), done: ['deed:shrine'], at: 'shrine', who: 'priest' },
  { id: 'east', heard: fact('heard:reeve.east'), done: ['won:ashgate'], at: 'ashgate', who: 'reeve' },
  { id: 'lanterns', heard: fact('oakes:known'), done: ['heard:innkeeper.lanterns'], at: 'alderwick', who: 'innkeeper' },
  // places on no map until somebody tells of them
  { id: 'barrow', heard: fact('know:barrow'), done: ['won:barrow'], at: 'barrow', who: 'innkeeper' },
  { id: 'weir', heard: fact('know:weir'), done: ['meet:weir'], at: 'weir' },
  { id: 'hermit', heard: fact('know:hermit'), done: ['meet:hermit'], at: 'hermit' },
  { id: 'bones', heard: fact('know:bones'), done: ['meet:bones'], at: 'bones' },
  ...ahead('keeper', 'ashgate', 'lanterns', 'bellfield', 'cartographer', 'galleries', 'cinders', 'sunken', 'archive', 'fallinghall', 'throne'),
  ...ahead('odo', 'galleries', 'cinders', 'sunken', 'archive', 'fallinghall', 'throne'),
  // where the relics lie
  ...RELIC_IDS.map((id): Lead => ({ id: `relic.${id}`, heard: fact(`heard:${RELICS[id].teller}.relic.${id}`), done: [`relic:${id}`], at: placeOf(RELICS[id].home.replace('vale.', ''))!, who: RELICS[id].teller })),
];
