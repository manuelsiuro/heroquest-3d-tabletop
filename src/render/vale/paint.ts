// The painted ground of a land's map: its recipe's colours laid soft over each other, a fleck of brush
// here and there, its roads, and the trodden earth where people meet. (Bare rock, snow and the like go
// by slope and height: the recipe's skin, in ground.ts.)

import * as THREE from 'three';
import { rng, vnoise } from '../../lib/math';
import { canvasTexture, makeCanvas } from '../canvas';
import { mix, type Land, type Pt } from './land';

/** The ground's colours alone, small and soft. */
function groundTones(land: Land): HTMLCanvasElement {
  const S = 6;
  const { sheet, recipe: { tones } } = land;
  const [low, lg] = makeCanvas(sheet.w * S, sheet.h * S);
  const img = lg.createImageData(low.width, low.height);
  const hex = (s: string) => new THREE.Color(s).convertLinearToSRGB().toArray().map((v) => v * 255);
  const base = hex(tones.base);
  const over = tones.over.map(([color, much]) => [hex(color), much] as const);
  const c = [0, 0, 0];
  for (let j = 0; j < low.height; j++)
    for (let i = 0; i < low.width; i++) {
      const [x, y] = [(i + 0.5) / S, (j + 0.5) / S];
      const n = vnoise(x * 0.7, y * 0.7, 31);
      c.splice(0, 3, ...base);
      for (const [color, much] of over) {
        const t = much(land, x, y, n);
        if (t > 0) for (let k = 0; k < 3; k++) c[k] = mix(c[k], color[k], t);
      }
      const k = (j * low.width + i) * 4;
      const tone = 0.9 + n * 0.2;
      for (let q = 0; q < 3; q++) img.data[k + q] = c[q] * tone;
      img.data[k + 3] = 255;
    }
  lg.putImageData(img, 0, 0);
  return low;
}

/** A line of points as one stroke. */
export function stroke(g: CanvasRenderingContext2D, line: readonly Pt[], wide: number, style: string) {
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = style;
  g.lineWidth = wide;
  g.beginPath();
  line.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
}

/** Its roads, where they run on dry ground. A footpath is only trodden earth; a road for some hours only is the recipe's to paint. */
function paintRoads(g: CanvasRenderingContext2D, land: Land) {
  const { edge, bed, worn } = land.recipe.roads;
  for (const [width, style] of [[0.95, edge], [0.62, bed], [0.26, worn]] as const)
    for (const [track, line] of land.roads) {
      if (track.open) continue;
      g.globalAlpha = track.path && style === edge ? 0.55 : 1;
      for (const dry of dryRuns(land, line)) stroke(g, dry, width * (track.path ? 0.5 : 1), style);
    }
  g.globalAlpha = 1;
}

/** The parts of a road that run on ground: no tide covers them, no bridge carries them. */
export function dryRuns(land: Land, line: readonly Pt[]): Pt[][] {
  const runs: Pt[][] = [[]];
  for (const p of line) {
    if (land.wet(...p) < 0 && land.span(...p) === undefined) runs[runs.length - 1].push(p);
    else if (runs[runs.length - 1].length) runs.push([]);
  }
  return runs.filter((x) => x.length > 1);
}

/** The sheet's painted ground. */
export function paintLand(land: Land, detail: 1 | 2): THREE.CanvasTexture {
  const { sheet: { w, h }, recipe } = land;
  const P = 10 * detail;
  const [cv, g] = makeCanvas(w * P, h * P);
  g.imageSmoothingQuality = 'high';
  g.drawImage(groundTones(land), 0, 0, cv.width, cv.height);
  g.scale(P, P);
  const r = rng(77);
  // a fleck of brush here and there keeps the ground from looking airbrushed
  for (let n = 0; n < 12000; n++) {
    g.fillStyle = r() < 0.5 ? 'rgba(30,26,12,0.07)' : 'rgba(255,244,200,0.05)';
    g.beginPath();
    g.ellipse(r() * w, r() * h, 0.06 + r() * 0.3, 0.05 + r() * 0.12, r() * 3, 0, 6.3);
    g.fill();
  }
  recipe.paintUnder?.(g, land, r);
  paintRoads(g, land);
  recipe.paintOver?.(g, land, r);
  // trodden earth where people live and meet
  for (const { x, y, village } of Object.values(recipe.places)) {
    if (recipe.untrodden?.(x, y) || land.wet(x, y) > 0) continue;
    const rad = village ? 3.4 : 1.7;
    const grad = g.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, `rgba(${recipe.roads.trodden},0.9)`);
    grad.addColorStop(1, `rgba(${recipe.roads.trodden},0)`);
    g.fillStyle = grad;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  return canvasTexture(cv, { anisotropy: 8 });
}
