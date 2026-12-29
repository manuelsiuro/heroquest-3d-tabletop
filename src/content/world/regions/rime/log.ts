// The White Marches in the company's logbook (as ../../log.ts).

import type { Condition, FolkId } from '../../folk';
import type { Lead, TaleKind } from '../../log';
import { relicLeads } from '../../logKit';
import type { PlaceId } from '../../places';

export const TALES: ReadonlyArray<readonly [fact: string, kind: TaleKind]> = [
  // who the company came to know
  ['met:hearthkeeper', 'meeting'],
  ['met:trapper', 'meeting'],
  ['met:runecarver', 'meeting'],
  ['met:skald', 'meeting'],
  ['met:sledder', 'meeting'],
  ['met:icefisher', 'meeting'],
  ['met:mourner', 'meeting'],
  ['met:housecarl', 'meeting'],
  // chapter by chapter
  ['won:snowgate', 'chapter'],
  ['won:stillmill', 'chapter'],
  ['won:wolfpass', 'chapter'],
  ['won:icenave', 'chapter'],
  ['won:sleepers', 'chapter'],
  ['won:skywatch', 'chapter'],
  ['won:frozenfleet', 'chapter'],
  ['won:winterkeep', 'chapter'],
  // what was asked of it on the way
  ['won:whitestag', 'victory'],
  ['won:trollbridge', 'victory'],
  ['won:mammoth', 'victory'],
  ['won:witchlights', 'victory'],
  ['won:runners', 'kept'],
  ['won:tune', 'kept'],
  ['won:stones', 'kept'],
  // what it decided
  ['beds:burned', 'choice'],
  ['beds:left', 'choice'],
  ['stag:spared', 'choice'],
  ['stag:hunted', 'choice'],
  ['verse:sung', 'choice'],
  ['verse:hushed', 'choice'],
  ['letter:given', 'choice'],
  ['letter:burned', 'choice'],
  ['winter:opened', 'choice'],
  ['winter:kept', 'choice'],
  ['winter:shared', 'choice'],
  // what one hero had to say to them
  ['tracks:read', 'meeting'],
  ['chisel:told', 'meeting'],
  ['verse:counted', 'meeting'],
  ['fare:paid', 'kept'],
  // what was built or lit for good
  ['lit:snowgate', 'work'],
  ['built:firepoles', 'work'],
  ['built:tilestove', 'work'],
  ['built:turfhouse', 'work'],
  // foes who came back
  ['again:whitestag', 'back'],
  ['again:trollbridge', 'back'],
  ['again:mammoth', 'back'],
  ['again:witchlights', 'back'],
  // on the road
  ['road:scarves', 'choice'],
  ['road:snowfolk', 'choice'],
  ['meet:drift_coats', 'meeting'],
  ['road:stove', 'choice'],
  ['meet:drift_stove_warm', 'meeting'],
  ['road:bear', 'choice'],
  ['meet:drift_bear_up', 'meeting'],
  ['meet:drift_lights', 'meeting'],
  ['road:post', 'choice'],
  ['meet:drift_giant', 'meeting'],
  ['meet:drift_giant_3', 'meeting'],
  ['meet:denhollow', 'meeting'],
  ['meet:amberlake', 'meeting'],
  ['meet:lastpine', 'meeting'],
  // of its own doing, come upon in the chapters (./echoes.ts)
  ['echo:gate_light', 'echo'],
  ['echo:beds_burned', 'echo'],
  ['echo:beds_left', 'echo'],
  ['echo:stag_leads', 'echo'],
  ['echo:stag_gone', 'echo'],
  ['echo:bear_dug', 'echo'],
  ['echo:post_path', 'echo'],
  ['echo:stove_left', 'echo'],
  ['echo:verse_rowed', 'echo'],
  ['echo:verse_ring', 'echo'],
  ['echo:letter_read', 'echo'],
  ['echo:letter_ash', 'echo'],
];

const fact = (f: string): Condition[] => [{ has: [f] }];

/** What somebody says waits in a chapter. */
const ahead = (who: FolkId, ...chapters: PlaceId[]): Lead[] =>
  chapters.map((at) => ({ id: `${who}.${at}`, heard: fact(`heard:${who}.ahead.${at}`), done: [`won:${at}`], at, who }));

export const LEADS: readonly Lead[] = [
  // what Marta Hobb tells a company that has just come in
  { id: 'trapper', heard: fact('heard:hearthkeeper.trouble'), done: ['take:whitestag', 'won:whitestag'], at: 'hearthhold', who: 'trapper' },
  { id: 'sledder', heard: fact('heard:hearthkeeper.trouble'), done: ['met:sledder'], at: 'farcamp', who: 'sledder' },
  // places on no map until somebody tells of them
  { id: 'denhollow', heard: fact('know:denhollow'), done: ['meet:denhollow'], at: 'denhollow' },
  { id: 'amberlake', heard: fact('know:amberlake'), done: ['meet:amberlake'], at: 'amberlake', who: 'icefisher' },
  { id: 'lastpine', heard: fact('know:lastpine'), done: ['meet:lastpine'], at: 'lastpine' },
  ...ahead('trapper', 'snowgate', 'stillmill', 'wolfpass'),
  ...ahead('sledder', 'icenave', 'sleepers', 'skywatch', 'frozenfleet', 'winterkeep'),
  ...ahead('housecarl', 'frozenfleet', 'winterkeep'),
  // where the relics lie
  ...relicLeads('rime'),
];
