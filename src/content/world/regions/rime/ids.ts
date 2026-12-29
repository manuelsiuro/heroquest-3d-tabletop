// The ids of this land's places, chapters, side quests and people (docs/worlds.md). Imports nothing. The first two
// places are its villages; `<place>` of a chapter or a side quest is the quest's own id.

export const RIME_PLACES = ['hearthhold', 'farcamp', 'snowgate', 'stillmill', 'wolfpass', 'icenave', 'sleepers', 'skywatch', 'frozenfleet', 'winterkeep', 'whitestag', 'trollbridge', 'mammoth', 'witchlights', 'hotspring', 'runerow', 'sledhut', 'dryquay', 'denhollow', 'amberlake', 'lastpine'] as const;
export const RIME_CHAPTERS = ['snowgate', 'stillmill', 'wolfpass', 'icenave', 'sleepers', 'skywatch', 'frozenfleet', 'winterkeep'] as const;
export const RIME_SIDES = ['whitestag', 'trollbridge', 'mammoth', 'witchlights'] as const;
export const RIME_FOLK = ['hearthkeeper', 'trapper', 'runecarver', 'skald', 'sledder', 'icefisher', 'mourner', 'housecarl'] as const;
export const RIME_LANDS = ['tundra', 'glacier'] as const;
/** Who is met on this land's roads (./meetings.ts), in the order they are drawn from: once shipped, add at the end only. */
export const RIME_MEETINGS = ['drift_family', 'drift_coats', 'drift_stove', 'drift_stove_warm', 'drift_bear', 'drift_bear_up', 'drift_lights', 'drift_post', 'drift_giant', 'drift_giant_2', 'drift_giant_3', 'denhollow', 'amberlake', 'lastpine'] as const;
