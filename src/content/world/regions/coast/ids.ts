// The ids of this land's places, chapters, side quests and people (docs/worlds.md). Imports nothing. The first two
// places are its villages; `<place>` of a chapter or a side quest is the quest's own id.

export const COAST_PLACES = ['saltmere', 'gullrest', 'lampfall', 'ropewalk', 'wreckers', 'saltchapel', 'brinehall', 'hulk', 'kelpdeep', 'fathom', 'sealskin', 'smugglers', 'clawpit', 'foglight', 'marram', 'teeth', 'gibbet', 'ferrystage', 'grotto', 'bottle', 'whalefall'] as const;
export const COAST_CHAPTERS = ['lampfall', 'ropewalk', 'wreckers', 'saltchapel', 'brinehall', 'hulk', 'kelpdeep', 'fathom'] as const;
export const COAST_SIDES = ['sealskin', 'smugglers', 'clawpit', 'foglight'] as const;
export const COAST_FOLK = ['harbourmaster', 'lampwright', 'netwife', 'bellringer', 'ferryman', 'wrecker', 'chandler', 'saltchild'] as const;
export const COAST_LANDS = ['shore', 'skerries'] as const;
/** Who is met on its roads (./meetings.ts); the last three wait at the secret place of their name. */
export const COAST_MEETINGS = ['wrack_cart', 'wrack_cart_paid', 'wrack_cart_sour', 'wrack_seal', 'wrack_seal_back', 'wrack_lamp', 'wrack_letter', 'wrack_choir', 'wrack_assessor', 'wrack_gull', 'wrack_gull_2', 'wrack_gull_3', 'grotto', 'bottle', 'whalefall'] as const;
