// What only one board has: the great scenes of the four lands (a ship in a whirlpool, a field of mirrors, a
// tree as wide as a barn), over its setting's own land, light and paving. For the eye only: every tile's
// rules are the quest's. A board not in the table is drawn from its setting alone.

import type { Board } from '../../engine/board';
import { parseWorldId } from '../../content/world/ids';
import type { QuestDef } from '../../engine/types';
import { rng } from '../../lib/math';
import { BIOME_DEFS, type BiomeDef, type OpenAir } from '../biomes';
import { Mason } from '../models/buildings';
import type { Quality } from '../types';
import type { Raised } from './deadStreets';
import type { Kit } from './instances';
import { COAST_PIECES } from './setPieces/coast';
import { DEEP_PIECES } from './setPieces/deep';
import { DUNES_PIECES } from './setPieces/dunes';
import { RIME_PIECES } from './setPieces/rime';
import { VILLAGE_PIECES } from './setPieces/villages';

/** Where a set piece is built. Places are the board's: tile (x, y) has its middle at (x + 0.5, y + 0.5). */
export interface Stage {
  b: Board;
  quality: Quality;
  r: () => number;
  isFloor(x: number, y: number): boolean;
  /** Stands something with its middle at (x, y), made round the origin; `reach`: how many tiles further than a house it hides the view, `y0` its foot. */
  put(x: number, y: number, build: (m: Mason) => void, o?: { reach?: number; y0?: number; turn?: number }): void;
}

export interface SetPiece {
  /** Over the setting: its light, its air, its paving. */
  setting?: Partial<Omit<BiomeDef, 'open'>>;
  /** Over what the setting is in the open. */
  open?: Partial<OpenAir>;
  /** Rock kept flat and bare for it, as [x, y, w, h]. */
  plots?: ReadonlyArray<readonly [number, number, number, number]>;
  build?(s: Stage): void;
  /** What moves, or has a material of its own: it goes into the kit's group. Returns its movement. */
  live?(k: Kit, b: Board, quality: Quality): ((time: number) => void) | void;
}

const PIECES: Readonly<Record<string, SetPiece>> = { ...COAST_PIECES, ...DUNES_PIECES, ...RIME_PIECES, ...DEEP_PIECES, ...VILLAGE_PIECES };

export const setPieceOf = (questId: string): SetPiece | undefined => PIECES[parseWorldId(questId)?.base ?? questId];

/** The quest's setting, as its board has it. */
export function settingOf({ id, biome }: Pick<QuestDef, 'id' | 'biome'>): BiomeDef {
  const [setting, piece] = [BIOME_DEFS[biome], setPieceOf(id)];
  if (!piece) return setting;
  return { ...setting, ...piece.setting, ...(setting.open ? { open: { ...setting.open, ...piece.open } } : {}) };
}

/** What stands there, built. */
export function raiseSetPiece(piece: SetPiece, b: Board, quality: Quality, seed: number): Raised[] {
  const out: Raised[] = [];
  const r = rng(seed + 9311);
  piece.build?.({
    b,
    quality,
    r,
    isFloor: (x, y) => x >= 0 && y >= 0 && x < b.w && y < b.h && b.region[y * b.w + x] >= 0,
    put(x, y, build, { reach, y0 = 0, turn = 0 } = {}) {
      const m = new Mason(Math.floor(r() * 1e6));
      build(m);
      const { parts, lights } = m.done();
      for (const g of parts.values()) {
        if (turn) g.rotateY(turn);
        g.translate(0, y0, 0);
      }
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      out.push({ parts, x, y, reach, flat: true, lights: lights.map((l) => ({ ...l, x: l.x * c + l.z * s, z: l.z * c - l.x * s, y: l.y + y0 })) });
    },
  });
  return out;
}

