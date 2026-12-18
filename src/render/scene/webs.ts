// A gloom weaver's web on a hero (the Deep Vaults): strands wound round the legs and a sheet of
// web on the ground, shown while the hero is held. One texture and material for every web.

import * as THREE from 'three';
import { canvasTexture, makeCanvas } from '../canvas';
import { rng } from '../../lib/math';

/** The height of a figure's plinth (the figures stand on it). */
const PLINTH = 0.06;

let mat: THREE.MeshBasicMaterial | null = null;

/** Pale strands on a clear canvas: spokes from the middle and rings across them, a little uneven. */
function webMaterial(): THREE.MeshBasicMaterial {
  if (mat) return mat;
  const [c, g] = makeCanvas(256);
  const r = rng(77);
  g.strokeStyle = 'rgba(240,236,228,0.95)';
  g.lineCap = 'round';
  const spokes = 11;
  const ends: Array<[number, number]> = [];
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2 + (r() - 0.5) * 0.3;
    ends.push([Math.cos(a), Math.sin(a)]);
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(128, 128);
    g.lineTo(128 + Math.cos(a) * 126, 128 + Math.sin(a) * 126);
    g.stroke();
  }
  for (let ring = 1; ring <= 6; ring++) {
    g.lineWidth = 3.5;
    g.beginPath();
    ends.forEach(([x, y], i) => {
      const k = ring * 19 + (r() - 0.5) * 6;
      if (i === 0) g.moveTo(128 + x * k, 128 + y * k);
      else g.lineTo(128 + x * k, 128 + y * k);
    });
    g.closePath();
    g.stroke();
  }
  mat = new THREE.MeshBasicMaterial({ map: canvasTexture(c), transparent: true, alphaTest: 0.08, depthWrite: false, side: THREE.DoubleSide, color: 0xd8d4cc });
  return mat;
}

/** The web round a figure `height` tall: a cocoon of strands to the knees and a sheet on the floor. */
export function webMesh(height: number): THREE.Group {
  const g = new THREE.Group();
  const m = webMaterial();
  // on the plinth's top (blender/lib/figure.py PLINTH), spilling a little past its rim
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2), m);
  sheet.position.y = PLINTH + 0.006;
  sheet.renderOrder = 1;
  const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, height * 0.42, 14, 1, true), m);
  wrap.position.y = PLINTH + height * 0.21;
  g.add(sheet, wrap);
  return g;
}

/** Frees a web's geometries (the material is shared). */
export function disposeWeb(g: THREE.Group) {
  g.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
}

/** Frees the shared material and texture (with the World). */
export function disposeWebCache() {
  mat?.map?.dispose();
  mat?.dispose();
  mat = null;
}
