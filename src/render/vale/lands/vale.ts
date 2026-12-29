// Harrow Vale (../recipe.ts): green country between a river and the mountains, and the dead city beyond.

import { PLACES } from '../../../content/world/places';
import { REGIONS } from '../../../content/world/regions';
import { smoothstep, vnoise } from '../../../lib/math';
import { cart, goose, sheep } from '../creatures';
import type { Land, Pt } from '../land';
import { onRoads, type Grazer } from '../life';
import type { LandRecipe } from '../recipe';
import { cityAt, CLEFT, FIELDS, floorAt, inField, LAKE, LANES, peaks, reliefAt, RIVER, SQUARES, streets, weedsAt, woodAt } from './valeLand';
import { growVale } from './valePlants';
import { furnishVale, raiseMound } from './valeThings';

/** Points all over the vale, west of the dead city. */
const VALE_WIDE: Pt[] = Array.from({ length: 12 * 9 }, (_, i): Pt => [3 + (i % 12) * 7.6, 3 + Math.floor(i / 12) * 8.2]);

const HOURS: LandRecipe['hours'] = [
  { key: '#ffd9a2', keyI: 2.7, sky: '#dfe0e4', ground: '#6a5838', hemi: 1.05, from: [7.5, 5, 4], room: '#1c1712', glow: 0.25, awake: 1 },
  { key: '#fff0d2', keyI: 2.9, sky: '#d8e6f2', ground: '#6b6242', hemi: 1.2, from: [-3, 9, 5], room: '#1b1a18', glow: 0, awake: 1 },
  { key: '#ffae6c', keyI: 3.1, sky: '#c4b2d2', ground: '#7a5646', hemi: 1.65, from: [-7.5, 4.4, 4.6], room: '#1a100d', glow: 0.85, awake: 0.8 },
  { key: '#a9c2ff', keyI: 1.9, sky: '#6f8ccc', ground: '#2c3348', hemi: 1.35, from: [3.5, 8, 3], room: '#07090f', glow: 1, awake: 0 },
];


function paintFields(g: CanvasRenderingContext2D) {
  for (const f of FIELDS) {
    g.save();
    g.translate(f.x, f.y);
    g.rotate(f.turn);
    g.fillStyle = '#5b6632';
    g.fillRect(-0.18, -0.18, f.w + 0.36, f.h + 0.36);
    g.fillStyle = f.crop;
    g.fillRect(0, 0, f.w, f.h);
    g.fillStyle = f.furrow;
    for (let y = 0.12; y < f.h; y += 0.34) g.fillRect(0, y, f.w, 0.13);
    g.restore();
  }
}


/** The city's streets and squares: a dark gutter, worn paving, its stones. */
function paintStreets(g: CanvasRenderingContext2D, land: Land, r: () => number) {
  const paved = streets(land);
  const disc = (x: number, y: number, rad: number, style: string) => {
    g.fillStyle = style;
    g.beginPath();
    g.arc(x, y, rad, 0, 6.3);
    g.fill();
  };
  for (const [wide, tone, alpha] of [[0.56, '52,47,42', 0.5], [0.44, '133,126,113', 0.8]] as const) {
    for (const line of paved) for (const [x, y] of line) disc(x, y, wide, `rgba(${tone},${(alpha * smoothstep(0.3, 0.8, cityAt(x, y))).toFixed(2)})`);
    for (const q of SQUARES) disc(q.x, q.y, q.r + wide - 0.44, `rgba(${tone},${alpha})`);
  }
  const stone = (x: number, y: number, turn: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    const k = r();
    g.fillStyle = k < 0.4 ? 'rgba(88,82,73,0.7)' : k < 0.8 ? 'rgba(158,150,134,0.7)' : 'rgba(96,104,66,0.6)';
    g.fillRect(-0.07, -0.05, 0.14, 0.1);
    g.restore();
  };
  for (const line of paved)
    line.forEach(([x, y], n) => {
      const [px, py] = line[Math.max(0, n - 1)];
      const turn = Math.atan2(y - py, x - px);
      if (n) for (let k = -2; k <= 2; k++) for (const s of [0.25, 0.75]) if (r() < 0.75 * cityAt(x, y)) stone(px + (x - px) * s - Math.sin(turn) * k * 0.17, py + (y - py) * s + Math.cos(turn) * k * 0.17, turn);
    });
  for (const q of SQUARES)
    for (let ring = 0.4; ring < q.r; ring += 0.19)
      for (let a = 0; a < 6.28; a += 0.2 / ring) if (r() < 0.7) stone(q.x + Math.cos(a) * ring, q.y + Math.sin(a) * ring, a + 1.57);
}


/** The clearest meadow near the village, where its flock grazes. */
function findMeadow(land: Land): Pt {
  let meadow: Pt = [PLACES.alderwick.x, PLACES.alderwick.y];
  let best = -1;
  for (let y = 34; y < 60; y += 0.7)
    for (let x = 26; x < 52; x += 0.7) {
      const d = Math.hypot(x - PLACES.alderwick.x, y - PLACES.alderwick.y);
      if (d < 6 || d > 12 || [[0, 0], [1.6, 0], [-1.6, 0], [0, 1.3], [0, -1.3]].some(([dx, dy]) => inField(x + dx, y + dy) || woodAt(land, x + dx, y + dy) > 0.1)) continue;
      const room = Math.min(land.road(x, y), land.river(x, y), 3) - d * 0.08;
      if (room > best) [best, meadow] = [room, [x, y]];
    }
  return meadow;
}

/** Alderwick's sheep, and the rest of them, let into Thornwood once its wolves are gone. */
function flockOf(land: Land, r: () => number): Grazer[] {
  const meadow = findMeadow(land);
  const at = (n: number, [x, y]: Pt, wide: [number, number], deep: [number, number], more: Pick<Grazer, 'seen' | 'when'>) =>
    Array.from({ length: n }, (_, i): Grazer => ({ x: x + Math.cos(i * 2.4) * (wide[0] + r() * wide[1]), y: y + Math.sin(i * 2.4) * (deep[0] + r() * deep[1]), a: r() * 6, s: 0.15 + r() * 0.035, ...more }));
  const { thornwood } = PLACES;
  return [...at(11, meadow, [0.5, 1.5], [0.4, 1.1], { seen: 'alderwick' }), ...at(7, [thornwood.x + 1.8, thornwood.y + 2], [0.4, 0.8], [0.3, 0.6], { seen: 'thornwood', when: 'won:wolves' })];
}

export const VALE_LAND: LandRecipe = {
  id: 'vale',
  sheet: REGIONS.vale.sheet,
  places: REGIONS.vale.places,
  tracks: REGIONS.vale.tracks,
  told: ['lit:ashgate', 'stone:given', 'road:family', 'book:kept'],
  lanes: LANES,

  floor: floorAt,
  relief: reliefAt,
  mountain: peaks,
  // (among the streets there is no bare rock, and the snow of a snowy day only lies thin)
  nature: (x, y) => [peaks(x, y) * (1 - cityAt(x, y)), 0],
  streams: [{ line: RIVER, deep: '#24535e', shallow: '#5d8a80', flow: 0.9 }],
  pools: [{ ...LAKE, ragged: 2.6, deep: '#173c46', shallow: '#4f7a70' }],
  clefts: [{ line: CLEFT, from: 0.3, to: 1, deep: 0.75 }],

  // meadow, moss, rock, sand and the dead city's ash
  tones: {
    base: '#737e44',
    over: [
      ['#9c935a', (_l, x, y) => smoothstep(0.35, 0.8, vnoise(x * 0.13, y * 0.13, 33)) * 0.75],
      ['#465130', (l, x, y) => Math.min(1, woodAt(l, x, y) * 1.1)],
      ['#77705f', (l, x, y, n) => smoothstep(0.22, 0.55, l.mountain(x, y) + (n - 0.5) * 0.25)],
      ['#6f695e', (_l, x, y, n) => Math.min(1, cityAt(x, y) * (0.72 + n * 0.5))],
      // away from its streets the city goes back to weeds, but where it burned
      ['#5d6638', (l, x, y) => cityAt(x, y) * weedsAt(x, y) * smoothstep(1, 2.2, l.road(x, y)) * 0.85],
      ['#3a3531', (_l, x, y) => cityAt(x, y) * smoothstep(0.62, 0.8, vnoise(x * 0.24, y * 0.24, 52)) * 0.6],
      ['#857a52', (l, x, y, n) => 1 - smoothstep(0.5, 1.3, l.river(x, y) + (n - 0.5) * 0.9)],
      ['#16130f', (l, x, y) => 1 - smoothstep(0.35, 1.05, l.cleft(x, y))],
    ],
  },
  roads: { edge: 'rgba(82,64,38,0.55)', bed: '#a88c60', worn: 'rgba(210,186,140,0.55)', trodden: '168,140,96' },
  paintUnder: paintFields,
  paintOver: paintStreets,
  untrodden: (x, y) => cityAt(x, y) > 0.5,
  skin: /* glsl */ `
        // beds of rock, broken and a little aslant
        float bed = vnoise(vec2(vAt.y * 13.0 + vAt.x * 1.2 + n * 1.4, vAt.x * 0.9 - vAt.z * 1.1));
        vec3 rock = mix(vec3(0.115, 0.105, 0.095), vec3(0.30, 0.275, 0.24), bed * 0.25 + n * 0.75);
        // (the painted dark of the miners' cleft stays dark)
        rock *= smoothstep(0.01, 0.09, diffuseColor.g);
        float bare = smoothstep(0.16, 0.42, vNature.x + (n - 0.5) * 0.16) * smoothstep(0.9, 0.72, up + (n - 0.5) * 0.14);
        diffuseColor.rgb = mix(diffuseColor.rgb, rock, bare);
        // snow lies on what is level enough to hold it, lower on a snowy day
        float line = 1.34 - uSnow * 0.55;
        float lies = smoothstep(line, line + 0.22, vAt.y + (n - 0.5) * 0.5) * smoothstep(0.24, 0.5, vNature.x + (n - 0.5) * 0.2) * smoothstep(0.38, 0.66, up + (n - 0.5) * 0.25);
        // and thinly over the lowland then, more of it nearer the mountains, blown together in patches
        float thin = uSnow * smoothstep(0.44, 0.62, vnoise(at * 1.9 + 5.0) * 0.5 + n * 0.5 + vNature.x * 0.35) * smoothstep(0.5, 0.85, up) * (0.34 + 0.4 * smoothstep(0.0, 0.3, vNature.x));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.60, 0.64, 0.71), max(lies * 0.95, thin));`,

  seams: [92],
  furnish: furnishVale,
  grow: growVale,
  raise: raiseMound,
  life: {
    flocks: [
      { over: 'alderwick', dx: 5, dy: -4, n: 7, wide: 0.9, high: 1.15, size: 0.075, color: '#d8d4c8' },
      { over: 'thornwood', dx: 5, dy: 4, n: 5, wide: 1.1, high: 1.3, size: 0.08, color: '#4a4038' },
      { over: 'crown', dx: -4, dy: 5, n: 2, wide: 1.5, high: 2.6, size: 0.15, color: '#6a5138' },
      { over: 'sisters', dx: 2, dy: 3, n: 5, wide: 0.9, high: 1.1, size: 0.07, color: '#cfc8b8' },
      { over: 'lanterns', dx: 3, dy: 3, n: 8, wide: 0.75, high: 0.95, size: 0.085, color: '#16151a' },
      { over: 'cinders', dx: 3, dy: -4, n: 9, wide: 0.9, high: 1.05, size: 0.085, color: '#16151a' },
      { over: 'throne', dx: -1, dy: 1, n: 7, wide: 0.7, high: 1.5, size: 0.085, color: '#16151a' },
      { over: 'sunken', dx: 1, dy: 6, n: 5, wide: 0.9, high: 0.8, size: 0.08, color: '#e4e2dc' },
    ],
    travellers: [{ model: cart, size: 0.125, shade: [1.5, 4.2], speed: 1.1, halt: 0.12, aside: 0.16, who: (land) => onRoads(land, 0.07, [
      { a: 'shrine', b: 'pass', when: 'won:pass' },
      { a: 'pass', b: 'cartographer', when: 'won:pass' },
      { a: 'oak', b: 'burners', when: 'won:burners' },
      { a: 'sisters', b: 'ashgate', when: 'won:sisters' },
    ]) }],
    herds: [{ model: sheep, shade: [0.95, 1.2], roam: 1, who: flockOf }],
    sitters: [{ model: goose, at: [PLACES.barrow.x + 0.35, PLACES.barrow.y - 0.95], turn: 0.5, size: 0.2, when: 'won:barrow' }],
  },
  falling: [
    { many: 420, share: (l, x, y) => woodAt(l, x, y) * (1 - smoothstep(0.1, 0.4, l.mountain(x, y))), colors: ['#e1ae50', '#e7ce6f'], size: [0.03, 0], rate: 0.07, high: 0.5, side: 0.35, sway: [0.07, 1.6], when: 'always', flips: true },
    { many: 1500, few: 300, share: (l, x, y) => smoothstep(0.22, 0.6, l.mountain(x, y)), colors: ['#f9fbff', '#f9fbff'], size: [0.026, 0.018], rate: 0.11, high: 1.1, side: 0.5, sway: [0.05, 0.8], when: 'snow' },
  ],

  hours: HOURS,
  wool: { bank: '#f1f0ee', mist: '#e9ecee' },
  sight: (seen) => [
    // from the quay the company sees across the flood, and from the forge all the squares between
    ...(seen.includes('sunken') ? [[LAKE.x, LAKE.y] as Pt] : []),
    ...(seen.includes('cinders') ? [...SQUARES.map(({ x, y }): Pt => [x, y]), [117.6, 36.4] as Pt] : []),
  ],
  // from the Crown's fire all of the vale, up to its hills
  beacon: { fact: 'won:crown', over: VALE_WIDE },
  table: { layers: [[0, '#4a4a28'], [0.05, '#5a432c'], [0.4, '#4a3826'], [0.42, '#6a6054'], [1, '#3c3833']], frame: 'red' },
};
