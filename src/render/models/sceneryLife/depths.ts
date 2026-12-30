import { AJAR, wick, type Lively } from './kinds';

/** The Deep Vaults' own traps and tools. A tool worked is open: its lid, its gate, its wheel. */
export const DEPTHS_LIFE: Record<string, Lively> = {
  trap_gas: { light: { at: [0, 0.8, 0.3], color: 0x8fe04a, intensity: 0.3, flicker: 0.25 } },
  trap_frost: { light: { at: [0, 0.8, 0.2], color: 0x8fdcff, intensity: 0.3, flicker: 0.05 } },
  trap_whirl: { moves: { turn: { turn: 'y', speed: 1.1 } }, light: { at: [0, 0.8, 0.2], color: 0x9a86ff, intensity: 0.35, flicker: 0.1 } },
  trap_drain: { light: { at: [0, 0.8, 0.2], color: 0xd65cf0, intensity: 0.3, flicker: 0.2 } },
  tool_mirror: { moves: { glass: { opens: 0.9 } } },
  tool_mana_crystal: { moves: { stone: { bob: 0.025, period: 3.4 } }, light: { at: [0, 0.9, 0.85], color: 0x7f8cff, intensity: 0.6, flicker: 0.05 } },
  tool_valve: { moves: { wheel: { opens: -2.4, axis: 'z' } } },
  tool_bookstand: { flames: [wick(-0.265, 0.817, -0.155)], light: { at: [0, 1.35, 0.6], color: 0xffa070, intensity: 0.4, flicker: 0.35 } },
  // (whole turns: it comes to rest as it stood)
  tool_grindstone: { moves: { wheel: { opens: -Math.PI * 4, axis: 'z' } } },
  tool_beast_pen: { moves: { gate: { shifts: [0, 0.56, 0] } } },
  tool_offering: { flames: [wick(-0.2, 0.262, -0.17), wick(0.2, 0.212, -0.18)], light: { at: [0, 1.25, 0.6], color: 0xffc27a, intensity: 0.45, flicker: 0.3 } },
  tool_ballista: { moves: { bolt: { shifts: [0, 0.02, 0.24] } } },
  tool_coffin: { moves: { lid: { opens: -AJAR } } },
  tool_bell_rope: { moves: { bell: { swing: 'z', reach: 0.03, period: 3.8 } } },
  tool_ladder: { moves: { ladder: { swing: 'z', reach: 0.02, period: 4.4 } } },
};
