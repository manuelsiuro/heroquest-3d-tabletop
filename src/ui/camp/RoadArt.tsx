// A picture for each scene on the road, drawn as layers of silhouette against an ashen sky: far
// hills, the scene itself, then the verge in front. One light warms each of them.
import type { ReactNode } from 'react';
import type { RoadId } from '../../content/road';

const FAR = '#2f2a33';
const MID = '#1f1a1d';
const INK = '#0d0a0a';
const RIM = '#b8793f';

/** A walker in a cloak, feet at (x, y), h tall; `lean` tips them forward. */
const Walker = ({ x, y, h = 46, flip = false, staff = false, lean = 0, fill = INK }: { x: number; y: number; h?: number; flip?: boolean; staff?: boolean; lean?: number; fill?: string }) => (
  <g transform={`translate(${x} ${y}) scale(${(flip ? -1 : 1) * (h / 46)} ${h / 46}) rotate(${lean})`} fill={fill}>
    <path d="M-10 0 C-10 -16 -8 -28 -4 -34 C-6 -42 -2 -47 2 -46 C7 -45 8 -39 5 -34 C10 -28 11 -14 12 0 Z" />
    <path d="M5 -34 C9 -28 10.5 -14 11.5 -1" fill="none" stroke={RIM} strokeWidth="1" opacity="0.8" />
    {staff && <path d="M15 1 L13 -50" stroke={fill} strokeWidth="2.2" />}
  </g>
);

const Tree = ({ x, y, s = 1, fill = INK }: { x: number; y: number; s?: number; fill?: string }) => (
  <path
    transform={`translate(${x} ${y}) scale(${s})`}
    d="M-6 0 C-3 -22 -5 -40 -2 -58 L-20 -80 M-2 -56 L6 -86 L0 -108 M5 -82 L22 -100 M-3 -44 L20 -66 L36 -70 M20 -66 L24 -82 M-14 -73 L-32 -78 M-14 -73 L-16 -94"
    fill="none"
    stroke={fill}
    strokeWidth="5"
    strokeLinecap="round"
    strokeLinejoin="round"
  />
);

const Fire = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-8 0 C-12 -9 -4 -12 -4 -21 C2 -17 3 -12 3 -9 C6 -11 6 -14 6 -16 C11 -9 10 -4 8 0 Z" fill="#ff8a2e" />
    <path d="M-4 0 C-6 -5 -1 -7 0 -12 C4 -7 5 -4 4 0 Z" fill="#ffe08a" />
    <path d="M-14 2 L14 -2 M-14 -2 L14 2" stroke={INK} strokeWidth="4" strokeLinecap="round" />
  </g>
);

const Lamp = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M0 -9 V-4" stroke={INK} strokeWidth="1.5" />
    <rect x="-4" y="-4" width="8" height="10" rx="1.5" fill="#ffc45a" stroke={INK} strokeWidth="1.6" />
  </g>
);

/** Where the light stands in each scene, and how far it reaches. */
const SCENES: Record<RoadId, { light: [number, number, number]; art: ReactNode }> = {
  toll_bridge: {
    light: [392, 82, 130],
    art: (
      <>
        <path d="M120 190 V120 C190 92 410 92 480 120 V190 H424 C420 138 366 128 340 190 H262 C236 128 180 138 176 190 Z" fill={MID} />
        <path d="M120 120 C190 92 410 92 480 120" fill="none" stroke={RIM} strokeWidth="1.5" opacity="0.7" />
        <path d="M372 100 V44 H412 V100 Z M366 46 L392 24 L418 46 Z" fill={INK} />
        <rect x="385" y="62" width="14" height="18" fill="#ffbe58" />
        <path d="M366 88 L270 80" stroke={INK} strokeWidth="4" />
        <Walker x={350} y={101} h={42} flip staff />
        <Walker x={196} y={105} h={34} lean={3} />
        <Walker x={170} y={110} h={38} lean={3} />
      </>
    ),
  },
  pilgrim: {
    light: [318, 122, 95],
    art: (
      <>
        <Tree x={440} y={166} s={1.1} fill={MID} />
        <path d="M282 160 C280 142 286 128 300 126 C304 114 318 114 320 124 C334 132 338 146 356 154 L378 160 Z" fill={INK} />
        <path d="M320 124 C334 132 338 146 356 154" fill="none" stroke={RIM} strokeWidth="1.2" />
        <path d="M268 162 L396 156" stroke={INK} strokeWidth="3" />
        <Lamp x={336} y={148} />
        <Walker x={222} y={164} h={54} lean={7} />
        <Walker x={180} y={164} h={48} />
      </>
    ),
  },
  shrine: {
    light: [300, 100, 125],
    art: (
      <>
        <path d="M238 164 V152 H250 V72 C250 40 350 40 350 72 V152 H362 V164 Z" fill={MID} />
        <path d="M266 152 V80 C266 56 334 56 334 80 V152 Z" fill="#3a2113" />
        <path d="M286 152 C284 124 288 108 294 100 C292 88 308 88 306 100 C312 108 316 124 314 152 Z" fill={INK} />
        <circle cx="300" cy="93" r="14" fill="none" stroke="#e0a14e" strokeWidth="1.5" />
        {[258, 272, 328, 342].map((x, i) => (
          <g key={x}>
            <rect x={x - 2} y={144 - (i % 2) * 5} width="4" height={10 + (i % 2) * 5} fill="#d8c49a" />
            <path d={`M${x} ${143 - (i % 2) * 5} c-4 -4 0 -7 0 -10 c3 4 4 7 0 10`} fill="#ffc45a" />
          </g>
        ))}
        <Walker x={196} y={165} h={46} lean={6} />
        <Tree x={424} y={166} s={0.9} />
      </>
    ),
  },
  dice: {
    light: [300, 128, 115],
    art: (
      <>
        <path d="M250 142 H350 L342 148 V166 H336 V148 H264 V166 H258 V148 Z" fill={INK} />
        <path d="M250 142 H350" stroke={RIM} strokeWidth="1.5" />
        <Walker x={236} y={166} h={50} lean={6} />
        <Walker x={366} y={166} h={50} flip lean={6} />
        <Walker x={404} y={166} h={56} flip />
        <g fill="#efe0bd" stroke={INK} strokeWidth="1">
          <rect x="288" y="132" width="9" height="9" rx="1.5" transform="rotate(-12 292 136)" />
          <rect x="303" y="133" width="9" height="9" rx="1.5" transform="rotate(16 307 137)" />
        </g>
        <Lamp x={328} y={135} />
        <Tree x={164} y={168} s={1.1} fill={MID} />
      </>
    ),
  },
  cart: {
    light: [372, 116, 100],
    art: (
      <>
        <g transform="rotate(-13 300 150)">
          <path d="M226 136 L238 104 H358 L372 136 Z" fill={INK} />
          <path d="M238 104 H358" stroke={RIM} strokeWidth="1.5" />
          <path d="M248 104 C252 66 342 66 348 104" fill={MID} stroke={INK} strokeWidth="3" />
          <g fill="none" stroke={INK} strokeWidth="5">
            <circle cx="256" cy="146" r="19" />
            <path d="M256 127 V165 M237 146 H275 M243 133 L269 159 M269 133 L243 159" strokeWidth="2.5" />
          </g>
        </g>
        <circle cx="404" cy="156" r="16" fill="none" stroke={INK} strokeWidth="5" />
        <path d="M404 140 V172 M388 156 H420" stroke={INK} strokeWidth="2.5" />
        <rect x="346" y="150" width="20" height="16" fill={MID} stroke={INK} strokeWidth="2" />
        <Lamp x={372} y={118} />
        <Walker x={178} y={166} h={48} lean={4} />
      </>
    ),
  },
  witch: {
    light: [306, 128, 115],
    art: (
      <>
        <path d="M256 166 V128 L240 130 C262 96 276 92 304 62 C330 92 348 96 370 130 L354 128 V166 Z" fill={INK} />
        <path d="M304 62 C330 92 348 96 370 130" fill="none" stroke={RIM} strokeWidth="1.3" />
        <path d="M292 166 V142 C292 128 318 128 318 142 V166 Z" fill="#ffac48" />
        <circle cx="336" cy="138" r="6" fill="#ffc866" />
        <path d="M330 84 V64 H340 V92" fill={INK} />
        <path d="M335 60 C324 48 350 42 338 28 C330 18 348 12 344 4" fill="none" stroke="#8d8084" strokeWidth="6" strokeLinecap="round" opacity="0.4" />
        <path d="M392 146 C390 170 424 170 422 146 Z" fill={INK} />
        <ellipse cx="407" cy="146" rx="16" ry="3.5" fill="#a9d06a" />
        <Walker x={436} y={166} h={44} flip lean={8} />
        <Tree x={186} y={168} s={1.15} />
      </>
    ),
  },
  inn: {
    light: [310, 112, 150],
    art: (
      <>
        <path d="M206 166 V104 H398 V166 Z" fill={INK} />
        <path d="M192 108 L230 58 H374 L412 108 Z" fill={MID} />
        <path d="M230 58 H374 L412 108" fill="none" stroke={RIM} strokeWidth="1.3" />
        <path d="M344 64 V36 H360 V64" fill={INK} />
        <g fill="#ffbe58">
          <rect x="222" y="118" width="22" height="20" />
          <rect x="256" y="118" width="22" height="20" />
          <rect x="340" y="118" width="22" height="20" />
          <rect x="280" y="76" width="16" height="16" />
          <path d="M298 166 V124 H324 V166 Z" />
        </g>
        <path d="M233 118 V138 M222 128 H244 M267 118 V138 M256 128 H278 M351 118 V138 M340 128 H362 M288 76 V92" stroke={INK} strokeWidth="2" />
        <path d="M398 112 H428 M420 112 V118" stroke={INK} strokeWidth="3" />
        <rect x="410" y="118" width="20" height="16" rx="2" fill={INK} stroke={RIM} strokeWidth="1" />
        <Walker x={458} y={168} h={42} flip lean={4} />
        <Walker x={484} y={169} h={46} flip lean={4} />
      </>
    ),
  },
  gallows: {
    light: [408, 142, 90],
    art: (
      <>
        <path d="M262 166 V38 H352 M262 64 L288 38" fill="none" stroke={INK} strokeWidth="8" />
        <path d="M262 38 H352" stroke={RIM} strokeWidth="1.2" transform="translate(0 -4)" />
        <path d="M340 42 V74" stroke={INK} strokeWidth="2" />
        <path d="M333 74 C332 68 348 68 347 74 C348 80 345 82 344 84 C352 90 351 112 348 132 H331 C329 112 328 90 336 84 C334 82 332 80 333 74 Z" fill={INK} />
        <path d="M232 166 H380 V158 H232 Z" fill={MID} />
        <g fill={INK}>
          <path d="M296 34 c4 -8 10 -7 13 -4 l5 1 l-5 2 c-2 5 -7 5 -10 3 l-8 3 Z" />
          <path d="M210 44 q8 -8 14 0 q6 -8 14 0 q-9 -3 -14 4 q-5 -7 -14 -4" />
          <path d="M392 26 q6 -6 11 0 q5 -6 11 0 q-7 -2 -11 3 q-4 -5 -11 -3" />
        </g>
        <Walker x={426} y={166} h={48} flip />
        <Lamp x={406} y={142} />
      </>
    ),
  },
  deserters: {
    light: [300, 140, 135],
    art: (
      <>
        <path d="M156 166 L206 92 L256 166 Z" fill={MID} />
        <path d="M206 92 L256 166" stroke={RIM} strokeWidth="1.3" />
        <path d="M206 92 L196 166 H216 Z" fill={INK} />
        <Fire x={300} y={164} s={1.4} />
        <Walker x={262} y={168} h={36} lean={6} />
        <Walker x={344} y={168} h={38} flip lean={6} />
        <Walker x={384} y={166} h={56} flip staff />
        <path d="M424 166 L432 108 M440 166 L430 108 M448 164 L433 110" stroke={INK} strokeWidth="3" />
        <path d="M432 96 l4 14 h-8 Z M427 98 l5 12 h-8 Z" fill={INK} />
        <Tree x={492} y={168} s={1} fill={MID} />
      </>
    ),
  },
  ford: {
    light: [214, 118, 90],
    art: (
      <>
        <path d="M0 150 C150 140 210 152 300 146 C420 138 500 150 600 144 V190 H0 Z" fill="#3d4650" />
        <g stroke="#8c9aa3" strokeWidth="1.5" strokeLinecap="round" opacity="0.6">
          <path d="M60 160 H130 M180 168 H250 M270 156 H330 M350 170 H440 M420 154 H500 M500 166 H560" />
        </g>
        <path d="M296 152 c4 -9 22 -9 26 0 Z M352 158 c5 -10 26 -10 30 0 Z M412 152 c4 -8 20 -8 24 0 Z" fill={INK} />
        <Walker x={214} y={160} h={52} staff lean={5} />
        <Walker x={172} y={156} h={46} lean={4} />
        <Lamp x={238} y={126} />
        <path d="M470 146 V96 M470 104 H502 L508 109 L502 114 H470" stroke={INK} strokeWidth="4" fill={INK} />
        <Tree x={86} y={150} s={0.95} />
      </>
    ),
  },
};

export function RoadArt({ id, className = '' }: { id: RoadId; className?: string }) {
  const { light: [x, y, r], art } = SCENES[id];
  return (
    <svg viewBox="0 0 600 190" preserveAspectRatio="xMidYMax slice" className={`block w-full ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id="road-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1c1a26" />
          <stop offset="0.55" stopColor="#53404a" />
          <stop offset="1" stopColor="#a8643a" />
        </linearGradient>
        <radialGradient id="road-light" gradientUnits="userSpaceOnUse" cx={x} cy={y} r={r}>
          <stop offset="0" stopColor="#ffb14e" stopOpacity="0.75" />
          <stop offset="0.45" stopColor="#ff8a35" stopOpacity="0.26" />
          <stop offset="1" stopColor="#ff7a2a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="road-dim" cx="0.5" cy="0.55" r="0.75">
          <stop offset="0.5" stopColor="#0a0707" stopOpacity="0" />
          <stop offset="1" stopColor="#0a0707" stopOpacity="0.8" />
        </radialGradient>
      </defs>
      <rect width="600" height="190" fill="url(#road-sky)" />
      <circle cx="494" cy="40" r="17" fill="#e9d3b0" opacity="0.85" />
      <g fill="#2a2430" opacity="0.4">
        <path d="M420 44 C450 36 470 50 520 42 C550 38 570 46 600 42 V54 H420 Z" />
        <path d="M0 34 C60 24 110 42 190 32 C230 28 250 36 280 34 V48 C190 44 90 56 0 48 Z" />
      </g>
      <path d="M0 122 L70 86 L118 106 L180 70 L252 112 L330 80 L402 110 L470 78 L540 104 L600 84 V190 H0 Z" fill="#4a3a44" opacity="0.75" />
      <path d="M0 142 C90 116 170 138 260 126 C360 114 450 138 600 120 V190 H0 Z" fill={FAR} />
      <rect width="600" height="190" fill="url(#road-light)" />
      {id !== 'ford' && <path d="M0 166 C140 158 420 160 600 164 V190 H0 Z" fill={MID} />}
      {art}
      <rect width="600" height="190" fill="url(#road-light)" opacity="0.45" />
      <path d="M0 190 V176 L8 168 L12 177 L20 164 L26 178 C120 184 470 184 560 178 L568 166 L574 177 L584 162 L590 176 L600 170 V190 Z" fill={INK} />
      <g fill="#ffc27a">
        {[[52, 70], [128, 128], [210, 36], [276, 96], [352, 28], [438, 88], [524, 122], [566, 64], [88, 24], [318, 60]].map(([a, b], i) => (
          <circle key={i} className="road-ash" cx={a} cy={b} r={i % 3 ? 1 : 1.6} style={{ animationDelay: `${-i * 0.9}s` }} />
        ))}
      </g>
      <rect width="600" height="190" fill="url(#road-dim)" />
    </svg>
  );
}
