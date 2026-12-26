// The people of the vale who stand on its boards: Alderwick's, and those of Lastlight before Varnhold's
// gate, most of whom only come out of the city as its chapters are won (`when` on the quest's `folk`).
// Names `folk.<id>.name`; what they say: ./talks.ts.

export const FOLK_IDS = ['reeve', 'innkeeper', 'priest', 'shepherd', 'burner', 'keeper', 'pell', 'wendle', 'odo', 'archivist'] as const;
export type FolkId = (typeof FOLK_IDS)[number];

/** What the vale must remember, and must not, for something to be so (see ./talks.ts on facts). */
export interface Condition {
  has?: string[];
  not?: string[];
}

/** The village where each is to be found. */
export const FOLK_HOME: Record<FolkId, 'alderwick' | 'lastlight'> = {
  reeve: 'alderwick',
  innkeeper: 'alderwick',
  priest: 'alderwick',
  shepherd: 'alderwick',
  burner: 'alderwick',
  keeper: 'lastlight',
  pell: 'lastlight',
  wendle: 'lastlight',
  odo: 'lastlight',
  archivist: 'lastlight',
};

/** The figure and portrait (public/traders) they wear: their own, or for two the one the company already met them in. */
export const folkFigure = (id: FolkId) => (id === 'odo' ? 'companion' : id === 'archivist' ? 'scribe' : id);
