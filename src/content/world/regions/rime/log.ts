// The White Marches in the company's logbook (as ../../log.ts).

import type { Lead, TaleKind } from '../../log';
import { ahead, fact, relicLeads, secret } from '../../logKit';
import { RIME_CHAPTERS } from './ids';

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

export const LEADS: readonly Lead[] = [
  // what Marta Hobb tells a company that has just come in
  { id: 'trapper', heard: fact('heard:hearthkeeper.trouble'), done: ['take:whitestag', 'won:whitestag'], at: 'hearthhold', who: 'trapper' },
  { id: 'sledder', heard: fact('heard:hearthkeeper.trouble'), done: ['met:sledder'], at: 'farcamp', who: 'sledder' },
  // places on no map until somebody tells of them
  secret('denhollow'),
  { ...secret('amberlake'), who: 'icefisher' },
  secret('lastpine'),
  ...ahead('trapper', RIME_CHAPTERS.slice(0, 3)),
  ...ahead('sledder', RIME_CHAPTERS, 'icenave'),
  ...ahead('housecarl', RIME_CHAPTERS, 'frozenfleet'),
  // where the relics lie
  ...relicLeads('rime'),
];
