// The interface's icons: filled glyphs on a 24-unit grid, struck like metal by `.f-icon`.
// Original designs; they replace the stroke icons of a web icon set.
import { rem } from './rem';
import type { ReactNode } from 'react';

/** A gear outline with `n` teeth, as path data. */
function gear(n: number, outer: number, inner: number, hole: number): string {
  const pts: string[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const w = Math.PI / n;
    for (const [da, r] of [
      [-w * 0.95, inner],
      [-w * 0.45, outer],
      [w * 0.45, outer],
      [w * 0.95, inner],
    ] as const)
      pts.push(`${(12 + Math.cos(a + da) * r).toFixed(2)} ${(12 + Math.sin(a + da) * r).toFixed(2)}`);
  }
  return `M${pts.join(' L')} Z M${12 + hole} 12 A${hole} ${hole} 0 1 0 ${12 - hole} 12 A${hole} ${hole} 0 1 0 ${12 + hole} 12 Z`;
}

const circle = (cx: number, cy: number, r: number) => `M${cx + r} ${cy} A${r} ${r} 0 1 0 ${cx - r} ${cy} A${r} ${r} 0 1 0 ${cx + r} ${cy} Z`;

const sword = (
  <>
    <path d="M20.8 3.2 L20.1 7 L9 18.1 L5.9 15 L17 3.9 Z" />
    <path d="M3.6 13.4 L5.1 11.9 L12.1 18.9 L10.6 20.4 Z" />
    <path d="M5.4 17.2 L6.8 18.6 L3.9 21.5 L2.5 20.1 Z" />
  </>
);

const flame = 'M12 2 C14.5 5.5 17.5 8 17.5 12.8 C17.5 16.6 15 19.5 12 19.5 C9 19.5 6.5 16.6 6.5 12.8 C6.5 10.2 7.8 8.4 9 7.1 C9.2 9 10 10.1 11 10.5 C10.5 7.7 10.9 4.8 12 2 Z';

const ICONS = {
  menu: (
    <>
      <path d="M2.5 5.5 L4.8 3.8 H19.2 L21.5 5.5 L19.2 7.2 H4.8 Z" />
      <path d="M2.5 12 L4.8 10.3 H19.2 L21.5 12 L19.2 13.7 H4.8 Z" />
      <path d="M2.5 18.5 L4.8 16.8 H19.2 L21.5 18.5 L19.2 20.2 H4.8 Z" />
    </>
  ),
  // a folded plan: three panels, the middle one set back
  map: (
    <>
      <path d="M2.5 5.5 L8.3 3.5 V18.5 L2.5 20.5 Z" />
      <path d="M9.6 3.6 L14.4 5.6 V20.4 L9.6 18.4 Z" opacity="0.7" />
      <path d="M15.7 5.5 L21.5 3.5 V18.5 L15.7 20.5 Z" />
    </>
  ),
  close: <path d="M5 3.2 L12 10.2 L19 3.2 L20.8 5 L13.8 12 L20.8 19 L19 20.8 L12 13.8 L5 20.8 L3.2 19 L10.2 12 L3.2 5 Z" />,
  eye: <path fillRule="evenodd" d={`M1.5 12 C5 5.8 19 5.8 22.5 12 C19 18.2 5 18.2 1.5 12 Z ${circle(12, 12, 4.8)} ${circle(12, 12, 2.4)}`} />,
  soundOn: (
    <>
      <path d="M2.5 9 H6.8 L12.5 4.2 V19.8 L6.8 15 H2.5 Z" />
      <path d="M15.4 8.6 C17.3 10.4 17.3 13.6 15.4 15.4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M18.2 5.8 C21.8 9.2 21.8 14.8 18.2 18.2" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </>
  ),
  soundOff: (
    <>
      <path d="M2.5 9 H6.8 L12.5 4.2 V19.8 L6.8 15 H2.5 Z" />
      <path d="M15.5 9 L21.5 15 M21.5 9 L15.5 15" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </>
  ),
  scroll: (
    <path
      fillRule="evenodd"
      d="M6.5 3.5 H17.5 C19.2 3.5 20 4.6 20 6 V17.5 H8.6 V6.2 C8.6 4.6 7.8 3.5 6.5 3.5 Z M10.8 7.5 H17.6 V8.9 H10.8 Z M10.8 10.6 H17.6 V12 H10.8 Z M10.8 13.7 H15.6 V15.1 H10.8 Z
         M3.6 6.2 C3.6 4.6 4.8 3.5 6.1 3.5 C7.4 3.5 8.1 4.7 8.1 6.2 V8.2 H3.6 Z
         M8.6 18.3 H20.6 C20.6 19.9 19.6 20.8 18 20.8 H6.8 C5.4 20.8 4.8 19.4 5.4 18.3 Z"
    />
  ),
  dice: <path fillRule="evenodd" d={`M5.5 2.8 H18.5 L21.2 5.5 V18.5 L18.5 21.2 H5.5 L2.8 18.5 V5.5 Z ${circle(7.8, 7.8, 1.7)} ${circle(16.2, 7.8, 1.7)} ${circle(12, 12, 1.7)} ${circle(7.8, 16.2, 1.7)} ${circle(16.2, 16.2, 1.7)}`} />,
  swords: (
    <>
      {sword}
      <g transform="matrix(-1 0 0 1 24 0)">{sword}</g>
    </>
  ),
  rune: (
    <>
      <path d="M12 1.5 L14 9.8 L22.5 12 L14 14.2 L12 22.5 L10 14.2 L1.5 12 L10 9.8 Z" />
      <path d="M4.6 4.6 L6.8 5.6 L5.6 6.8 Z M19.4 4.6 L18.4 6.8 L17.2 5.6 Z M4.6 19.4 L5.6 17.2 L6.8 18.4 Z M19.4 19.4 L17.2 18.4 L18.4 17.2 Z" />
    </>
  ),
  door: (
    <path
      fillRule="evenodd"
      d={`M4.5 21.5 V10 C4.5 5.5 7.8 2.5 12 2.5 C16.2 2.5 19.5 5.5 19.5 10 V21.5 Z M9.2 7.6 H10.4 V20.2 H9.2 Z M13.6 7.6 H14.8 V20.2 H13.6 Z ${circle(16.9, 14.2, 1.1)}`}
    />
  ),
  hand: (
    <>
      <rect x="6.2" y="5.2" width="2.5" height="9" rx="1.25" />
      <rect x="9.3" y="3" width="2.5" height="10" rx="1.25" />
      <rect x="12.4" y="3.6" width="2.5" height="10" rx="1.25" />
      <rect x="15.5" y="5.6" width="2.5" height="9" rx="1.25" />
      <rect x="2.6" y="11.6" width="2.5" height="7" rx="1.25" transform="rotate(-38 3.85 15.1)" />
      <path d="M6.2 11 H18 V15.6 C18 19.3 15.4 21.8 12 21.8 C8.6 21.8 6.2 19.3 6.2 15.6 Z" />
    </>
  ),
  chest: (
    <>
      <path d="M3 9.6 C3 5.8 5 3.6 8.2 3.6 H15.8 C19 3.6 21 5.8 21 9.6 Z" />
      <path fillRule="evenodd" d="M3 10.9 H21 V20.4 H3 Z M6.6 10.9 H7.8 V20.4 H6.6 Z M16.2 10.9 H17.4 V20.4 H16.2 Z M10.6 11.8 H13.4 V15.6 H10.6 Z" />
    </>
  ),
  search: (
    <>
      <path fillRule="evenodd" d={`${circle(10, 10, 7.2)} ${circle(10, 10, 4.9)}`} />
      <path d="M14.3 16.6 L16.6 14.3 L22 19.7 L19.7 22 Z" />
      <path d="M7.4 8.6 C7.8 7.4 8.8 6.6 10 6.6 V8 C9.4 8 8.9 8.4 8.7 9 Z" />
    </>
  ),
  flask: <path d="M9.4 2.4 H14.6 V4.1 H13.6 V8.6 L19.6 18.1 C20.5 19.7 19.4 21.6 17.6 21.6 H6.4 C4.6 21.6 3.5 19.7 4.4 18.1 L10.4 8.6 V4.1 H9.4 Z" />,
  droplet: <path d="M12 2.4 C15 7.4 18.6 10.8 18.6 15 C18.6 18.8 15.6 21.6 12 21.6 C8.4 21.6 5.4 18.8 5.4 15 C5.4 10.8 9 7.4 12 2.4 Z" />,
  hourglass: (
    <>
      <path d="M4.5 2.2 H19.5 V4.4 H4.5 Z M4.5 19.6 H19.5 V21.8 H4.5 Z" />
      <path d="M6.8 5.2 H17.2 C17.2 9.2 13.6 10.6 13.6 12 C13.6 13.4 17.2 14.8 17.2 18.8 H6.8 C6.8 14.8 10.4 13.4 10.4 12 C10.4 10.6 6.8 9.2 6.8 5.2 Z" />
    </>
  ),
  flame: <path d={flame} />,
  candle: (
    <>
      <path d={flame} transform="translate(2.4 0) scale(0.8)" />
      <path d="M7.5 19.4 H16.5 L15.5 22 H8.5 Z" />
    </>
  ),
  book: (
    <>
      <path d="M1.8 5 C5 3.9 8.6 4.2 11.2 6 V20.6 C8.6 19 5 18.7 1.8 19.6 Z" />
      <path d="M22.2 5 C19 3.9 15.4 4.2 12.8 6 V20.6 C15.4 19 19 18.7 22.2 19.6 Z" />
    </>
  ),
  cog: <path fillRule="evenodd" d={gear(8, 10.4, 7.6, 3.1)} />,
  install: (
    <>
      <path d="M10.4 2.4 H13.6 V10.6 H17.4 L12 16.6 L6.6 10.6 H10.4 Z" />
      <path d="M2.8 14.6 H6 V18.4 H18 V14.6 H21.2 V21.6 H2.8 Z" />
    </>
  ),
  spark: <path d="M12 1.6 L14.6 9.4 L22.4 12 L14.6 14.6 L12 22.4 L9.4 14.6 L1.6 12 L9.4 9.4Z" />,
  rings: <path fillRule="evenodd" d={`M8.6 5.4 A6.6 6.6 0 1 0 8.6 18.6 A6.6 6.6 0 1 0 8.6 5.4Z M8.6 7.9 A4.1 4.1 0 1 1 8.6 16.1 A4.1 4.1 0 1 1 8.6 7.9Z M15.4 5.4 A6.6 6.6 0 0 1 15.4 18.6 L14.2 18.5 C15 17.8 15.6 17 16.1 16 A4.1 4.1 0 0 0 16.1 8 C15.6 7 15 6.2 14.2 5.5Z`} />,
  chevron: <path d="M4 8.6 L6.2 6.4 L12 12.2 L17.8 6.4 L20 8.6 L12 16.6Z" />,
  check: <path d="M3.2 12.6 L5.8 10 L10 14.2 L18.2 6 L20.8 8.6 L10 19.4 Z" />,
  shield: <path d="M12 2.4 L20.2 5.4 V11 C20.2 16.1 16.6 19.9 12 21.6 C7.4 19.9 3.8 16.1 3.8 11 V5.4 Z" />,
  // a shield with a blade crossing it: standing guard
  guard: (
    <path
      fillRule="evenodd"
      d="M12 2.4 L20.2 5.4 V11 C20.2 16.1 16.6 19.9 12 21.6 C7.4 19.9 3.8 16.1 3.8 11 V5.4 Z M12 5.4 L13.6 7.6 V13.2 H16.2 V15 H13.2 V18.4 H10.8 V15 H7.8 V13.2 H10.4 V7.6 Z"
    />
  ),
  crown: <path d="M2.6 7.6 L7.4 11.8 L12 4.6 L16.6 11.8 L21.4 7.6 L19.6 18.4 H4.4 Z M4.4 19.6 H19.6 V21.4 H4.4 Z" />,
  boots: (
    <>
      <path d="M5 4 C7.4 4 8.6 6 8.4 9.6 C8.2 12.6 7 14 5.4 14 C3.8 14 2.8 12.4 3 9.4 C3.2 6 3.6 4 5 4 Z M3.4 15.4 H7.6 V18 C7.6 19.3 6.6 20.2 5.5 20.2 C4.4 20.2 3.4 19.3 3.4 18 Z" />
      <path d="M17.6 2.6 C20 2.6 21.2 4.6 21 8.2 C20.8 11.2 19.6 12.6 18 12.6 C16.4 12.6 15.4 11 15.6 8 C15.8 4.6 16.2 2.6 17.6 2.6 Z M16 14 H20.2 V16.6 C20.2 17.9 19.2 18.8 18.1 18.8 C17 18.8 16 17.9 16 16.6 Z" />
    </>
  ),
  back: <path d="M10.2 4 L12.4 6.2 L7.9 10.6 H21 V13.6 H7.9 L12.4 18 L10.2 20.2 L2 12.1 Z" />,
  lock: (
    <path
      fillRule="evenodd"
      d="M7 10 V7.6 C7 4.6 9.2 2.4 12 2.4 C14.8 2.4 17 4.6 17 7.6 V10 H19 V21.4 H5 V10 Z M9.6 10 H14.4 V7.6 C14.4 6.1 13.4 5 12 5 C10.6 5 9.6 6.1 9.6 7.6 Z M11 14 H13 V18 H11 Z"
    />
  ),
  // a key: ring bow, shaft and two teeth
  key: (
    <path
      fillRule="evenodd"
      d={`${circle(7, 12, 4.6)} ${circle(7, 12, 2.1)} M11.2 10.9 H21.5 V13.1 H20 V16.5 H17.8 V13.1 H16.4 V15.4 H14.2 V13.1 H11.2 Z`}
    />
  ),
  coin: (
    <path
      fillRule="evenodd"
      d={`${circle(12, 12, 9)} M12 6.2 L15.6 12 L12 17.8 L8.4 12 Z`}
    />
  ),
  skull: (
    <path
      fillRule="evenodd"
      d="M12 2.6 C17 2.6 20.4 6 20.4 10.4 C20.4 13 19.2 14.8 17.6 15.8 V19 C17.6 20.3 16.6 21.4 15.2 21.4 H8.8 C7.4 21.4 6.4 20.3 6.4 19 V15.8 C4.8 14.8 3.6 13 3.6 10.4 C3.6 6 7 2.6 12 2.6 Z M8.6 9.4 C7.4 9.4 6.6 10.3 6.6 11.4 C6.6 12.5 7.4 13.2 8.6 13.2 C9.8 13.2 10.6 12.5 10.6 11.4 C10.6 10.3 9.8 9.4 8.6 9.4 Z M15.4 9.4 C14.2 9.4 13.4 10.3 13.4 11.4 C13.4 12.5 14.2 13.2 15.4 13.2 C16.6 13.2 17.4 12.5 17.4 11.4 C17.4 10.3 16.6 9.4 15.4 9.4 Z M12 14 L10.8 16.4 H13.2 Z M9.4 18 V20 H10.6 V18 Z M11.4 18 V20 H12.6 V18 Z M13.4 18 V20 H14.6 V18 Z"
    />
  ),
  forward: <path d="M13.8 4 L11.6 6.2 L16.1 10.6 H3 V13.6 H16.1 L11.6 18 L13.8 20.2 L22 12.1 Z" />,
  // stats
  heart: (
    <path
      fillRule="evenodd"
      d="M12 21.2 C8.6 18.7 2.4 14.2 2.4 8.7 C2.4 5.6 4.7 3.3 7.6 3.3 C9.5 3.3 11 4.3 12 5.8 C13 4.3 14.5 3.3 16.4 3.3 C19.3 3.3 21.6 5.6 21.6 8.7 C21.6 14.2 15.4 18.7 12 21.2 Z M7.4 6.2 C5.9 6.4 5 7.6 5 9 C5 9.6 5.7 9.7 5.9 9.1 C6.2 8.1 6.8 7.4 7.7 7.1 C8.3 6.9 8.1 6.1 7.4 6.2 Z"
    />
  ),
  mind: (
    <path
      fillRule="evenodd"
      d={`M12 1.4 L22.6 12 L12 22.6 L1.4 12 Z M12 4.5 L19.5 12 L12 19.5 L4.5 12 Z M6.6 12 C9 8.4 15 8.4 17.4 12 C15 15.6 9 15.6 6.6 12 Z ${circle(12, 12, 2.1)}`}
    />
  ),
  bow: (
    <>
      <path d="M7 2.4 C14.2 5.8 14.2 18.2 7 21.6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M7 2.4 V21.6" fill="none" stroke="currentColor" strokeWidth="0.9" />
      <path d="M2.2 12 H18.4" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M22.4 12 L17.6 9.2 V14.8 Z" />
      <path d="M2 12 L4.6 9 H6.6 L4.4 12 L6.6 15 H4.6 Z" />
    </>
  ),
  // two words exchanged
  quill: (
    <path
      fillRule="evenodd"
      d="M21.4 2.4 C13.4 2.8 7.6 6.8 6.4 13.6 L3.2 21.4 H5 L7.6 15.8 C14.8 16 20.4 11.6 21.4 2.4 Z M8.6 13.6 C10.6 10.2 13.4 7.8 17 6 C14 8.6 11.4 11 9.6 14 Z M9.4 19.6 H20 V21.4 H9.4 Z"
    />
  ),
  speech: (
    <path
      fillRule="evenodd"
      d="M4 3 H20 C21.1 3 22 3.9 22 5 V14 C22 15.1 21.1 16 20 16 H12.5 L7 21.4 V16 H4 C2.9 16 2 15.1 2 14 V5 C2 3.9 2.9 3 4 3 Z M6 6.6 V8.2 H18 V6.6 Z M6 10.6 V12.2 H14.4 V10.6 Z"
    />
  ),
  bag: (
    <path
      fillRule="evenodd"
      d="M9 3.2 H15 L14 6 C17.6 7.2 20.4 10.6 20.4 14.6 C20.4 18.6 17.4 21 12 21 C6.6 21 3.6 18.6 3.6 14.6 C3.6 10.6 6.4 7.2 10 6 Z M8.2 7.6 C9.4 8.3 10.7 8.6 12 8.6 C13.3 8.6 14.6 8.3 15.8 7.6 L16.4 8.6 C15 9.5 13.5 9.9 12 9.9 C10.5 9.9 9 9.5 7.6 8.6 Z M10.6 13 H13.4 V15.8 H10.6 Z"
    />
  ),
  // a strap with its buckle and a pouch hanging from it
  belt: (
    <>
      <path d="M1.6 6.2 H4 V9.2 H1.6 Z M9.4 6.2 H22.4 V9.2 H9.4 Z M6.2 7.2 H9.4 V8.2 H6.2 Z" />
      <path fillRule="evenodd" d="M4 4.2 H9.4 V11.2 H4 Z M5.4 5.6 H8 V9.8 H5.4 Z" />
      <path
        fillRule="evenodd"
        d="M12.2 10.2 H20.6 V16.6 C20.6 19.1 18.8 20.9 16.4 20.9 C14 20.9 12.2 19.1 12.2 16.6 Z M13.4 11.6 L16.4 14.4 L19.4 11.6 V12.9 L16.4 15.7 L13.4 12.9 Z"
      />
    </>
  ),
  // the weather over the lands' maps (snow has the snowflake below)
  sun: (
    <>
      <path d={circle(12, 12, 4.8)} />
      <path d="M12 1.5 V4.6 M12 19.4 V22.5 M1.5 12 H4.6 M19.4 12 H22.5 M4.6 4.6 L6.8 6.8 M17.2 17.2 L19.4 19.4 M4.6 19.4 L6.8 17.2 M17.2 6.8 L19.4 4.6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </>
  ),
  mist: <path d="M5 6 H19 M2 10.5 H16 M7 15 H22 M4 19.5 H15" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />,
  rain: (
    <>
      <path d="M7 14 C3.6 14 1.8 12 1.8 9.6 C1.8 7.3 3.6 5.6 5.9 5.5 C7 3.2 9.2 1.9 11.8 1.9 C15.3 1.9 18 4.2 18.4 7.2 C20.7 7.4 22.3 8.8 22.3 10.8 C22.3 12.7 20.8 14 18.6 14 Z" />
      <path d="M8 17 L6.6 21.6 M13 17 L11.6 21.6 M18 17 L16.6 21.6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </>
  ),
  wind: <path d="M2 9 H14.5 C17 9 18.4 7.6 18.4 5.8 C18.4 4.2 17.2 3 15.6 3 C14.3 3 13.3 3.7 12.8 4.8 M2 13.5 H19 C21 13.5 22 14.7 22 16.2 C22 17.8 20.8 18.8 19.4 18.8 M2 18 H11.5 C13 18 13.9 18.9 13.9 20 C13.9 21.2 13 22 11.8 22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />,
  // the emblems of the five lands: a gatehouse, a lighthouse over the sea, the sun on a dune, a snowflake, a tree with its roots
  landVale: <path d="M3.5 21.5 V9 H6 V6 H8.5 V9 H10.5 V3 H13.5 V9 H15.5 V6 H18 V9 H20.5 V21.5 H15.2 V17 A3.2 3.2 0 0 0 8.8 17 V21.5 Z" />,
  landCoast: (
    <>
      <path d="M10 9 H14 L15.2 16.6 H8.8 Z M9.6 4.6 L12 1.8 L14.4 4.6 V7.8 H9.6 Z" />
      <path d="M8.4 5 L2 3 V9 L8.4 7.2 Z M15.6 5 L22 3 V9 L15.6 7.2 Z" opacity="0.65" />
      <path d="M2 20 C4 17.6 6 17.6 8 20 S12 22.4 14 20 S18 17.6 22 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </>
  ),
  landDunes: (
    <>
      <path d={circle(12, 8.4, 3.7)} />
      <path d="M11 1 H13 V3.4 H11 Z M4.6 7.4 V9.4 H7 V7.4 Z M17 7.4 V9.4 H19.4 V7.4 Z M6.1 3.9 L7.5 2.5 L9.2 4.2 L7.8 5.6 Z M17.9 3.9 L16.5 2.5 L14.8 4.2 L16.2 5.6 Z" />
      <path d="M1.5 21.5 C5.5 14.4 9.6 13.8 13 17.4 C16 14.4 19.8 15 22.5 21.5 Z" />
    </>
  ),
  landRime: (
    <g fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
      {[0, 60, 120].map((a) => (
        <path key={a} transform={`rotate(${a} 12 12)`} d="M12 2 V22 M9.2 3.8 L12 6.6 L14.8 3.8 M9.2 20.2 L12 17.4 L14.8 20.2" />
      ))}
    </g>
  ),
  landDeep: <path d="M12 1.8 C17.4 1.8 21.8 4.8 21.8 8.5 C21.8 11.5 18.6 13 14.8 12.5 C14.6 16 16 18.2 20.4 20.9 L14.8 19.9 L12 22.4 L9.2 19.9 L3.6 20.9 C8 18.2 9.4 16 9.2 12.5 C5.4 13 2.2 11.5 2.2 8.5 C2.2 4.8 6.6 1.8 12 1.8 Z" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 22, className = '', label }: { name: IconName; size?: number; className?: string; label?: string }) {
  return (
    <svg
      width={rem(size)}
      height={rem(size)}
      viewBox="0 0 24 24"
      fill="currentColor"
      className={`f-icon shrink-0 ${className}`}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? 'img' : undefined}
    >
      {ICONS[name]}
    </svg>
  );
}
