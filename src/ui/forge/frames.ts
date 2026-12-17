// Nine-slice frames for the interface, drawn as SVG on a 96×96 box and sliced at 32
// (border-image-slice: 32). Each is a chamfered iron rim; some add corner brackets with
// rivets, an ember line, or a sunken (socket) bevel. Original designs.

interface FrameOpts {
  /** Corner cut of the outer edge. */
  cut: number;
  /** Rim width. */
  rim: number;
  /** Rim gradient, top to bottom. */
  rimTop: string;
  rimMid: string;
  rimBottom: string;
  /** Bevel line colour on the lit (upper) edge. */
  lit: string;
  /** A thin glowing line inside the rim. */
  ember?: string;
  /** Riveted brackets on the four corners. */
  brackets?: boolean;
  /** Sunken: the rim's shadow on top, its light at the bottom (sockets, wells). */
  sunken?: boolean;
}

const oct = (i: number, cut: number) => {
  const a = i;
  const b = 96 - i;
  return `M${a + cut} ${a} H${b - cut} L${b} ${a + cut} V${b - cut} L${b - cut} ${b} H${a + cut} L${a} ${b - cut} V${a + cut} Z`;
};

function frame(o: FrameOpts): string {
  const inner = Math.max(2, o.cut - o.rim * 0.45);
  const lightEdge = o.sunken
    ? `<path fill="none" stroke="${o.lit}" stroke-width="1" d="M${o.rim} ${96 - o.rim - inner} L${o.rim + inner} ${96 - o.rim} H${96 - o.rim - inner} L${96 - o.rim} ${96 - o.rim - inner}"/>`
    : `<path fill="none" stroke="${o.lit}" stroke-width="1" d="M1.2 ${o.cut} L${o.cut} 1.2 H${96 - o.cut} L94.8 ${o.cut}"/>`;
  const bracket = o.brackets
    ? `<g id="k">
        <path d="M0.6 ${o.cut + 1} L${o.cut + 1} 0.6 H27 L24.5 ${o.rim * 0.8} H${o.cut + 3} L${o.rim * 0.8} ${o.cut + 3} V24.5 L0.6 27 Z" fill="url(#b)" stroke="#000" stroke-width=".8"/>
        <path d="M1.6 ${o.cut + 1} L${o.cut + 1} 1.6 H25" fill="none" stroke="#c9b48e" stroke-opacity=".55" stroke-width=".7"/>
        <circle cx="${o.rim * 0.5 + 2.6}" cy="${o.rim * 0.5 + 2.6}" r="2.5" fill="url(#v)" stroke="#000" stroke-width=".5"/>
        <circle cx="19.5" cy="${o.rim * 0.45}" r="1.5" fill="url(#v)"/>
        <circle cx="${o.rim * 0.45}" cy="19.5" r="1.5" fill="url(#v)"/>
      </g>
      <use href="#k" transform="matrix(-1 0 0 1 96 0)"/>
      <use href="#k" transform="matrix(1 0 0 -1 0 96)"/>
      <use href="#k" transform="matrix(-1 0 0 -1 96 96)"/>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
    <defs>
      <linearGradient id="r" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${o.sunken ? o.rimBottom : o.rimTop}"/>
        <stop offset=".5" stop-color="${o.rimMid}"/>
        <stop offset="1" stop-color="${o.sunken ? o.rimTop : o.rimBottom}"/>
      </linearGradient>
      <linearGradient id="b" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#5f554b"/><stop offset="1" stop-color="#211c18"/>
      </linearGradient>
      <radialGradient id="v" cx=".35" cy=".3" r=".75">
        <stop offset="0" stop-color="#f2e2c2"/><stop offset=".4" stop-color="#7d6b56"/><stop offset="1" stop-color="#15110e"/>
      </radialGradient>
    </defs>
    <path fill-rule="evenodd" fill="url(#r)" d="${oct(0.5, o.cut)} ${oct(o.rim, inner)}"/>
    <path fill="none" stroke="#000" stroke-width="1" d="${oct(0.5, o.cut)}"/>
    ${lightEdge}
    <path fill="none" stroke="#000" stroke-opacity=".85" stroke-width="1.2" d="${oct(o.rim + 0.4, inner)}"/>
    ${o.ember ? `<path fill="none" stroke="${o.ember}" stroke-width=".8" d="${oct(o.rim + 2.4, Math.max(1.5, inner - 1))}"/>` : ''}
    ${bracket}
  </svg>`;
}

export const FRAMES = {
  /** Panels and dialogs: riveted corner brackets, a faint ember line. */
  panel: frame({ cut: 10, rim: 9, rimTop: '#6d6257', rimMid: '#3a332d', rimBottom: '#1c1815', lit: '#b7a68a', ember: 'rgba(255,138,58,0.38)', brackets: true }),
  /** Buttons at rest. */
  button: frame({ cut: 11, rim: 8, rimTop: '#71665b', rimMid: '#3a332d', rimBottom: '#171411', lit: 'rgba(215,198,170,0.7)' }),
  /** Buttons under the pointer or focused: the rim warms up. */
  buttonHot: frame({ cut: 11, rim: 8, rimTop: '#a7835a', rimMid: '#5c3f27', rimBottom: '#2a1a10', lit: 'rgba(255,214,160,0.8)', ember: 'rgba(255,150,70,0.7)' }),
  /** The main call to action: glowing iron. */
  ember: frame({ cut: 11, rim: 8, rimTop: '#ffcf8a', rimMid: '#c25a1d', rimBottom: '#4a1a08', lit: 'rgba(255,240,210,0.95)', ember: 'rgba(255,220,150,0.8)' }),
  /** Sockets in the action bar, slots: sunk into the plate. */
  socket: frame({ cut: 10, rim: 7, rimTop: '#564c43', rimMid: '#221d19', rimBottom: '#0b0908', lit: 'rgba(170,150,120,0.45)', sunken: true }),
  /** Portraits: a heavier rim with rivets. */
  portrait: frame({ cut: 14, rim: 9, rimTop: '#7a6d60', rimMid: '#3a332d', rimBottom: '#15120f', lit: '#cbb898', brackets: true }),
  /** The active hero's portrait: the rim glows. */
  portraitHot: frame({ cut: 14, rim: 9, rimTop: '#ffd59a', rimMid: '#b4521c', rimBottom: '#3a1406', lit: '#fff0d0', ember: 'rgba(255,225,160,0.85)', brackets: true }),
  /** Parchment: a dark iron rim round a sheet. */
  sheet: frame({ cut: 8, rim: 8, rimTop: '#4f463d', rimMid: '#2a241f', rimBottom: '#110e0c', lit: 'rgba(190,170,140,0.5)', brackets: true }),
};
