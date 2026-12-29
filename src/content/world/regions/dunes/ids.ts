// The ids of this land's places, chapters, side quests and people (docs/worlds.md). Imports nothing. The first two
// places are its villages; `<place>` of a chapter or a side quest is the quest's own id.

export const DUNES_PLACES = ['sunfold', 'lanternhalt', 'drywell', 'bonemarket', 'glasskiln', 'sandgate', 'mirrorfield', 'stilltomb', 'dialcourt', 'noonthrone', 'jackals', 'saltpan', 'wyrmtrack', 'stargazer', 'figgrove', 'colossus', 'windcatch', 'mirage', 'singing', 'cistern'] as const;
export const DUNES_CHAPTERS = ['drywell', 'bonemarket', 'glasskiln', 'sandgate', 'mirrorfield', 'stilltomb', 'dialcourt', 'noonthrone'] as const;
export const DUNES_SIDES = ['jackals', 'saltpan', 'wyrmtrack', 'stargazer'] as const;
export const DUNES_FOLK = ['wellwarden', 'glasswright', 'waterseller', 'porter', 'caravaner', 'astronomer', 'mirrorer', 'exile'] as const;
export const DUNES_LANDS = ['dunes', 'canyon'] as const;
