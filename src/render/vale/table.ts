// The vale's land itself, a carved and painted sheet with its water, in its frame on the wooden table.

import * as THREE from 'three';
import { mergePlain } from '../geometry';
import { woodMaterial } from '../materials';
import type { Quality } from '../types';
import { landMaterial, soundings, waterMaterial } from './ground';
import type { Skylight } from './hours';
import { lakeMesh, landMeshes, paintLand, riverMesh, SHEET, UNIT, type Land } from './land';
import { meshAdder, type Own } from './stage';
import { cutLand } from './woods';

/** How far below the land's zero its cut edge reaches. */
const FOOT = -0.75;

export function layTable(scene: THREE.Scene, land: Land, quality: Quality, light: Skylight, veil: THREE.Texture, own: Own) {
  const mesh = meshAdder(scene, own);
  const { top, edge } = landMeshes(land, FOOT);
  const skin = own(landMaterial(own(paintLand(land, quality === 'high' ? 2 : 1)), light, veil));
  for (const piece of cutLand(top, 4, 2)) mesh(piece, skin, true);
  mesh(edge, own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })));
  const depth = own(soundings(land));
  mesh(riverMesh(land), own(waterMaterial(light, depth, '#24535e', '#5d8a80', 0.9)));
  mesh(lakeMesh(land), own(waterMaterial(light, depth, '#173c46', '#4f7a70', 0)));
  const [W, H] = [SHEET.w * UNIT, SHEET.h * UNIT];
  const wood = woodMaterial('dark');
  const planks = mesh(new THREE.PlaneGeometry(80, 60).rotateX(-Math.PI / 2).translate(0, FOOT - 0.16, 0), wood);
  const uv = planks.geometry.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 14, uv.getY(i) * 12);
  const beam = (w: number, d: number, x: number, z: number) => new THREE.BoxGeometry(w, 0.34, d).translate(x, FOOT + 0.01, z);
  mesh(mergePlain([beam(W + 0.7, 0.35, 0, H / 2 + 0.17), beam(W + 0.7, 0.35, 0, -H / 2 - 0.17), beam(0.35, H, W / 2 + 0.17, 0), beam(0.35, H, -W / 2 - 0.17, 0)]), woodMaterial('red'), true);
}
