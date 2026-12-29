// The Greendeep: a forest as tall as towers, whose trees keep what people remember.

import { LAND_RELICS } from '../../../finds/legends';
import type { RegionDef } from '../../region';
import { decorated } from '../../decor';
import { CHAPTERS } from './chapters';
import { DEEP_DECOR } from './decor';
import { ECHOES } from './echoes';
import { ENDING } from './ending';
import { FOLK_HOME } from './folk';
import { DEEP_LANDS } from './ids';
import { LEADS, TALES } from './log';
import { MEETINGS, SERIES } from './meetings';
import { BEDS, PLACES, TRACKS, WORKS } from './places';
import { QUESTS } from './quests';
import { ERRANDS, TALKS } from './talks';

export const DEEP: RegionDef = {
  id: 'deep',
  sheet: { w: 136, h: 72 },
  start: 'rootfast',
  lands: DEEP_LANDS,
  rules: {
    nightRisk: 0.24,
    risks: [
      // the grove has been given something back, for once
      { has: 'log:returned', by: 0.75 },
      { has: 'built:handrail', by: 0.7, land: 'greendeep' },
      // the falls, whose light goes down the river
      { has: 'lit:lanternfall', by: 0.7, land: 'mire' },
    ],
  },
  places: PLACES,
  tracks: TRACKS,
  beds: BEDS,
  works: WORKS,
  chapters: decorated(CHAPTERS, DEEP_DECOR),
  quests: decorated(QUESTS, DEEP_DECOR),
  folkHome: FOLK_HOME,
  talks: TALKS,
  errands: ERRANDS,
  meetings: MEETINGS,
  series: SERIES,
  echoes: ECHOES,
  tales: TALES,
  leads: LEADS,
  ending: ENDING,
  relics: LAND_RELICS.deep,
  opening: ['spoons', 'sawdust', 'four'],
};
