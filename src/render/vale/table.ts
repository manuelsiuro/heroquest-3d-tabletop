// The land itself, a carved and painted sheet with its water, in its frame on the wooden table.

import * as THREE from 'three';
import { mergePlain, plain } from '../geometry';
import { woodMaterial } from '../materials';
import type { Quality } from '../types';
import { landMaterial, soundings, waterMaterial } from './ground';
import type { Skylight } from './hours';
import { landMeshes, poolMesh, streamMesh, type Land } from './land';
import { paintLand } from './paint';
import { laySea } from './sea';
import type { Wonder } from './recipe';
import { meshAdder, type Own } from './stage';
import { cutLand } from './woods';

/** How far below the land's zero its cut edge reaches. */
export const FOOT = -0.75;

export function layTable(scene: THREE.Scene, land: Land, quality: Quality, light: Skylight, veil: THREE.Texture, own: Own): { sea: Wonder } {
  const mesh = meshAdder(scene, own);
  const { top, edge } = landMeshes(land, FOOT);
  const skin = own(landMaterial(land, own(paintLand(land, quality === 'high' ? 2 : 1)), light, veil));
  for (const piece of cutLand(land, top, 4, 2)) mesh(piece, skin, true);
  mesh(edge, own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })));
  const depth = own(soundings(land));
  const { streams = [], pools = [], table } = land.recipe;
  streams.forEach((s, i) => mesh(streamMesh(land, i), own(waterMaterial(land, light, depth, s.deep, s.shallow, s.flow))));
  // (pools of one colour are one draw)
  for (const look of new Set(pools.map((p) => `${p.deep} ${p.shallow}`))) {
    const [deep, shallow] = look.split(' ');
    const alike = pools.flatMap((p, i) => (p.deep === deep && p.shallow === shallow ? [plain(poolMesh(land, i))] : []));
    mesh(mergePlain(alike), own(waterMaterial(land, light, depth, deep, shallow, 0)));
  }
  const sea = laySea(land, light, mesh, own);
  const [W, H] = land.size;
  const wood = woodMaterial('dark');
  const planks = mesh(new THREE.PlaneGeometry(80, 60).rotateX(-Math.PI / 2).translate(0, FOOT - 0.16, 0), wood);
  const uv = planks.geometry.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 14, uv.getY(i) * 12);
  const beam = (w: number, d: number, x: number, z: number) => new THREE.BoxGeometry(w, 0.34, d).translate(x, FOOT + 0.01, z);
  mesh(mergePlain([beam(W + 0.7, 0.35, 0, H / 2 + 0.17), beam(W + 0.7, 0.35, 0, -H / 2 - 0.17), beam(0.35, H, W / 2 + 0.17, 0), beam(0.35, H, -W / 2 - 0.17, 0)]), woodMaterial(table.frame), true);
  return { sea };
}
