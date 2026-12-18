import { Face } from './types';
import { RngHolder, int } from './rng';

/** The rune die: Blade ×3, Sun, Moon, Star. */
/** The six faces of a rune die. */
export const RUNE_FACES: readonly Face[] = ['blade', 'blade', 'blade', 'sun', 'moon', 'star'];

export function rollRunes(h: RngHolder, count: number): Face[] {
  const out: Face[] = [];
  for (let i = 0; i < Math.max(0, count); i++) out.push(RUNE_FACES[int(h, 6)]);
  return out;
}

export const countHits = (faces: Face[]) => faces.filter((f) => f === 'blade').length;

/** Heroes block on Sun or Star; foes block on Moon or Star. */
export function countBlocks(faces: Face[], defender: 'hero' | 'foe'): number {
  const own = defender === 'hero' ? 'sun' : 'moon';
  return faces.filter((f) => f === own || f === 'star').length;
}
