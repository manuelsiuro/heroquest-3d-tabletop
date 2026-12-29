// The ids of this land's places, chapters, side quests and people (docs/worlds.md). Imports nothing. The first two
// places are its villages; `<place>` of a chapter or a side quest is the quest's own id.

export const COAST_PLACES = ['saltmere', 'gullrest', 'lampfall', 'ropewalk', 'wreckers', 'saltchapel', 'brinehall', 'hulk', 'kelpdeep', 'fathom', 'sealskin', 'smugglers', 'clawpit', 'foglight', 'marram', 'teeth', 'gibbet', 'ferrystage', 'grotto', 'bottle', 'whalefall'] as const;
export const COAST_CHAPTERS = ['lampfall', 'ropewalk', 'wreckers', 'saltchapel', 'brinehall', 'hulk', 'kelpdeep', 'fathom'] as const;
export const COAST_SIDES = ['sealskin', 'smugglers', 'clawpit', 'foglight'] as const;
export const COAST_FOLK = ['harbourmaster', 'lampwright', 'netwife', 'bellringer', 'ferryman', 'wrecker', 'chandler', 'saltchild'] as const;
export const COAST_LANDS = ['shore', 'skerries'] as const;
