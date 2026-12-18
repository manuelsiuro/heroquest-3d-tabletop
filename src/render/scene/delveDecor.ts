// What the Deep Vaults' rooms are dressed with, by room theme: the written quests' mix plus the
// generated floors' own kinds (models/decorMore.ts). Only a delve board uses these tables, so
// the written quests keep their look (furnish.ts picks from them when the quest is a floor).

import type { FloorDecor, WallDecor } from '../models/decor';
import type { RoomTheme } from '../biomes';

/** Floor decor scattered in a delve room (or corridor) of each theme. */
export const DELVE_FLOOR_DECOR: Record<RoomTheme, FloorDecor[]> = {
  corridor: ['bones', 'rubble_small', 'puddle', 'moss', 'mushrooms', 'sacks', 'bone_heap'],
  crypt: ['bones', 'skull_pile', 'urn', 'candles', 'bone_heap', 'ritual_circle', 'fallen_column'],
  hall: ['barrel', 'crates', 'candles', 'rug', 'sacks', 'fallen_column'],
  library: ['candles', 'crates', 'rug', 'rug', 'sacks'],
  forge: ['ash_pile', 'barrel', 'crates', 'rubble_small', 'sacks'],
  flooded: ['puddle', 'moss', 'rubble_small', 'mushrooms', 'mushrooms', 'fallen_column'],
  shrine: ['candles', 'urn', 'ash_pile', 'ritual_circle', 'rug'],
  cell: ['bones', 'puddle', 'rubble_small', 'sacks', 'bone_heap', 'mushrooms'],
  throne: ['ash_pile', 'bones', 'candles', 'urn', 'rug', 'fallen_column'],
};

/** Wall decor hung in a delve room (or corridor) of each theme. */
export const DELVE_WALL_DECOR: Record<RoomTheme, WallDecor[]> = {
  corridor: ['banner', 'chains', 'cobweb', 'roots', 'sconce'],
  crypt: ['cobweb', 'chains', 'skull_niche', 'skull_niche', 'sconce', 'roots'],
  hall: ['banner', 'shield_crest', 'shield_crest', 'sconce', 'cobweb'],
  library: ['banner', 'sconce', 'sconce', 'cobweb'],
  forge: ['chains', 'shield_crest', 'sconce'],
  flooded: ['roots', 'roots', 'chains', 'cobweb'],
  shrine: ['banner', 'sconce', 'skull_niche'],
  cell: ['chains', 'chains', 'cobweb', 'roots'],
  throne: ['banner', 'shield_crest', 'sconce', 'banner'],
};
