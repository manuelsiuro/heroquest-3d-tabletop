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
  stilthouse: 'M3 9l9-5 9 5M5 8v7h14V8M3 15h18M6 15v6M18 15v6M12 15v6M10 15v-4h4v4',
  lighthouse: 'M9 9L7 21h10L15 9M8 9h8M9 9V5h6v4M9 5l3-2 3 2M8.2 14h7.6M18 6l3-1M18 8l3 1M6 6L3 5M6 8L3 9',
  hull: 'M2 12c3 6 7 8 11 8h5c3-3 4-7 4-11-6 3-13 4-20 3zM8 13v6M12 13v7M16 11.5V20M11 12L9 4',
  netrack: 'M4 21V5M20 21V5M3 7h18M4 7c4 10 12 10 16 0M8 7l5 6.5M16 7l-5 6.5M12 7v7',
  claybrick: 'M4 20L5 8h14l1 12zM4 8h16M10 20v-5a2 2 0 0 1 4 0v5M7 8V6M12 8V6M17 8V6M7.5 12h1M15.5 12h1',
  awning: 'M4 20V9M20 20V9M2 10l3-5h14l3 5M2 10c1.5 2 3.5 2 5 0 1.5 2 3.5 2 5 0 1.5 2 3.5 2 5 0 1.5 2 3.5 2 5 0M8 20v-3h8v3',
  obelisk: 'M9 19l1-13 2-3 2 3 1 13zM6 21h12M7 19h10M11 9h2M11 12h2M11 15h2',
  mirror: 'M12 3a6 6 0 1 0 .01 0zM12 15v4M7 21h10M9 21l3-3 3 3M9.5 9l3-3M11.5 11l3-3',
  longhouse: 'M1 12l3-6h16l3 6M3 12v8h18v-8M1 12h22M10 20v-5h4v5M4 6L2.5 3M20 6l1.5-3M6.5 15v2M17.5 15v2',
  icehut: 'M3 20a9 9 0 0 1 18 0zM9.5 20v-3a2.5 2.5 0 0 1 5 0v3M4.5 15h4M15.5 15h4M8 12h8M12 11V8',
  bonegate: 'M5 21C2 12 5 5 11 4M19 21c3-9 0-16-6-17M10 4h4l-.5 3.5h-3zM8.5 3L7 1.5M15.5 3L17 1.5',
  frozenship: 'M2 9c1 5 3 7 6 7h8c3 0 5-2 6-7M2 9l1-4M22 9l-1-4M12 16V3M12 5h6v6h-6M3 20l3-2 3 2 3-2 3 2 3-2 3 2',
  roothouse: 'M4 12c0-5 4-8 8-8s8 3 8 8M4 12c1 3-1 5-3 8M20 12c-1 3 1 5 3 8M5 20h14M9 20v-4a3 3 0 0 1 6 0v4M12 4V2',
  treehouse: 'M10 21V13M14 21V13M4 13h16M7 13V8h10v5M5 8l7-5 7 5M11 13v-3h2v3M10 17H7M14 19h3',
  giantcap: 'M2 11c0-5 4-8 10-8s10 3 10 8c-3 1.5-17 1.5-20 0zM10 12l-1 9h6l-1-9M7 7h1M12 6h1M16 8h1',
  idol: 'M6 21V6l3-3h6l3 3v15zM8.5 9h2.5M13 9h2.5M12 9v4l-1 1h2M9 17h6M4 10v5M20 10v5M4 21h16',
};

export const SceneryIcon = ({ kind }: { kind: SceneryKind }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ width: '1.125rem', height: '1.125rem' }}>
    <path d={SCENERY_ART[kind]} />
  </svg>
);
