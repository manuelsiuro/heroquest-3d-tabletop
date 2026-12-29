// The lie of Harrow Vale: a river down from the mountains, hills in the west, peaks in the north-east,
// and fallen Varnhold beyond them on its levelled ground (136 × 72 tiles).

import { PLACES } from '../../../content/world/places';
import { smoothstep, vnoise } from '../../../lib/math';
import { bump, ridges, sample, type Land, type Pt } from '../land';

export const SHEET = { w: 136, h: 72 };

/** The lesser streets of Varnhold, off the roads that cross it: nobody travels them, but its houses stood along them. */
export const LANES: readonly Pt[][] = ([
  [[99.6, 39.6], [105.6, 37.4], [112, 38.6], [118, 37.2], [124, 38.6]],
  [[105.6, 37.4], [105, 41.4], [105.8, 45.4]],
  [[112, 38.6], [111.4, 35.6], [110.2, 33], [109, 30.4]],
  [[118, 37.2], [118.6, 41.6], [118.2, 45.3]],
  [[98.4, 44], [98.2, 48.6], [99, 53.4], [99.6, 57.6]],
  [[98.2, 48.6], [104.2, 50.6], [110, 51.6], [115.8, 51.4]],
  [[104.2, 50.6], [105.2, 54.6], [105.4, 58]],
  [[110, 51.6], [110.8, 55.6], [113, 58.4]],
  [[121.4, 45.8], [122.8, 51.6], [120.6, 57]],
] as Pt[][]).map((l) => sample(l, Math.ceil(l.length * 14)));
/** Where they open into squares: the market's, with its fountain, and a small one with its statue. */
export const SQUARES = [{ x: 112, y: 38.6, r: 2.5 }, { x: 104.2, y: 50.6, r: 1.7 }] as const;
/** Every street of the city, lanes and roads, as lines of points. */
export const streets = (land: Land): Pt[][] => [...LANES, ...[...land.roads.values()].map((l) => l.filter(([x, y]) => cityAt(x, y) > 0.4)).filter((l) => l.length > 6)];

export const RIVER = sample([[63, 0], [62, 8], [55, 17], [47.5, 24], [44, 31], [35, 36], [28, 41.5], [17, 44], [8, 50], [0, 52]], 330);

/** The flood over Varnhold's low streets, and the cleft the miners bridged. */
export const LAKE = { x: 107, y: 65.4, r: 4.3 };
export const CLEFT = sample([[109, 21], [113, 23.4], [117.5, 23], [123, 20.5]], 45);

/** 0 in the lowland … 1 among the peaks. */
export const peaks = (x: number, y: number) => smoothstep(7, 34, (x - 55) * 0.6 + (30 - y) * 0.9 + (vnoise(x * 0.09, y * 0.09, 4) - 0.5) * 9);
/** 0..1: the ground Varnhold was built on, levelled and paved. */
export const cityAt = (x: number, y: number) => smoothstep(1.15, 0.75, Math.hypot((x - 113) / 21, (y - 45) / 21) + (vnoise(x * 0.12, y * 0.12, 41) - 0.5) * 0.3);
/** Level ground, where roads run: rolling, and climbing with the mountains. */
export const floorAt = (x: number, y: number) =>
  0.12 + vnoise(x * 0.055, y * 0.055, 1) * 0.34 + peaks(x, y) ** 1.4 * 0.85 + bump(x, y, PLACES.crown.x, PLACES.crown.y, 6) * 0.75 + bump(x, y, PLACES.sisters.x, PLACES.sisters.y, 6) * 0.3;
/** East of Varnhold the hills are low, or the evening sun would never reach its streets. */
const eastRim = (x: number, y: number) => smoothstep(112, 124, x) * smoothstep(30, 38, y);
export function reliefAt(x: number, y: number) {
  const m = peaks(x, y);
  const ridge = ridges(x, y);
  const west = smoothstep(16, 0, x) * 0.5 + smoothstep(12, 0, y) * 0.3 * (1 - m);
  return floorAt(x, y) + vnoise(x * 0.16, y * 0.16, 2) * 0.12 + west * ridge * 0.6 + smoothstep(0.12, 0.6, m) * (1 - cityAt(x, y) * 0.85) * (1 - eastRim(x, y) * 0.85) * (ridge * ridge * 0.85 + vnoise(x * 0.55, y * 0.55, 6) * 0.55 + vnoise(x * 1.3, y * 1.3, 7) * 0.22);
}

/** Tilled ground round the village and the mill: a corner, two sides, the crop. */
export const FIELDS: Array<{ x: number; y: number; w: number; h: number; turn: number; crop: string; furrow: string }> = [
  { x: 28.5, y: 48.5, w: 5, h: 3.6, turn: 0.2, crop: '#b99a4c', furrow: '#95793a' },
  { x: 29.5, y: 53, w: 5.4, h: 3, turn: 0.12, crop: '#7a5f41', furrow: '#5f4931' },
  { x: 40.5, y: 50.8, w: 5, h: 3.8, turn: -0.28, crop: '#8c9a4a', furrow: '#6f7d3a' },
  { x: 43.6, y: 46.6, w: 4.2, h: 2.8, turn: -0.1, crop: '#c0a458', furrow: '#9b8040' },
  { x: 36.2, y: 54.2, w: 4, h: 3, turn: 0.02, crop: '#a3a050', furrow: '#828040' },
  { x: 15.4, y: 39.6, w: 4, h: 2.8, turn: 0.3, crop: '#b99a4c', furrow: '#95793a' },
];
export const inField = (x: number, y: number) => FIELDS.some((f) => Math.hypot(f.x + f.w / 2 - x, f.y + f.h / 2 - y) < Math.max(f.w, f.h) * 0.62);

/** 0..1: how thick the wood stands. Thornwood and the hills round the kilns are dark with it; tilled land and the roads' edges are clear. */
export function woodAt(land: Land, x: number, y: number): number {
  if (inField(x, y)) return 0;
  const m = land.mountain(x, y);
  const spots = bump(x, y, 17, 17, 11) * 1.1 + bump(x, y, 37, 13, 10) * 0.75 + bump(x, y, 60, 63, 9) * 0.5 + bump(x, y, 8, 62, 10) * 0.6;
  const wild = smoothstep(0.5, 0.72, vnoise(x * 0.085, y * 0.085, 21)) * 0.8;
  const d = Math.min(1, spots + wild + smoothstep(0.03, 0.2, m) * 0.5) * (1 - smoothstep(0.4, 0.72, m));
  return d * (1 - cityAt(x, y) * 0.9) * smoothstep(1, 2.4, land.cleft(x, y)) * smoothstep(0.7, 1.7, land.road(x, y)) * smoothstep(1.6, 3.6, land.place(x, y)) * smoothstep(0.7, 1.6, land.river(x, y));
}

/** 0..1: how far the green has come back between the city's houses. */
export const weedsAt = (x: number, y: number) => smoothstep(0.42, 0.68, vnoise(x * 0.2, y * 0.2, 51));
