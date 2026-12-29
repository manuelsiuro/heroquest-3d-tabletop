// The texts a land's opening and ending are told by. Harrow Vale's are older than the other lands, and
// kept as they were; every other land has the same keys, with its own id or its choice's fact in them.

import type { RegionDef } from '../region';

/** A page of a land's opening: its title; `.text` its words. */
export const openingKey = ({ id }: RegionDef, page: string): string => (id === 'vale' ? `opening.${page}` : `opening.${id}.${page}`);

/** What is said around a land's last choice: `open` its name, `waits` that it is still to be made, `text` the question, `ways` what the three are about, `closed` the last page's title and `closed.text` its words. */
export const ENDING_WORDS = ['open', 'waits', 'text', 'ways', 'closed', 'closed.text'] as const;
export const endingKey = ({ id, ending }: RegionDef, word: (typeof ENDING_WORDS)[number]): string => (id === 'vale' ? `ending.${word}` : `ending.${ending.fact}.${word}`);

/** One of the three ways; `.say` what its voice says for it, `.price` what it costs. */
export const wayKey = ({ id, ending }: RegionDef, way: string): string => (id === 'vale' ? `ending.way.${way}` : `ending.${ending.fact}.${way}`);
