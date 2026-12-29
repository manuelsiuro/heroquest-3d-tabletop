// The Greendeep in the company's logbook (as ../../log.ts).

import type { Condition, FolkId } from '../../folk';
import type { Lead, TaleKind } from '../../log';
import { relicLeads } from '../../logKit';
import { ECHOES } from './echoes';
import { DEEP_CHAPTERS, DEEP_FOLK, DEEP_MEETINGS, DEEP_SIDES } from './ids';
import { WORKS } from './places';
import { ERRANDS, GROVE_WAYS } from './talks';

const all = (ids: readonly string[], kind: TaleKind, before = ''): Array<[fact: string, kind: TaleKind]> => ids.map((id) => [before + id, kind]);

export const TALES: ReadonlyArray<readonly [fact: string, kind: TaleKind]> = [
  ...all(DEEP_FOLK, 'meeting', 'met:'),
  ...all(DEEP_CHAPTERS, 'chapter', 'won:'),
  ...all(DEEP_SIDES, 'victory', 'won:'),
  ...all(DEEP_SIDES, 'back', 'again:'),
  ...all(Object.keys(ERRANDS), 'kept', 'won:'),
  ...all(['days:book', 'days:slips'], 'meeting'),
  ...all(['slip:read', 'slip:burned', 'log:pillows', 'log:returned', 'seed:sown', 'seed:sealed'], 'choice'),
  ...all(GROVE_WAYS, 'choice', 'grove:'),
  // what one hero had to say to them
  ...all(['wages:said', 'shoe:told', 'stump:told', 'list:told'], 'meeting'),
  // what was built or lit for good
  ...all(['lit:lanternfall', ...WORKS.map((w) => `built:${w.id}`)], 'work'),
  // on the road
  ...all(['road:sleeper', 'road:tine', 'road:bogged', 'road:settled', 'road:porter'], 'choice'),
  ...all(DEEP_MEETINGS, 'meeting', 'meet:'),
  // what the company came upon in the chapters, of its own doing (./echoes.ts)
  ...all(ECHOES.filter((e) => e.when).map((e) => e.id), 'echo', 'echo:'),
];

const fact = (f: string): Condition[] => [{ has: [f] }];

/** What somebody says waits in a chapter. */
const ahead = (who: FolkId, from: number): Lead[] => DEEP_CHAPTERS.slice(from).map((at) => ({ id: `${who}.${at}`, heard: fact(`heard:${who}.ahead.${at}`), done: [`won:${at}`], at, who }));

/** Those whom Garrow Kerf names. */
const named = (id: FolkId, quest: string): Lead => ({ id, heard: fact('heard:sawyer.trouble'), done: [`take:${quest}`, `won:${quest}`], at: 'rootfast', who: id });

export const LEADS: readonly Lead[] = [
  named('herbwife', 'leechfen'),
  named('toadcatcher', 'toadmere'),
  { id: 'lanternfall', heard: fact('heard:boughwarden.fall'), done: ['lit:lanternfall'], at: 'lanternfall', who: 'boughwarden' },
  // places on no map until somebody tells of them
  ...(['glowpool', 'oldnest', 'firstseed'] as const).map((at): Lead => ({ id: at, heard: fact(`know:${at}`), done: [`meet:${at}`], at })),
  ...ahead('sawyer', 0),
  ...ahead('boughwarden', DEEP_CHAPTERS.indexOf('sporehall')),
  // where the relics lie
  ...relicLeads('deep'),
];
