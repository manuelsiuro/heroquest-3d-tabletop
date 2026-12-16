// Small inline SVG art: hero crests, rune faces, stat icons. Original designs.
import type { Face, HeroClass, School } from '../../engine/types';
import { HEROES } from '../../content/heroes';

export function Crest({ cls, size = 40, dim }: { cls: HeroClass; size?: number; dim?: boolean }) {
  const c = HEROES[cls].color;
  const glyph: Record<HeroClass, string> = {
    // sword
    sellsword: 'M32 10 L35 14 L35 40 L40 40 L40 44 L35 44 L35 52 L29 52 L29 44 L24 44 L24 40 L29 40 L29 14 Z',
    // hammer
    runesmith: 'M20 14 H44 V26 H35 V52 H29 V26 H20 Z',
    // leaf / arrow
    ranger: 'M32 9 C44 20 44 34 32 46 C20 34 20 20 32 9 Z M31 44 H33 V55 H31 Z',
    // crystal staff
    arcanist: 'M32 8 L39 18 L32 28 L25 18 Z M30.5 28 H33.5 V56 H30.5 Z',
  };
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" style={{ opacity: dim ? 0.45 : 1 }}>
      <defs>
        <radialGradient id={`cg-${cls}`} cx="50%" cy="35%" r="70%">
          <stop offset="0" stopColor={c} stopOpacity="0.95" />
          <stop offset="1" stopColor="#120d0a" />
        </radialGradient>
      </defs>
      <path d="M32 3 L58 12 V32 C58 46 46 56 32 61 C18 56 6 46 6 32 V12 Z" fill={`url(#cg-${cls})`} stroke="#e8cf9f" strokeOpacity="0.7" strokeWidth="2" />
      <path d={glyph[cls]} fill="#fff1d6" fillOpacity="0.92" />
    </svg>
  );
}

const FACE_COLORS: Record<Face, string> = { blade: '#c0392b', sun: '#e3a62f', moon: '#8fb8e8', star: '#b48cff' };

export function RuneFace({ face, size = 22, shapes }: { face: Face; size?: number; shapes?: boolean }) {
  const col = FACE_COLORS[face];
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect x="1.5" y="1.5" width="29" height="29" rx="6" fill="#efe4cc" stroke="#6b5a40" strokeWidth="1.5" />
      {shapes && face === 'sun' && <circle cx="16" cy="16" r="12.5" fill="none" stroke={col} strokeWidth="1.2" />}
      {shapes && face === 'moon' && <rect x="4" y="4" width="24" height="24" fill="none" stroke={col} strokeWidth="1.2" />}
      {shapes && face === 'star' && <path d="M16 3 L29 16 L16 29 L3 16 Z" fill="none" stroke={col} strokeWidth="1.2" />}
      {face === 'blade' && <path d="M16 5 L18.5 8 V20 H21 V22 H18 V27 H14 V22 H11 V20 H13.5 V8 Z" fill={col} />}
      {face === 'sun' && (
        <g fill={col}>
          <circle cx="16" cy="16" r="5" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
            <rect key={a} x="15" y="5" width="2" height="4.5" transform={`rotate(${a} 16 16)`} />
          ))}
        </g>
      )}
      {face === 'moon' && <path d="M19 6 A10 10 0 1 0 19 26 A7.5 7.5 0 1 1 19 6 Z" fill={col} />}
      {face === 'star' && <path d="M16 5 L18.2 13.8 L27 16 L18.2 18.2 L16 27 L13.8 18.2 L5 16 L13.8 13.8 Z" fill={col} />}
    </svg>
  );
}

const SCHOOL_COLORS: Record<School, string> = { ember: '#ff7a2a', frost: '#8fc2ff', storm: '#c9b6ff', grove: '#7ccf8a' };
export const schoolColor = (s: School) => SCHOOL_COLORS[s];

export function SchoolIcon({ school, size = 20 }: { school: School; size?: number }) {
  const c = SCHOOL_COLORS[school];
  const paths: Record<School, string> = {
    ember: 'M16 3 C20 10 26 12 24 20 C23 26 19 29 16 29 C11 29 7 25 8 19 C9 14 13 13 12 7 C15 9 15 12 16 3 Z',
    frost: 'M15 3 H17 V29 H15 Z M3 15 H29 V17 H3 Z M6.5 7.9 L7.9 6.5 L25.5 24.1 L24.1 25.5 Z M24.1 6.5 L25.5 7.9 L7.9 25.5 L6.5 24.1 Z',
    storm: 'M18 2 L7 18 H15 L12 30 L25 12 H17 Z',
    grove: 'M16 3 C26 8 28 20 16 29 C4 20 6 8 16 3 Z M15.2 8 H16.8 V28 H15.2 Z',
  };
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d={paths[school]} fill={c} />
    </svg>
  );
}

/** Body pips: filled for current, hollow for lost. */
export function Pips({ n, max, color = '#e0533d', size = 9 }: { n: number; max: number; color?: string; size?: number }) {
  return (
    <span className="inline-flex flex-wrap gap-[3px]" aria-hidden="true">
      {Array.from({ length: max }, (_, i) => (
        <span
          key={i}
          style={{
            width: size,
            height: size,
            borderRadius: 2,
            transform: 'rotate(45deg)',
            background: i < n ? color : 'transparent',
            border: `1px solid ${i < n ? color : 'rgba(201,166,107,0.35)'}`,
            boxShadow: i < n ? `0 0 6px ${color}88` : 'none',
          }}
        />
      ))}
    </span>
  );
}
