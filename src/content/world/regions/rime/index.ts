// The White Marches: eleven years of winter, and the campaign of *The Winter That Was Kept*.

import { LAND_RELICS } from '../../../finds/legends';
import type { RegionDef } from '../../region';
import { decorated } from '../../decor';
import { CHAPTERS } from './chapters';
import { RIME_DECOR } from './decor';
import { ECHOES } from './echoes';
import { CARDS } from './ending';
import { RIME_LANDS } from './ids';
import { LEADS, TALES } from './log';
import { MEETINGS, SERIES } from './meetings';
import { BEDS, PLACES, TRACKS, WORKS } from './places';
import { QUESTS } from './quests';
import { ERRANDS, TALKS } from './talks';

export const RIME: RegionDef = {
  id: 'rime',
  sheet: { w: 128, h: 72 },
  start: 'hearthhold',
  lands: RIME_LANDS,
  rules: {
    nightRisk: 0.18,
    campMeals: 1,
    slow: { land: 'glacier', weather: 'snow', watches: 1 },
    risks: [
      // the Skywatch's lamp turns again
      { has: 'won:skywatch', by: 0.65 },
      // whoever comes to rob is led astray
      { has: 'stag:spared', by: 0.8 },
      { has: 'lit:snowgate', by: 0.8, land: 'tundra' },
      { has: 'built:firepoles', by: 0.7, land: 'glacier' },
    ],
  },
  places: PLACES,
  tracks: TRACKS,
  beds: BEDS,
  works: WORKS,
  chapters: decorated(CHAPTERS, RIME_DECOR),
  quests: decorated(QUESTS, RIME_DECOR),
  folkHome: {
    hearthkeeper: 'hearthhold',
    trapper: 'hearthhold',
    runecarver: 'hearthhold',
    skald: 'hearthhold',
    sledder: 'farcamp',
    icefisher: 'farcamp',
    mourner: 'farcamp',
    housecarl: 'farcamp',
  },
  talks: TALKS,
  errands: ERRANDS,
  meetings: MEETINGS,
  series: SERIES,
  echoes: ECHOES,
  tales: TALES,
  leads: LEADS,
  ending: {
    chapter: 'winterkeep',
    fact: 'winter',
    ways: [
      { id: 'opened', voice: 'mourner' },
      { id: 'kept', voice: 'housecarl' },
      { id: 'shared', voice: 'runecarver' },
    ],
    cards: CARDS,
  },
  relics: LAND_RELICS.rime,
  opening: ['road', 'winter', 'four'],
};
