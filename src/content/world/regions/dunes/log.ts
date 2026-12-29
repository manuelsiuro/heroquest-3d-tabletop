// The Amber Waste in the company's logbook (as ../../log.ts).

import type { Condition, FolkId } from '../../folk';
import type { Lead, TaleKind } from '../../log';
import { relicLeads } from '../../logKit';
import type { PlaceId } from '../../places';

export const TALES: ReadonlyArray<readonly [fact: string, kind: TaleKind]> = [
  // Sunfold
  ['met:wellwarden', 'meeting'],
  ['met:glasswright', 'meeting'],
  ['met:waterseller', 'meeting'],
  ['met:porter', 'meeting'],
  ['won:jackals', 'victory'],
  ['won:saltpan', 'victory'],
  ['won:drywell', 'chapter'],
  ['cup:shown', 'choice'],
  ['cup:sold', 'choice'],
  ['won:bonemarket', 'chapter'],
  ['won:glasskiln', 'chapter'],
  ['cullet:told', 'choice'],
  ['cullet:kept', 'choice'],
  // Lanternhalt
  ['met:caravaner', 'meeting'],
  ['met:astronomer', 'meeting'],
  ['won:wyrmtrack', 'victory'],
  ['won:stargazer', 'victory'],
  ['won:sandgate', 'chapter'],
  ['met:exile', 'meeting'],
  // the lands of Dial
  ['won:mirrorfield', 'chapter'],
  ['met:mirrorer', 'meeting'],
  ['won:stilltomb', 'chapter'],
  ['won:dialcourt', 'chapter'],
  ['won:noonthrone', 'chapter'],
  ['noon:broken', 'choice'],
  ['noon:veiled', 'choice'],
  ['noon:turned', 'choice'],
  // what was carried from one to the other
  ['won:longrope', 'kept'],
  ['won:smokeglass', 'kept'],
  ['won:signature', 'kept'],
  ['won:ninecups', 'meeting'],
  ['yoke:truth', 'choice'],
  ['yoke:kind', 'choice'],
  // what one hero had to say to them
  ['lining:told', 'meeting'],
  ['ford:owned', 'meeting'],
  ['step:heard', 'meeting'],
  ['sum:checked', 'meeting'],
  // what was built or lit for good
  ['lit:sandgate', 'work'],
  ['built:waylamps', 'work'],
  ['built:shadecloth', 'work'],
  ['built:wellhouse', 'work'],
  ['built:duskbell', 'work'],
  // foes who came back
  ['again:jackals', 'back'],
  ['again:saltpan', 'back'],
  ['again:wyrmtrack', 'back'],
  ['again:stargazer', 'back'],
  // on the road (the first meetings that leave a mark are told by it)
  ['road:jar', 'choice'],
  ['meet:amber_jar_back', 'meeting'],
  ['road:scorpion', 'choice'],
  ['meet:amber_scorpion_back', 'meeting'],
  ['road:girl', 'choice'],
  ['meet:amber_shade', 'meeting'],
  ['meet:amber_scales', 'meeting'],
  ['meet:amber_clerk', 'meeting'],
  ['meet:amber_pickers', 'meeting'],
  ['meet:amber_pickers_2', 'meeting'],
  ['meet:amber_pickers_3', 'meeting'],
  ['meet:amber_mirage', 'meeting'],
  ['meet:amber_singing', 'meeting'],
  ['meet:amber_cistern', 'meeting'],
  // what the company came upon in the chapters, of its own doing (./echoes.ts)
  ['echo:cup_shift', 'echo'],
  ['echo:cup_guards', 'echo'],
  ['echo:lamps_ledge', 'echo'],
  ['echo:cullet_cloths', 'echo'],
  ['echo:cullet_crate', 'echo'],
  ['echo:yoke_rope', 'echo'],
  ['echo:yoke_jars', 'echo'],
  ['echo:cloths_court', 'echo'],
  ['echo:scorpion_gate', 'echo'],
  ['echo:girl_door', 'echo'],
];

const fact = (f: string): Condition[] => [{ has: [f] }];

/** What somebody says waits in a chapter. */
const ahead = (who: FolkId, ...chapters: PlaceId[]): Lead[] => chapters.map((at) => ({ id: `${who}.${at}`, heard: fact(`heard:${who}.ahead.${at}`), done: [`won:${at}`], at, who }));

/** A place on no map until somebody tells of it. */
const secret = (at: PlaceId): Lead => ({ id: at, heard: fact(`know:${at}`), done: [`meet:amber_${at}`], at });

export const LEADS: readonly Lead[] = [
  ...ahead('wellwarden', 'drywell', 'bonemarket', 'glasskiln'),
  ...ahead('caravaner', 'sandgate', 'mirrorfield', 'stilltomb', 'dialcourt', 'noonthrone'),
  ...ahead('exile', 'mirrorfield', 'stilltomb', 'dialcourt', 'noonthrone'),
  secret('singing'),
  secret('mirage'),
  secret('cistern'),
  // where the relics lie
  ...relicLeads('dunes'),
];
