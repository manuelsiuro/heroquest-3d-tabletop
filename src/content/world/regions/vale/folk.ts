// Alderwick's people, and those of Lastlight before Varnhold's gate, most of whom only come out of the
// city as its chapters are won.

import type { VALE_FOLK } from './ids';

/** The village where each is to be found. */
export const FOLK_HOME: Record<(typeof VALE_FOLK)[number], 'alderwick' | 'lastlight'> = {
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
