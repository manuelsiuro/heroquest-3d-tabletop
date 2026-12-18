// The walls' camera cutaway: walls between the camera and what it looks at sink to a stub, in
// the vertex shader (every wall piece carries `aCenter`), with the same cut computed on the CPU
// for things standing in or on the walls (doors, torches, decor).

import * as THREE from 'three';
import { WALL_HEIGHT } from '../types';

export interface CutawayUniforms {
  uCam: { value: THREE.Vector2 };
  uTarget: { value: THREE.Vector2 };
  uAmount: { value: number };
}

/** The shader's cut factor, on the CPU (keep the two in step). */
export function cutFactor(u: CutawayUniforms, x: number, z: number): number {
  let tx = u.uCam.value.x - u.uTarget.value.x;
  let tz = u.uCam.value.y - u.uTarget.value.y;
  const len = Math.hypot(tx, tz) || 1;
  tx /= len;
  tz /= len;
  const rx = x - u.uTarget.value.x;
  const rz = z - u.uTarget.value.y;
  const ahead = rx * tx + rz * tz;
  const side = Math.abs(-rx * tz + rz * tx);
  const ss = THREE.MathUtils.smoothstep;
  return ss(ahead, 0.05, 0.6) * (1 - ss(side, 6, 10)) * u.uAmount.value;
}

/** Where a lowered wall stands. */
export const CUT_HEIGHT = 0.24;
/** Vertices above this sink with the wall; the base course below stays. */
const CUT_SPLIT = 0.18;

/** `aCenter` = (wall centre x, wall centre z, how far the piece sinks when cut). */
export function tagCenter(g: THREE.BufferGeometry, cx: number, cz: number, drop: number) {
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    a[i * 3] = cx;
    a[i * 3 + 1] = cz;
    a[i * 3 + 2] = drop;
  }
  g.setAttribute('aCenter', new THREE.BufferAttribute(a, 3));
}

/** mergeGeometries needs the same attribute set on every piece. */
export function stripForMerge(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const keep = ['position', 'normal', 'uv', 'aCenter'];
  for (const name of Object.keys(g.attributes)) if (!keep.includes(name)) g.deleteAttribute(name);
  return g.index ? g.toNonIndexed() : g;
}

/**
 * Walls between the camera and the target sink to knee height, smoothly. The wall is
 * cut, not squashed: the upper vertices of each piece move down by the piece's drop
 * (so caps and post tops ride down whole and sit on the stub), and the texture moves
 * with them so its bricks keep their size. All wall materials share one set of uniforms.
 */
export function cutaway<M extends THREE.Material>(m: M, shared?: CutawayUniforms): M {
  const u: CutawayUniforms = shared ?? {
    uCam: { value: new THREE.Vector2() },
    uTarget: { value: new THREE.Vector2() },
    uAmount: { value: 1 },
  };
  m.userData.cutaway = u;
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (shader, renderer) => {
    prev?.call(m, shader, renderer);
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec3 aCenter;
uniform vec2 uCam;
uniform vec2 uTarget;
uniform float uAmount;`
      )
      .replace(
        '#include <uv_vertex>',
        `float cutDrop = 0.0;
{
  vec2 toCam = normalize(uCam - uTarget);
  vec2 rel = aCenter.xy - uTarget;
  float ahead = dot(rel, toCam);
  float side = abs(dot(rel, vec2(-toCam.y, toCam.x)));
  float cut = smoothstep(0.05, 0.6, ahead) * (1.0 - smoothstep(6.0, 10.0, side)) * uAmount;
  cutDrop = cut * aCenter.z * step(${CUT_SPLIT.toFixed(2)}, position.y);
}
vec2 cutUv = vec2(uv.x, uv.y - cutDrop / ${WALL_HEIGHT.toFixed(3)});
#define uv cutUv
#include <uv_vertex>
#undef uv`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
transformed.y -= cutDrop;`
      );
  };
  // keep in step with cutFactor()
  // the patch is the same for every material and uniforms are bound per material,
  // so one program per base material type is enough
  m.customProgramCacheKey = () => 'cutaway2';
  return m;
}
