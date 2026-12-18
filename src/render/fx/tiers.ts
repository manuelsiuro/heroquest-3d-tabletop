// Values that differ by quality tier. Every tier must be listed, so a new tier fails to compile
// wherever a value for it is missing instead of silently taking another tier's.

import type { Quality } from '../types';

/** The value for tier `q`. */
export const byTier = <T>(q: Quality, v: Record<Quality, T>): T => v[q];
