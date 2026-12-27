// The company's fire at night, behind those who talk beside it (./FireTalk.tsx) and over the page of
// their bonds (./Campfire.tsx). Drawn like the scenes of the road (./RoadArt.tsx); the fire breathes.

export function FireArt({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 600 190" preserveAspectRatio="xMidYMax slice" className={`block w-full ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id="fire-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0c0e18" />
          <stop offset="0.7" stopColor="#211d2a" />
          <stop offset="1" stopColor="#3a2a28" />
        </linearGradient>
        <radialGradient id="fire-light" gradientUnits="userSpaceOnUse" cx="300" cy="146" r="230">
          <stop offset="0" stopColor="#ffb14e" stopOpacity="0.85" />
          <stop offset="0.3" stopColor="#ff8a35" stopOpacity="0.32" />
          <stop offset="1" stopColor="#ff7a2a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="600" height="190" fill="url(#fire-sky)" />
      <g fill="#d9dcef">
        {[[44, 22], [96, 50], [150, 16], [214, 40], [262, 14], [338, 30], [392, 12], [446, 44], [506, 20], [560, 46], [22, 70], [580, 82]].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={i % 4 ? 0.8 : 1.3} opacity={i % 3 ? 0.5 : 0.9} />
        ))}
      </g>
      <path d="M0 128 L60 96 L104 112 L172 78 L236 108 L322 86 L404 114 L468 84 L536 106 L600 90 V190 H0 Z" fill="#15131c" />
      {/* the wood round the clearing */}
      <g fill="#0e0c11">
        {[[18, 1.25], [58, 0.95], [104, 0.75], [146, 0.55], [456, 0.6], [498, 0.8], [544, 1], [586, 1.3]].map(([x, s], i) => (
          <path key={i} transform={`translate(${x} 160) scale(${s})`} d="M-3 4 V-14 L-24 -14 L-10 -38 L-18 -38 L-6 -62 L-12 -62 L0 -92 L12 -62 L6 -62 L18 -38 L10 -38 L24 -14 L3 -14 V4 Z" />
        ))}
      </g>
      <path d="M0 160 C140 150 460 150 600 158 V190 H0 Z" fill="#1c1514" />
      <rect className="fire-glow" width="600" height="190" fill="url(#fire-light)" />
      {/* a log to sit on, on each side */}
      <g fill="#120d0c">
        <path d="M156 167 C180 165 210 167 234 165 V181 C206 183 180 181 156 183 C151 178 151 172 156 167 Z" />
        <path d="M444 167 C420 165 390 167 366 165 V181 C394 183 420 181 444 183 C449 178 449 172 444 167 Z" />
      </g>
      <g fill="#3a241a" stroke="#c98545" strokeWidth="1">
        <ellipse cx="234" cy="173" rx="4.5" ry="8" />
        <ellipse cx="366" cy="173" rx="4.5" ry="8" />
      </g>
      <g transform="translate(300 172) scale(2.1)">
        <g className="fire-flame">
          <path d="M-9 0 C-14 -10 -5 -13 -5 -24 C2 -19 4 -13 4 -10 C7 -12 7 -16 7 -18 C13 -10 12 -4 9 0 Z" fill="#ff7a26" />
          <path d="M-5 0 C-8 -6 -2 -9 -1 -15 C5 -9 7 -5 5 0 Z" fill="#ffc45a" />
          <path d="M-2.5 0 C-4 -3 0 -4 0 -7 C3 -4 3.5 -2 2.5 0 Z" fill="#fff0c0" />
        </g>
        <path d="M-15 3 L15 -2 M-15 -2 L15 3" stroke="#0d0a0a" strokeWidth="4" strokeLinecap="round" />
      </g>
      <g fill="#ffc27a">
        {[[268, 96], [292, 60], [312, 110], [330, 74], [282, 34], [320, 26], [348, 104], [254, 120]].map(([x, y], i) => (
          <circle key={i} className="road-ash" cx={x} cy={y} r={i % 3 ? 1 : 1.6} style={{ animationDelay: `${-i * 1.1}s` }} />
        ))}
      </g>
    </svg>
  );
}
