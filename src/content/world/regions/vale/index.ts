// Harrow Vale, and fallen Varnhold east of it: the first land, and the campaign of the Hollow King.

import { EPILOGUE, LEDGER_VOICE, LEDGER_WAYS, OPENING } from '../../../ending';
import { LAND_RELICS } from '../../../finds/legends';
import { ASHGATE } from '../../../quests/ashgate';
import { LANTERNS } from '../../../quests/lanterns';
import { CARTOGRAPHER } from '../../../quests/cartographer';
import { CINDERS } from '../../../quests/cinders';
import { ARCHIVE } from '../../../quests/archive';
import { THRONE } from '../../../quests/throne';
import { BELLFIELD } from '../../../quests/bellfield';
import { GALLERIES } from '../../../quests/galleries';
import { SUNKEN } from '../../../quests/sunken';
import { FALLINGHALL } from '../../../quests/fallinghall';
import { dressed } from '../../../quests/dressing';
import type { RegionDef } from '../../region';
import { ECHOES } from './echoes';
import { FOLK_HOME } from './folk';
import { VALE_LANDS } from './ids';
import { LEADS, TALES } from './log';
import { MEETINGS, SERIES } from './meetings';
import { BEDS, PLACES, TRACKS, WORKS } from './places';
import { QUESTS } from './quests';
import { ERRANDS, TALKS } from './talks';

export const VALE: RegionDef = {
  id: 'vale',
  sheet: { w: 136, h: 72 },
  start: 'alderwick',
  lookout: 'won:crown',
  lands: VALE_LANDS,
  rules: {
    nightRisk: 0.18,
    // (multiplied in this order, or a chance ends in another digit)
    risks: [
      // the ring's heartstone, given or sold
      { has: 'stone:given', by: 0.5 },
      { has: 'stone:sold', by: 1.35 },
      // the beacon on the Crown
      { has: 'won:crown', by: 0.6 },
      // the watchtower's fire, in Varnhold's streets
      { has: 'lit:ashgate', by: 0.7, chapters: true },
      { has: 'built:palisade', by: 0.7, land: 'forest' },
    ],
  },
  places: PLACES,
  tracks: TRACKS,
  beds: BEDS,
  works: WORKS,
  chapters: [ASHGATE, LANTERNS, BELLFIELD, CARTOGRAPHER, GALLERIES, CINDERS, SUNKEN, ARCHIVE, FALLINGHALL, THRONE].map(dressed),
  quests: QUESTS,
  folkHome: FOLK_HOME,
  talks: TALKS,
  errands: ERRANDS,
  meetings: MEETINGS,
  series: SERIES,
  echoes: ECHOES,
  tales: TALES,
  leads: LEADS,
  ending: { chapter: 'throne', fact: 'ledger', ways: LEDGER_WAYS.map((id) => ({ id, voice: LEDGER_VOICE[id] })), cards: EPILOGUE },
  relics: LAND_RELICS.vale,
  opening: OPENING,
};
