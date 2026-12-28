// The scenery made so far (blender/scenery/, public/scenery/<id>.glb), from the list in docs/scenery.md.
// No imports: the scripts read this too.

/** Where a piece goes: solid on its tiles, on the floor (walked over), on a wall, overhead, or in a doorway. */
export type SceneryPlace = 'solid' | 'floor' | 'wall' | 'overhead' | 'door';

export interface SceneryModel {
  id: string;
  place: SceneryPlace;
  /** Tiles along the wall behind it, and out into the room (default 1). */
  w?: number;
  d?: number;
}

/** What one file may weigh. */
export const SCENERY_BYTES = 110 * 1024;

export const SCENERY_MODELS: readonly SceneryModel[] = [
  { id: 'knight_tomb', place: 'solid', w: 2 },
  { id: 'skull_pillar', place: 'solid' },
  { id: 'feast_table', place: 'solid', w: 2 },
  { id: 'hearth_great', place: 'solid', w: 2 },
  { id: 'bookcase_fallen', place: 'solid', w: 2 },
  { id: 'orrery', place: 'solid', w: 2, d: 2 },
  { id: 'anvil_block', place: 'solid' },
  { id: 'gear_train', place: 'solid', w: 2 },
  { id: 'rowboat', place: 'solid', w: 2 },
  { id: 'root_altar', place: 'solid' },
  { id: 'cage_skeleton', place: 'solid' },
  { id: 'throne_bone', place: 'solid' },
  { id: 'ore_cart_full', place: 'solid' },
  { id: 'crystal_giant', place: 'solid' },
  { id: 'angel_statue', place: 'solid' },
  { id: 'giant_clam', place: 'solid' },
  { id: 'colossus_hand', place: 'solid', w: 2 },
  { id: 'ballista', place: 'solid', w: 2 },
  { id: 'fallen_adventurer', place: 'floor' },
  { id: 'mounted_stag', place: 'wall' },
  { id: 'hanging_lantern', place: 'overhead' },
  { id: 'door_crypt', place: 'door' },
  { id: 'spear_saw', place: 'floor' },
  { id: 'use_gong', place: 'solid' },
];
