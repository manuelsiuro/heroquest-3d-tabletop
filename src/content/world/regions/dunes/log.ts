// The Amber Waste in the company's logbook (as ../../log.ts).

import type { Lead, TaleKind } from '../../log';
import { ahead, relicLeads, secret } from '../../logKit';
import { DUNES_CHAPTERS } from './ids';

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

export const LEADS: readonly Lead[] = [
  ...ahead('wellwarden', DUNES_CHAPTERS.slice(0, 3)),
  ...ahead('caravaner', DUNES_CHAPTERS, 'sandgate'),
  ...ahead('exile', DUNES_CHAPTERS, 'mirrorfield'),
  secret('singing', 'amber_singing'),
  secret('mirage', 'amber_mirage'),
  secret('cistern', 'amber_cistern'),
  // where the relics lie
  ...relicLeads('dunes'),
];
