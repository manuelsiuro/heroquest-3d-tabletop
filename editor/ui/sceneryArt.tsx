// A line drawing of each piece of scenery, on a 24 × 24 field: the palette shows it, and the blueprint draws it on the plot.

import type { SceneryKind } from '../../src/engine/types';

export const SCENERY_ART: Record<SceneryKind, string> = {
  cottage: 'M3 12l9-8 9 8M5 10.5V20h14v-9.5M10 20v-5h4v5M16 7.5V4h2v5.3',
  inn: 'M2 11l4-7h12l4 7M4 11v9h16v-9M2 11h20M10 20v-5h4v5M6.5 14v2M17.5 14v2',
  chapel: 'M6 20v-9l6-5 6 5v9zM12 6V2M10.2 3.7h3.6M10.5 20v-4a1.5 1.5 0 0 1 3 0v4',
  smithy: 'M4 7h12c0 3 2 3 5 3-1 3-5 4-7 4v3h2v3H7v-3h2v-3c-3 0-5-3-5-7z',
  menhir: 'M8 20L9 7l3-4 3 3 1.5 14z',
  tent: 'M12 4L3 20h18zM12 4v16M12 11l-3.5 9M12 11l3.5 9',
  kiln: 'M3 20C3 11 7 7 12 7s9 4 9 13zM10 20v-4h4v4M12 7V3',
  beacon: 'M7 20l1.5-9h7L17 20zM6.5 11h11M12 9c-3-2 0-3 0-7 2 3 3 5 0 7z',
  cart: 'M3 9h14l-2 6H5zM17 9l4-3M10 14a3 3 0 1 0 .01 0z',
  cairn: 'M5 20h14c1-3-1-4-3-4H8c-2 0-4 1-3 4zM8 16h8c0-3-1-4-4-4s-4 1-4 4zM10 12c0-2 0-4 2-4s2 2 2 4',
};

export const SceneryIcon = ({ kind }: { kind: SceneryKind }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ width: '1.125rem', height: '1.125rem' }}>
    <path d={SCENERY_ART[kind]} />
  </svg>
);
