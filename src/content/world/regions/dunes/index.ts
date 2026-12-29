// The Amber Waste, and the campaign of The Longest Noon: a land where noon lasts a little longer every day,
// and water is sold by the cup.

import { LAND_RELICS } from '../../../finds/legends';
import type { RegionDef } from '../../region';
import { decorated } from '../../decor';
import { CHAPTERS } from './chapters';
import { DUNES_DECOR } from './decor';
import { ECHOES } from './echoes';
import { ENDING } from './ending';
import { DUNES_LANDS } from './ids';
import { LEADS, TALES } from './log';
import { MEETINGS, SERIES } from './meetings';
import { BEDS, PLACES, TRACKS, WORKS } from './places';
import { QUESTS } from './quests';
import { ERRANDS, TALKS } from './talks';

export const DUNES: RegionDef = {
  id: 'dunes',
  sheet: { w: 128, h: 72 },
  start: 'sunfold',
  lands: DUNES_LANDS,
  rules: {
    // the heat: a road set out on at noon costs a meal more, and what hunts here sleeps through the cold of the night
    nightRisk: -0.08,
    noonMeals: 1,
    risks: [
      // the measure with the false bottom, shown or sold: carters warn their friends, collectors know their debtors
      { has: 'cup:shown', by: 0.75 },
      { has: 'cup:sold', by: 1.25 },
      { has: 'built:waylamps', by: 0.7, land: 'dunes' },
      { has: 'lit:sandgate', by: 0.7, land: 'canyon' },
    ],
  },
  places: PLACES,
  tracks: TRACKS,
  beds: BEDS,
  works: WORKS,
  chapters: decorated(CHAPTERS, DUNES_DECOR),
  quests: decorated(QUESTS, DUNES_DECOR),
  folkHome: {
    wellwarden: 'sunfold',
    glasswright: 'sunfold',
    waterseller: 'sunfold',
    porter: 'sunfold',
    caravaner: 'lanternhalt',
    astronomer: 'lanternhalt',
    mirrorer: 'lanternhalt',
    exile: 'lanternhalt',
  },
  talks: TALKS,
  errands: ERRANDS,
  meetings: MEETINGS,
  series: SERIES,
  echoes: ECHOES,
  tales: TALES,
  leads: LEADS,
  ending: ENDING,
  relics: LAND_RELICS.dunes,
  opening: ['sunlight', 'cup', 'four'],
};
