// Geometry helpers for building merged meshes out of three's primitives: make a piece mergeable,
// merge a list, a transform matrix, UV scaling. Imports only three (no state), so any render
// module can use it.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Geo = THREE.BufferGeometry;

/**
 * A copy of `g` ready for merging: non-indexed, position/normal/uv only (a missing uv is
 * zero-filled, a missing normal computed), no groups, transformed by `m`. Disposes `g`.
 */
export function plain(g: Geo, m?: THREE.Matrix4): Geo {
  const n = g.index ? g.toNonIndexed() : g.clone();
  g.dispose();
  for (const name of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(name)) n.deleteAttribute(name);
  if (!n.getAttribute('uv')) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.getAttribute('position').count * 2), 2));
  if (!n.getAttribute('normal')) n.computeVertexNormals();
  n.clearGroups();
  if (m) n.applyMatrix4(m);
  return n;
}

/** One geometry (no groups) out of `list`, which must share their attributes; the inputs are disposed. */
export function mergePlain(list: Geo[]): Geo {
  const out = mergeGeometries(list, false);
  if (!out) throw new Error('mergePlain: the geometries do not share their attributes');
  list.forEach((g) => g.dispose());
  return out;
}

/** A transform matrix: position, Euler XYZ rotation, uniform or per-axis scale. */
export function xform(pos: [number, number, number], rot: [number, number, number] = [0, 0, 0], scale: number | [number, number, number] = 1): THREE.Matrix4 {
  const s = typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(...scale);
  return new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), s);
}

/** Scales the uv attribute in place (texture repeats along u and v). */
export function scaleUv<G extends Geo>(g: G, su: number, sv = su): G {
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  uv.needsUpdate = true;
  return g;
}
