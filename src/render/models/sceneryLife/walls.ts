import { AJAR, wick, type Lively } from './kinds';

const LEAF: Lively = { moves: { leaf: { opens: -AJAR } } };
const TWO_LEAVES: Lively = { moves: { leaf: { opens: -AJAR }, leaf2: { opens: AJAR } } };
const COG = 0.1; // the speed of a gear's rim, in tiles a second

export const WALLS_LIFE: Record<string, Lively> = {
  // on the walls
  star_chart: { moves: { ring: { turn: 'z', speed: -0.06 } } },
  prayer_ribbons: { moves: { a: { swing: 'z', reach: 0.05, period: 4.3 }, b: { swing: 'z', reach: 0.04, period: 5.1 }, c: { swing: 'z', reach: 0.05, period: 3.7 } } },
  icon_painted: { flames: [wick(0.13, 0.412, 0.095), wick(-0.14, 0.387, 0.09)], light: { at: [0, 0.75, 0.75], color: 0xffb870, intensity: 0.4, flicker: 0.35 } },
  stained_window: { light: { at: [0, 0.75, 0.85], color: 0xc8a8ff, intensity: 0.5, flicker: 0.05 } },
  skull_lantern: { flames: [wick(0, 0.776, 0.1635)], light: { at: [0, 0.75, 0.85], color: 0xffa04a, intensity: 0.7, flicker: 0.3 } },
  sconce_crystal: { light: { at: [0, 0.85, 0.8], color: 0x5fb8ff, intensity: 0.7, flicker: 0.04 } },
  hook_rail: { moves: { hook: { swing: 'z', reach: 0.12, period: 2.4 } } },
  barred_window: { light: { at: [0, 0.75, 0.75], color: 0x9cc4ee, intensity: 0.5, flicker: 0.03 } },
  arrow_slit: { light: { at: [0, 0.65, 0.8], color: 0xcfe2f0, intensity: 0.5, flicker: 0.03 } },
  pipe_wall: { moves: { wheel: { swing: 'z', reach: 0.12, period: 6.5 }, steam: { bob: 0.03, period: 1.7 } } },
  gear_wall: { moves: { gear1: { turn: 'z', speed: COG / 0.2 }, gear2: { turn: 'z', speed: -COG / 0.125 }, gear3: { turn: 'z', speed: COG / 0.125 } } },
  drain_spout: { moves: { water: { bob: 0.007, period: 0.55 } } },
  bracket_fungus: { light: { at: [0, 0.6, 0.85], color: 0x8fe8cc, intensity: 0.4, flicker: 0.04 } },
  vein_wall: { light: { at: [0, 0.65, 0.85], color: 0xffc868, intensity: 0.35, flicker: 0.1 } },
  crack_glow: { light: { at: [0, 0.6, 0.85], color: 0xff5a20, intensity: 0.8, flicker: 0.2 } },
  // doors
  door_bone: LEAF,
  door_iron: LEAF,
  door_furnace: { ...LEAF, light: { at: [0, 0.6, 0.85], color: 0xff6a24, intensity: 0.8, flicker: 0.3 } },
  door_cell: LEAF,
  door_library: LEAF,
  door_chapel: LEAF,
  door_royal: TWO_LEAVES,
  door_mine: LEAF,
  door_curtain: TWO_LEAVES,
  door_root: TWO_LEAVES,
  door_wet: LEAF,
  door_bulkhead: LEAF,
  door_grave: TWO_LEAVES,
  door_ruin: LEAF,
  door_double: TWO_LEAVES,
  door_locked_vault: LEAF,
  door_locked_chain: LEAF,
  door_stuck_boards: LEAF,
  door_stuck_rubble: LEAF,
  // the lower lid sinks faster than the upper: the eye opens on its iris, then all of it is gone into the floor
  door_rune_eye: { moves: { leaf: { shifts: [0, -0.96, 0] }, leaf2: { shifts: [0, -1.4, 0] }, rune: { shifts: [0, -0.96, 0] } }, light: { at: [0, 0.6, 0.85], color: 0xc4d4e4, intensity: 0.35, flicker: 0.05 } },
  secret_bookcase: LEAF,
  secret_hearth: { ...LEAF, flames: [wick(0.42, 1.079, 0.17), wick(0.5, 1.049, 0.14)], light: { at: [0.2, 1.2, 0.8], color: 0xffb060, intensity: 0.45, flicker: 0.3 } },
  secret_tomb: { moves: { leaf: { shifts: [0, -0.95, 0] } } },
};
