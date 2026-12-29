// The people of the Greendeep: the sawyers' village at the wood's foot, and the one in its crowns,
// where two of them only live once the story has brought them there.

import type { DEEP_FOLK } from './ids';

/** The village where each is to be found. */
export const FOLK_HOME: Record<(typeof DEEP_FOLK)[number], 'rootfast' | 'highbough'> = {
  sawyer: 'rootfast',
  herbwife: 'rootfast',
  forgetter: 'rootfast',
  toadcatcher: 'rootfast',
  beekeeper: 'highbough',
  boughwarden: 'highbough',
  grafter: 'highbough',
  rootsinger: 'highbough',
};
