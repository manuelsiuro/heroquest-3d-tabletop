// The people of Harrow Vale who stand on its boards. Figures: render/models/figureList.ts (same ids);
// names `folk.<id>.name`; what they say: ./talks.ts.

export const FOLK_IDS = ['reeve', 'innkeeper', 'priest', 'shepherd', 'burner'] as const;
export type FolkId = (typeof FOLK_IDS)[number];
