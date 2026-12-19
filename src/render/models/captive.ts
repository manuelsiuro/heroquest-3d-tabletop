// The captive of a Deep Vaults rescue side quest has a figure of its own (public/models/captive.glb,
// blender/figures/captive.py: an old prisoner in rags, broken shackles on his wrists). Its look
// only adds a faint cold rim, which sets it apart from the party in a dark cell. The written
// quest's cartographer is the companion figure, with no look.

import type { FigureLook } from '../types';

/** The captive's look on its own figure: as built, with a faint rim. */
export const CAPTIVE_LOOK: FigureLook = { tint: '#ffffff', scale: 1, rim: '#9aaac4' };
