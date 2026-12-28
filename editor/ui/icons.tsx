// Crisp inline SVG icons for the editor tool rail and toolbar.

import type { ReactNode } from 'react';
import { rem } from '../../src/ui/forge/rem';

export function EdIcon({ name, size = 15 }: { name: EdIconName; size?: number }) {
  return (
    <svg
      width={rem(size)}
      height={rem(size)}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ flex: 'none' }}
    >
      {PATHS[name]}
    </svg>
  );
}

export type EdIconName =
  | 'select'
  | 'paint'
  | 'rect'
  | 'shape'
  | 'fill'
  | 'erase'
  | 'eyedropper'
  | 'door'
  | 'monster'
  | 'chest'
  | 'trader'
  | 'folk'
  | 'scenery'
  | 'decor'
  | 'cast'
  | 'furniture'
  | 'trap'
  | 'prop'
  | 'terrain'
  | 'piece'
  | 'key'
  | 'start'
  | 'exit'
  | 'companion'
  | 'trigger'
  | 'undo'
  | 'redo'
  | 'play'
  | 'speech'
  | 'download'
  | 'template'
  | 'library'
  | 'bot'
  | 'fit'
  | 'zoomIn'
  | 'zoomOut'
  | 'layers'
  | 'close'
  | 'check'
  | 'warn'
  | 'error'
  | 'plus'
  | 'trash'
  | 'copy'
  | 'rotate'
  | 'refresh'
  | 'sun'
  | 'eye'
  | 'campaign'
  | 'grip'
  | 'up'
  | 'down'
  | 'area'
  | 'line'
  | 'corridor'
  | 'measure'
  | 'mirror'
  | 'search'
  | 'lock'
  | 'unlock'
  | 'hidden'
  | 'history'
  | 'pieces'
  | 'edit'
  | 'help';

const PATHS: Record<EdIconName, ReactNode> = {
  select: <path d="M5 3l14 9-6 1.5L9.5 20z" />,
  paint: <path d="M18 3l3 3-11 11H7v-3L18 3zM4 20h16" />,
  rect: <rect x="4" y="5" width="16" height="14" rx="1.5" />,
  shape: <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" />,
  fill: <path d="M7 10l5-5 7 7-5 5-7-7zM5 17c0 1.5 1.5 3 2 3s2-1.5 2-3c0-1-2-3-2-3s-2 2-2 3z" />,
  erase: <path d="M7 20h13M4 15l8-8 6 6-7 7H7l-3-5z" />,
  eyedropper: <path d="M19 5l-2-2-4 4-2-2-2 2 2 2-6 6v4h4l6-6 2 2 2-2-2-2 4-4z" />,
  door: <path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M4 21h16M14 12h1" />,
  monster: (
    <>
      <circle cx="12" cy="10" r="6" />
      <circle cx="9.5" cy="9.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="14.5" cy="9.5" r="1" fill="currentColor" stroke="none" />
      <path d="M9 16v3h6v-3" />
    </>
  ),
  chest: (
    <>
      <rect x="4" y="8" width="16" height="11" rx="1.5" />
      <path d="M4 12h16M12 10v4" />
      <path d="M6 8c0-2 2-3 6-3s6 1 6 3" />
    </>
  ),
  trader: <path d="M8 8a4 4 0 0 1 8 0M7 8h10l2 12H5L7 8zM12 12v4M10.5 13h3M10.5 15.5h3" />,
  folk: <path d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-4 2.5-6 6-6s6 2 6 6M15 5h6v5h-3l-2 2v-2h-1" />,
  decor: <path d="M5 21h14M7 21v-3h10v3M9 18c0-3-3-4-3-8a6 6 0 0 1 12 0c0 4-3 5-3 8M9.5 10h.01M14.500 10h.01M12 13v1.500" />,
  scenery: <path d="M3 12l9-7 9 7M5.5 10.5V20h13v-9.5M10 20v-5h4v5M16 8V4.5h2v5" />,
  cast: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01" strokeWidth="2.6" strokeLinecap="round" />
    </>
  ),
  furniture: <path d="M4 10h16M6 10v8M18 10v8M5 14h14M7 6h10v4H7z" />,
  trap: <path d="M12 4l9 16H3L12 4zM12 10v4M12 17h.01" />,
  prop: <path d="M12 3v3M6 19h12M8 19l1-8h6l1 8M9 11a3 3 0 1 1 6 0" />,
  terrain: <path d="M3 14c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 19c2-2 4-2 6 0s4 2 6 0 4-2 6 0" />,
  piece: <path d="M5 19l6-14 4 8 4-4v10H5z" />,
  key: (
    <>
      <circle cx="8" cy="12" r="4" />
      <path d="M12 12h9M18 12v3M21 12v2" />
    </>
  ),
  start: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v8M8 12h8" />
    </>
  ),
  exit: <path d="M4 19h4v-4h4v-4h4V7h4" />,
  companion: (
    <>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M6 20c0-3.5 2.7-6 6-6s6 2.5 6 6" />
    </>
  ),
  trigger: <path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" />,
  undo: <path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />,
  redo: <path d="M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3" />,
  play: <path d="M6 4l14 8-14 8V4z" fill="currentColor" stroke="none" />,
  download: <path d="M12 4v12M7 11l5 5 5-5M5 20h14" />,
  template: <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />,
  library: <path d="M4 5h4v14H4zM10 5h4v14h-4zM16 5l4 1-2.5 13-4-1z" />,
  bot: (
    <>
      <rect x="5" y="8" width="14" height="10" rx="2" />
      <path d="M12 4v4M9 13h.01M15 13h.01M9 16h6" />
    </>
  ),
  fit: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
  zoomIn: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-4-4M11 8v6M8 11h6" />
    </>
  ),
  zoomOut: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-4-4M8 11h6" />
    </>
  ),
  layers: <path d="M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5M3 17l9 5 9-5" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  check: <path d="M5 13l4 4L19 7" />,
  warn: <path d="M12 4l9 16H3L12 4zM12 10v4M12 17h.01" />,
  error: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9 9l6 6M15 9l-6 6" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />,
  copy: (
    <>
      <rect x="9" y="9" width="11" height="11" rx="1.5" />
      <path d="M5 15V5a1.5 1.5 0 0 1 1.5-1.5H15" />
    </>
  ),
  rotate: <path d="M20 12a8 8 0 1 1-2.3-5.7L20 8M20 3v5h-5" />,
  refresh: <path d="M20 12a8 8 0 1 1-2-5.3M20 4v4h-4" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z" />
      <circle cx="12" cy="12" r="2.5" />
    </>
  ),
  speech: <path d="M4 5h16v11h-9l-5 4v-4H4zM8 9h8M8 12h5" />,
  campaign: <path d="M5 4v16M5 6h5M5 13h5M10 3h10v6H10zM10 10.5h10v6H10zM5 20h15" />,
  grip: <path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" strokeWidth="2.6" />,
  up: <path d="M6 15l6-6 6 6" />,
  down: <path d="M6 9l6 6 6-6" />,
  area: <path d="M4 8V5a1 1 0 0 1 1-1h3M11 4h2M16 4h3a1 1 0 0 1 1 1v3M20 11v2M20 16v3a1 1 0 0 1-1 1h-3M13 20h-2M8 20H5a1 1 0 0 1-1-1v-3M4 13v-2" />,
  line: (
    <>
      <path d="M6.5 17.5l11-11" />
      <circle cx="5" cy="19" r="2" />
      <circle cx="19" cy="5" r="2" />
    </>
  ),
  corridor: <path d="M3 3h6v6H3zM15 15h6v6h-6zM6 9v7a2 2 0 0 0 2 2h7M10 6h6a2 2 0 0 1 2 2v7" />,
  measure: <path d="M3 16L16 3l5 5L8 21l-5-5zM7 12l2 2M10 9l3 3M13 6l2 2" />,
  mirror: <path d="M12 3v18M9 7L3 17h6V7zM15 7l6 10h-6V7z" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-4-4" />
    </>
  ),
  lock: <path d="M6 11h12v9H6zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11" />,
  unlock: <path d="M6 11h12v9H6zM8.5 11V7.5a3.5 3.5 0 0 1 6.8-1.2" />,
  hidden: <path d="M4 4l16 16M9.5 5.5A9.6 9.6 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3 3.6M6 7.3A17 17 0 0 0 2 12s4 7 10 7a9.6 9.6 0 0 0 4.5-1.1" />,
  history: <path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v5h5M12 8v4l3 2" />,
  edit: <path d="M4 20l1-4L16.5 4.5l3 3L8 19zM14 7l3 3" />,
  pieces: <path d="M4 9h4a2 2 0 1 1 4 0h4v4a2 2 0 1 1 0 4v3H4z" />,
  help: <path d="M8.5 9a3.5 3.5 0 1 1 5 3.2c-1 .5-1.5 1-1.5 2.3M12 18h.01" />,
};
