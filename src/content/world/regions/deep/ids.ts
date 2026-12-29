// The ids of this land's places, chapters, side quests and people (docs/worlds.md). Imports nothing. The first two
// places are its villages; `<place>` of a chapter or a side quest is the quest's own id.

export const DEEP_PLACES = ['rootfast', 'highbough', 'sawpit', 'drownedsteps', 'weepingwood', 'sporehall', 'idolway', 'seedvault', 'heartwood', 'rootthrone', 'mothfield', 'toadmere', 'vinebridge', 'leechfen', 'honeycomb', 'mossgiant', 'lanternfall', 'oldnest', 'glowpool', 'firstseed', 'ringstump'] as const;
export const DEEP_CHAPTERS = ['sawpit', 'drownedsteps', 'weepingwood', 'sporehall', 'idolway', 'seedvault', 'heartwood', 'rootthrone'] as const;
export const DEEP_SIDES = ['mothfield', 'toadmere', 'vinebridge', 'leechfen'] as const;
export const DEEP_FOLK = ['sawyer', 'herbwife', 'forgetter', 'beekeeper', 'boughwarden', 'grafter', 'toadcatcher', 'rootsinger'] as const;
export const DEEP_LANDS = ['greendeep', 'mire'] as const;
/** Who is met on this land's roads (./meetings.ts), in the order they are drawn from: once shipped, add at the end only. */
export const DEEP_MEETINGS = ['nightwalker', 'nightwalker_home', 'snailhouse', 'snailhouse_2', 'snailhouse_3', 'tine', 'tine_sour', 'porter', 'porter_back', 'beeswarm', 'echoer', 'mothlamp', 'toadchoir', 'glowpool', 'oldnest', 'firstseed'] as const;
