// The map on the war table, drawn in ink on a canvas: Varnhold's descent, or another land with its roads.
import type { RegionId } from '../content/world/region';
import { REGIONS } from '../content/world/regions';
import type { Biome } from '../engine/types';
import { rng } from '../lib/math';
import { makeCanvas } from './canvas';
import { onSheet, SITES, sitesOf } from './menuStages';

/** The sheet's size on the table. */
export const MAP_W = 4.2;
export const MAP_D = 2.6;

const INK = 'rgba(52,32,14,0.88)';
const PAPER = 'rgba(211,186,138,1)';

type Ctx2D = CanvasRenderingContext2D;

/** A land's chapters, drawn in ink on old parchment and joined by dotted roads. No words. */
export function drawMap(land: RegionId): HTMLCanvasElement {
  const W = 1024;
  const H = Math.round((W * MAP_D) / MAP_W);
  const [c, g] = makeCanvas(W, H);
  const r = rng(404);
  drawParchment(g, W, H, r);

  g.strokeStyle = INK;
  g.fillStyle = INK;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // double frame
  g.lineWidth = 3;
  g.strokeRect(22, 22, W - 44, H - 44);
  g.lineWidth = 1.2;
  g.strokeRect(32, 32, W - 64, H - 64);

  if (land === 'vale') {
    drawMountains(g, W, H, r);
    drawRoad(g, W, H, r);
  } else {
    drawGround(g, W, H, r, land);
    drawRoads(g, W, H, land);
  }

  const biomes = REGIONS[land].chapters.map((q) => q.biome);
  sitesOf(land).forEach(([u, v], i) => {
    const x = u * W;
    const y = v * H - 34;
    g.lineWidth = 2;
    g.fillStyle = INK;
    g.strokeStyle = INK;
    GLYPHS[biomes[i]](g, x, y);
  });

  drawCompass(g, W - 110, H - 100);
  return c;
}

/** Old parchment, blotched, its edges burnt. */
function drawParchment(g: Ctx2D, W: number, H: number, r: () => number) {
  g.fillStyle = '#d3ba8a';
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 140; i++) {
    const x = r() * W;
    const y = r() * H;
    const rad = 20 + r() * 90;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, r() < 0.5 ? 'rgba(240,222,180,0.22)' : 'rgba(140,96,50,0.10)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // burnt, darker edges
  const edge = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.62);
  edge.addColorStop(0, 'rgba(0,0,0,0)');
  edge.addColorStop(1, 'rgba(90,50,20,0.7)');
  g.fillStyle = edge;
  g.fillRect(0, 0, W, H);
}

/** Mountains and rubble marks, clear of the sites. */
function drawMountains(g: Ctx2D, W: number, H: number, r: () => number) {
  for (let i = 0; i < 38; i++) {
    const x = 60 + r() * (W - 120);
    const y = 60 + r() * (H - 120);
    if (SITES.some(([u, v]) => Math.hypot(u * W - x, v * H - y) < 70)) continue;
    const s = 10 + r() * 14;
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(x - s, y + s * 0.5);
    g.lineTo(x, y - s * 0.6);
    g.lineTo(x + s, y + s * 0.5);
    g.stroke();
    g.beginPath();
    g.moveTo(x - s * 0.2, y - s * 0.3);
    g.lineTo(x + s * 0.3, y + s * 0.4);
    g.stroke();
  }
}

/** The road down, dotted, with a slight wander. */
function drawRoad(g: Ctx2D, W: number, H: number, r: () => number) {
  g.lineWidth = 3;
  g.setLineDash([2, 12]);
  g.beginPath();
  SITES.forEach(([u, v], i) => {
    const x = u * W;
    const y = v * H;
    if (i === 0) g.moveTo(x, y);
    else {
      const [pu, pv] = SITES[i - 1];
      const mx = ((pu + u) / 2) * W + (r() - 0.5) * 50;
      const my = ((pv + v) / 2) * H + (r() - 0.5) * 40;
      g.quadraticCurveTo(mx, my, x, y);
    }
  });
  g.stroke();
  g.setLineDash([]);
}

/** What one land is covered with, in small strokes. */
const GROUND: Record<Exclude<RegionId, 'vale'>, (g: Ctx2D, x: number, y: number, s: number) => void> = {
  coast: (g, x, y, s) => wave(g, x, y, s * 1.5, 0.32, 2.5),
  dunes: (g, x, y, s) => arcs(g, [[x, y, s * 1.4, -s * 0.8], [x + s, y + s * 0.5, s, -s * 0.5]]),
  rime: (g, x, y, s) => arcs(g, [[x - s * 0.5, y, s, s * 0.45], [x + s * 0.6, y - s * 0.4, s * 0.7, s * 0.35]]),
  // round crowns on short stems
  deep: (g, x, y, s) => {
    g.beginPath();
    g.arc(x, y - s * 0.6, s * 0.6, Math.PI * 0.8, Math.PI * 2.2);
    g.moveTo(x, y - s * 0.3);
    g.lineTo(x, y + s * 0.4);
    g.stroke();
  },
};
/** Flat curves: each a middle, half its width and how high it bulges. */
function arcs(g: Ctx2D, list: ReadonlyArray<readonly [number, number, number, number]>) {
  g.beginPath();
  for (const [x, y, half, up] of list) {
    g.moveTo(x - half, y);
    g.quadraticCurveTo(x, y + up * 2, x + half, y);
  }
  g.stroke();
}

/** Clear of the sites and of the compass. */
function drawGround(g: Ctx2D, W: number, H: number, r: () => number, land: Exclude<RegionId, 'vale'>) {
  g.lineWidth = 1.5;
  g.globalAlpha = 0.55;
  for (let i = 0; i < 70; i++) {
    const x = 60 + r() * (W - 120);
    const y = 60 + r() * (H - 120);
    const s = 9 + r() * 9;
    if (sitesOf(land).some(([u, v]) => Math.hypot(u * W - x, v * H - 30 - y) < 62) || (x > W - 190 && y > H - 180)) continue;
    GROUND[land](g, x, y, s);
  }
  g.globalAlpha = 1;
}

/** The land's roads, dotted, and its villages as pairs of roofs; not the places it keeps secret. */
function drawRoads(g: Ctx2D, W: number, H: number, land: RegionId) {
  const { places, tracks } = REGIONS[land];
  const on = (p: string): [number, number] => {
    const [u, v] = onSheet(land, places[p].x, places[p].y);
    return [u * W, v * H];
  };
  const told = (p: string) => !places[p].secret && !places[p].needs;
  g.lineWidth = 2.4;
  g.setLineDash([2, 10]);
  g.beginPath();
  for (const { a, b } of tracks) {
    if (!told(a) || !told(b)) continue;
    g.moveTo(...on(a));
    g.lineTo(...on(b));
  }
  g.stroke();
  g.setLineDash([]);
  for (const [id, { village }] of Object.entries(places)) {
    if (!village) continue;
    const [x, y] = on(id);
    for (const [ox, oy, s] of [[-8, 2, 10], [9, -4, 12]]) {
      g.beginPath();
      g.moveTo(x + ox - s, y + oy);
      g.lineTo(x + ox, y + oy - s);
      g.lineTo(x + ox + s, y + oy);
      g.lineTo(x + ox + s * 0.7, y + oy + s * 0.8);
      g.lineTo(x + ox - s * 0.7, y + oy + s * 0.8);
      g.closePath();
      g.fill();
    }
  }
}

/** A compass rose. */
function drawCompass(g: Ctx2D, x: number, y: number) {
  g.lineWidth = 1.5;
  g.beginPath();
  g.arc(x, y, 38, 0, Math.PI * 2);
  g.stroke();
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    g.beginPath();
    g.moveTo(x + Math.cos(a) * 52, y + Math.sin(a) * 52);
    g.lineTo(x + Math.cos(a + 0.5) * 12, y + Math.sin(a + 0.5) * 12);
    g.lineTo(x + Math.cos(a - 0.5) * 12, y + Math.sin(a - 0.5) * 12);
    g.closePath();
    if (k === 3) g.fill();
    else g.stroke();
  }
}

/** A line of water through `x`, `y`, `half` to each side. */
function wave(g: Ctx2D, x: number, y: number, half: number, freq: number, amp: number) {
  g.beginPath();
  for (let s = -half; s <= half; s += 2) {
    const yy = y + Math.sin(s * freq) * amp;
    if (s === -half) g.moveTo(x + s, yy);
    else g.lineTo(x + s, yy);
  }
  g.stroke();
}

/** What stands for each setting: a gatehouse, a pick, an anvil... Drawn in ink, left in ink. */
const GLYPHS: Record<Biome, (g: Ctx2D, x: number, y: number) => void> = {
  gate: (g, x, y) => {
    g.fillRect(x - 18, y - 30, 36, 44);
    for (let k = -18; k < 18; k += 12) g.fillRect(x + k, y - 40, 7, 12);
    // cleared first: at fractional positions the paper alone would leave ink at the door's edges
    g.clearRect(x - 6, y - 4, 12, 18);
    g.fillStyle = PAPER;
    g.fillRect(x - 6, y - 4, 12, 18);
    g.fillStyle = INK;
  },
  catacomb: (g, x, y) => {
    g.beginPath();
    g.arc(x, y - 8, 20, Math.PI, 0);
    g.lineTo(x + 14, y + 16);
    g.lineTo(x - 14, y + 16);
    g.closePath();
    g.fill();
    g.fillStyle = PAPER;
    g.beginPath();
    g.arc(x - 8, y - 6, 5.5, 0, Math.PI * 2);
    g.arc(x + 8, y - 6, 5.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = INK;
  },
  mine: (g, x, y) => {
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(x - 20, y + 22);
    g.lineTo(x + 16, y - 18);
    g.stroke();
    g.beginPath();
    g.moveTo(x - 4, y - 30);
    g.quadraticCurveTo(x + 18, y - 26, x + 30, y - 6);
    g.stroke();
  },
  forge: (g, x, y) => {
    g.beginPath();
    g.moveTo(x - 30, y - 14);
    g.lineTo(x + 24, y - 14);
    g.lineTo(x + 34, y - 6);
    g.lineTo(x + 12, y - 4);
    g.lineTo(x + 8, y + 8);
    g.lineTo(x + 18, y + 18);
    g.lineTo(x - 18, y + 18);
    g.lineTo(x - 8, y + 8);
    g.lineTo(x - 12, y - 4);
    g.lineTo(x - 30, y - 6);
    g.closePath();
    g.fill();
  },
  flooded: (g, x, y) => {
    g.lineWidth = 3;
    for (let k = 0; k < 3; k++) wave(g, x, y - 12 + k * 12, 30, 0.25, 4);
  },
  throne: (g, x, y) => {
    g.beginPath();
    g.moveTo(x - 28, y + 16);
    g.lineTo(x - 30, y - 16);
    g.lineTo(x - 14, y - 2);
    g.lineTo(x, y - 26);
    g.lineTo(x + 14, y - 2);
    g.lineTo(x + 30, y - 16);
    g.lineTo(x + 28, y + 16);
    g.closePath();
    g.fill();
  },
  graveyard: (g, x, y) => {
    // a little bell gable and two grave slabs
    g.beginPath();
    g.moveTo(x - 14, y + 16);
    g.lineTo(x - 14, y - 12);
    g.lineTo(x, y - 30);
    g.lineTo(x + 14, y - 12);
    g.lineTo(x + 14, y + 16);
    g.closePath();
    g.fill();
    g.fillStyle = PAPER;
    g.beginPath();
    g.arc(x, y - 4, 7, Math.PI, 0);
    g.lineTo(x + 7, y + 6);
    g.lineTo(x - 7, y + 6);
    g.fill();
    g.fillStyle = INK;
    for (const ox of [-26, 22]) {
      g.beginPath();
      g.arc(x + ox, y + 6, 6, Math.PI, 0);
      g.lineTo(x + ox + 6, y + 16);
      g.lineTo(x + ox - 6, y + 16);
      g.fill();
    }
  },
  cavern: (g, x, y) => {
    // a cave mouth with teeth of rock, a rope hanging into it
    g.beginPath();
    g.moveTo(x - 32, y + 16);
    g.quadraticCurveTo(x - 30, y - 30, x, y - 28);
    g.quadraticCurveTo(x + 30, y - 30, x + 32, y + 16);
    g.closePath();
    g.fill();
    g.fillStyle = PAPER;
    g.beginPath();
    g.moveTo(x - 18, y + 16);
    g.quadraticCurveTo(x - 16, y - 14, x, y - 14);
    g.quadraticCurveTo(x + 16, y - 14, x + 18, y + 16);
    g.closePath();
    g.fill();
    g.fillStyle = INK;
    for (const ox of [-10, -2, 7]) {
      g.beginPath();
      g.moveTo(x + ox - 3, y - 14);
      g.lineTo(x + ox + 3, y - 14);
      g.lineTo(x + ox, y - 4 + (ox % 2) * 2);
      g.fill();
    }
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x + 12, y - 14);
    g.lineTo(x + 12, y + 12);
    g.stroke();
  },
  sunken: (g, x, y) => {
    // roofs half under the waves
    for (const [ox, w, h] of [
      [-14, 14, 22],
      [12, 12, 16],
    ]) {
      g.beginPath();
      g.moveTo(x + ox - w, y + 6);
      g.lineTo(x + ox - w, y - h + 10);
      g.lineTo(x + ox, y - h - 4);
      g.lineTo(x + ox + w, y - h + 10);
      g.lineTo(x + ox + w, y + 6);
      g.closePath();
      g.fill();
    }
    g.lineWidth = 3;
    for (let k = 0; k < 2; k++) wave(g, x, y + 6 + k * 9, 32, 0.3, 3);
  },
  ruin: (g, x, y) => {
    // a broken colonnade: three columns, one snapped, a fallen drum
    g.fillRect(x - 32, y + 12, 64, 5);
    for (const [ox, h] of [
      [-22, 36],
      [0, 20],
      [22, 36],
    ]) {
      g.fillRect(x + ox - 4, y + 12 - h, 8, h);
      if (h > 30) g.fillRect(x + ox - 7, y + 12 - h - 4, 14, 4);
    }
    g.fillRect(x - 28, y - 28, 56, 5);
    g.beginPath();
    g.ellipse(x + 9, y + 9, 6, 3, 0.3, 0, Math.PI * 2);
    g.fill();
  },
  // the vale's open air has a map of its own (render/vale): no chapter lies there
  village: () => {},
  forest: () => {},
  peaks: () => {},
  streets: () => {},
  // a mooring post and the tide at its foot
  shore: (g, x, y) => {
    g.fillRect(x - 5, y - 30, 10, 34);
    g.fillRect(x - 9, y - 34, 18, 6);
    g.lineWidth = 3;
    for (let k = 0; k < 2; k++) wave(g, x, y + 6 + k * 9, 30, 0.28, 3.5);
  },
  // black teeth of rock in the sea
  skerries: (g, x, y) => {
    for (const [ox, w, h] of [[-19, 10, 24], [3, 13, 38], [22, 8, 18]]) shape(g, [[x + ox - w, y + 6], [x + ox - w * 0.3, y + 6 - h], [x + ox + w * 0.4, y + 10 - h], [x + ox + w, y + 6]]);
    g.lineWidth = 3;
    wave(g, x, y + 14, 32, 0.28, 3);
  },
  // a dune's back, dark on its lee side, and the sun
  dunes: (g, x, y) => {
    g.beginPath();
    g.moveTo(x - 34, y + 16);
    g.quadraticCurveTo(x - 10, y - 24, x + 6, y - 14);
    g.quadraticCurveTo(x - 6, y + 2, x + 34, y + 16);
    g.closePath();
    g.fill();
    g.beginPath();
    g.arc(x + 20, y - 24, 7, 0, Math.PI * 2);
    g.fill();
  },
  // two red walls and the way between them
  canyon: (g, x, y) => {
    shape(g, [[x - 32, y + 16], [x - 32, y - 22], [x - 10, y - 28], [x - 12, y - 6], [x - 5, y + 16]]);
    shape(g, [[x + 32, y + 16], [x + 32, y - 28], [x + 8, y - 22], [x + 12, y], [x + 5, y + 16]]);
  },
  // two firs in the snow
  tundra: (g, x, y) => {
    for (const [ox, s] of [[-11, 1], [15, 0.75]])
      for (let k = 0; k < 3; k++) shape(g, [[x + ox, y + 14 - (22 + k * 10) * s], [x + ox - (17 - k * 4) * s, y + 14 - k * 11 * s], [x + ox + (17 - k * 4) * s, y + 14 - k * 11 * s]]);
  },
  // splinters of ice
  glacier: (g, x, y) => {
    for (const [ox, h, lean] of [[-20, 24, -7], [0, 42, 3], [19, 28, 9]]) shape(g, [[x + ox - 8, y + 16], [x + ox + lean - 3, y + 16 - h * 0.8], [x + ox + lean, y + 16 - h], [x + ox + 8, y + 16]]);
  },
  // one tree as wide as a house
  greendeep: (g, x, y) => {
    g.beginPath();
    g.ellipse(x, y - 16, 30, 17, 0, 0, Math.PI * 2);
    g.fill();
    shape(g, [[x - 6, y - 6], [x + 6, y - 6], [x + 7, y + 6], [x + 18, y + 17], [x, y + 12], [x - 18, y + 17], [x - 7, y + 6]]);
  },
  // reeds in still water
  mire: (g, x, y) => {
    g.lineWidth = 3;
    for (const [ox, h] of [[-16, 26], [-6, 38], [5, 30], [15, 22]]) {
      g.beginPath();
      g.moveTo(x + ox, y + 8);
      g.lineTo(x + ox + 2, y + 8 - h);
      g.stroke();
      g.fillRect(x + ox - 1.5, y + 2 - h, 7, 11);
    }
    wave(g, x, y + 13, 30, 0.2, 2.5);
  },
};

/** A filled shape through these points. */
function shape(g: Ctx2D, points: ReadonlyArray<readonly [number, number]>) {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fill();
}
