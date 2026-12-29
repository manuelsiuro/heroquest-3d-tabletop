// The Wrack Coast in the company's logbook (as ../../log.ts).

import type { Condition, FolkId } from '../../folk';
import type { Lead, TaleKind } from '../../log';
import { relicLeads } from '../../logKit';
import type { PlaceId } from '../../places';
import { COAST_CHAPTERS } from './ids';

export const TALES: ReadonlyArray<readonly [fact: string, kind: TaleKind]> = [
  // the harbour, the island and who lives there
  ['met:harbourmaster', 'meeting'],
  ['met:lampwright', 'meeting'],
  ['met:chandler', 'meeting'],
  ['met:bellringer', 'meeting'],
  ['met:saltchild', 'meeting'],
  ['met:netwife', 'meeting'],
  ['met:ferryman', 'meeting'],
  ['met:wrecker', 'meeting'],
  // the chapters
  ...COAST_CHAPTERS.map((id) => [`won:${id}`, 'chapter'] as const),
  // the side quests, and those who came back
  ...['sealskin', 'smugglers', 'clawpit', 'foglight'].flatMap((id) => [[`won:${id}`, 'victory'], [`again:${id}`, 'back']] as const),
  // errands of words
  ['won:wicks', 'kept'],
  ['won:boot', 'kept'],
  ['won:starboat', 'kept'],
  // the company's choices
  ['key:asked', 'choice'],
  ['key:returned', 'choice'],
  ['strake:named', 'choice'],
  ['strake:covered', 'choice'],
  ['daybook:sold', 'choice'],
  ['daybook:read', 'choice'],
  ['tapes:sewn', 'choice'],
  ['tapes:burned', 'choice'],
  ['bell:told', 'choice'],
  ['bell:silenced', 'choice'],
  ['bell:given', 'choice'],
  // what one hero had to say
  ['lens:told', 'meeting'],
  ['bronze:told', 'meeting'],
  ['headland:told', 'meeting'],
  ['tracks:told', 'meeting'],
  // what was lit or built for good
  ['lit:lampfall', 'work'],
  ['built:lifeboat', 'work'],
  ['built:upperfloor', 'work'],
  ['built:loftstove', 'work'],
  // on the road
  ['road:cart', 'choice'],
  ['road:pilfered', 'choice'],
  ['meet:wrack_cart_paid', 'meeting'],
  ['meet:wrack_cart_sour', 'meeting'],
  ['road:seal', 'choice'],
  ['meet:wrack_seal_back', 'meeting'],
  ['meet:wrack_lamp', 'meeting'],
  ['meet:wrack_letter', 'meeting'],
  ['meet:wrack_choir', 'meeting'],
  ['road:counted', 'choice'],
  ['road:misled', 'choice'],
  ['meet:wrack_gull', 'meeting'],
  ['meet:wrack_gull_3', 'meeting'],
  ['meet:grotto', 'meeting'],
  ['meet:bottle', 'meeting'],
  ['meet:whalefall', 'meeting'],
  // what the company came upon in the chapters, of its own doing (./echoes.ts)
  ...['key_basket', 'key_lamp', 'cart_stall', 'cart_word', 'strake_bolt', 'strake_box', 'book_rest', 'book_sold', 'seal_gift', 'sail_names', 'ash_flask'].map((id) => [`echo:${id}`, 'echo'] as const),
];

const fact = (f: string): Condition[] => [{ has: [f] }];

/** What somebody says waits in a chapter. */
const ahead = (who: FolkId, from: (typeof COAST_CHAPTERS)[number]): Lead[] =>
  COAST_CHAPTERS.slice(COAST_CHAPTERS.indexOf(from)).map((at) => ({ id: `${who}.${at}`, heard: fact(`heard:${who}.ahead.${at}`), done: [`won:${at}`], at, who }));

/** A place on no map until somebody tells of it. */
const secret = (at: PlaceId): Lead => ({ id: at, heard: fact(`know:${at}`), done: [`meet:${at}`], at });

export const LEADS: readonly Lead[] = [
  // what a chapter left in the company's hands, until it is somebody's
  { id: 'key', heard: fact('won:lampfall'), done: ['key:asked', 'key:returned'], at: 'saltmere', who: 'harbourmaster' },
  { id: 'strake', heard: fact('won:wreckers'), done: ['strake:named', 'strake:covered'], at: 'gullrest', who: 'wrecker' },
  { id: 'daybook', heard: fact('won:brinehall'), done: ['daybook:sold', 'daybook:read'], at: 'saltmere', who: 'bellringer' },
  { id: 'tapes', heard: fact('won:hulk'), done: ['tapes:sewn', 'tapes:burned'], at: 'gullrest', who: 'netwife' },
  secret('grotto'),
  secret('bottle'),
  secret('whalefall'),
  ...ahead('lampwright', 'lampfall'),
  ...ahead('ferryman', 'wreckers'),
  // where the relics lie
  ...relicLeads('coast'),
];
