// The Wrack Coast: a harbour whose lights go out one by one, and the campaign of the bell below.
// The truth of it, which nobody says before the company has seen most of it: for three generations Saltmere lit false
// lamps and lived off the wrecks. Its harbourmaster put the seven true lights out himself, so that the sea would cover
// the hulls before the king's assessor had counted them. He held the lamp the night the *Patience* was lost, and pulled
// one child out of the water: the captain's own. The captain rings the bell for every sailor whose name nobody has said.

import { LAND_RELICS } from '../../../finds/legends';
import type { RegionDef } from '../../region';
import { decorated } from '../../decor';
import { COAST_CHAPTERS } from './chapters';
import { COAST_DECOR } from './decor';
import { ECHOES } from './echoes';
import { ENDING } from './ending';
import { type COAST_FOLK, COAST_LANDS } from './ids';
import { LEADS, TALES } from './log';
import { MEETINGS, SERIES } from './meetings';
import { BEDS, PLACES, TRACKS, WORKS } from './places';
import { COAST_QUESTS } from './quests';
import { ERRANDS, TALKS } from './talks';

const FOLK_HOME: Record<(typeof COAST_FOLK)[number], string> = {
  harbourmaster: 'saltmere',
  lampwright: 'saltmere',
  bellringer: 'saltmere',
  chandler: 'saltmere',
  saltchild: 'saltmere',
  netwife: 'gullrest',
  ferryman: 'gullrest',
  wrecker: 'gullrest',
};

export const COAST: RegionDef = {
  id: 'coast',
  sheet: { w: 136, h: 72 },
  start: 'saltmere',
  lands: COAST_LANDS,
  rules: {
    nightRisk: 0.2,
    risks: [
      { has: 'lit:lampfall', by: 0.8, land: 'shore' },
      { has: 'built:lifeboat', by: 0.7, land: 'shore' },
      { has: 'won:foglight', by: 0.7, land: 'skerries' },
      // the salvage book, sold to those who are in it or read to those who are not
      { has: 'daybook:sold', by: 1.3 },
      { has: 'daybook:read', by: 0.6 },
    ],
  },
  places: PLACES,
  tracks: TRACKS,
  beds: BEDS,
  works: WORKS,
  chapters: decorated(COAST_CHAPTERS, COAST_DECOR),
  quests: decorated(COAST_QUESTS, COAST_DECOR),
  folkHome: FOLK_HOME,
  talks: TALKS,
  errands: ERRANDS,
  meetings: MEETINGS,
  series: SERIES,
  echoes: ECHOES,
  tales: TALES,
  leads: LEADS,
  ending: ENDING,
  relics: LAND_RELICS.coast,
  opening: ['lights', 'autumn', 'strangers'],
};
