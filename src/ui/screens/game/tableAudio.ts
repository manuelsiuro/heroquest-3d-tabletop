// The background of a quest on the table: its setting's, darkened by the tide, a boss or a collapse.
import type { Biome, GameState } from '../../../engine/types';
import { boardOfState, dreadLevel, visibleOf } from '../../../engine/queries';
import { audio } from '../../../game/audio';

/** 2 if a living boss is in Phase 2, 1 if one in sight has seen the heroes, else 0. */
function bossLevel(s: GameState, vis: ArrayLike<number>, w: number): 0 | 1 | 2 {
  let lvl: 0 | 1 | 2 = 0;
  for (const m of s.monsters) {
    if (!m.alive || !m.boss) continue;
    if (m.phase === 2) return 2;
    if (m.aware && vis[m.y * w + m.x]) lvl = 1;
  }
  return lvl;
}

/** The setting's background, with the tide and a collapse already under way (a resumed quest). */
export function startTableAudio(s: GameState, biome: Biome) {
  audio.setScene(biome, { dread: dreadLevel(s), collapse: Boolean(s.collapse), boss: bossLevel(s, visibleOf(s), boardOfState(s).w) });
}

/** After a step: the music follows danger, and the tide's drone the Ash Tide's level. */
export function followTableAudio(s: GameState) {
  const vis = visibleOf(s);
  const { w } = boardOfState(s);
  audio.setIntensity(s.monsters.some((m) => m.alive && m.aware && vis[m.y * w + m.x]) ? 1 : 0);
  audio.setBoss(bossLevel(s, vis, w));
  audio.setDread(dreadLevel(s));
}
