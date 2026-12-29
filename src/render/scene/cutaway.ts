// The walls' camera cutaway: walls between the camera and what it looks at sink to a stub, in
// the vertex shader (every wall piece carries `aCenter`), with the same cut computed on the CPU
// for things standing in or on the walls (doors, torches, decor). A delve floor's carved columns
// fade by the same cut instead of sinking (columnFade).

import * as THREE from 'three';
import { WALL_HEIGHT } from '../types';
import type { FogOfWar } from './fog';

export interface CutawayUniforms {
  uCam: { value: THREE.Vector2 };
  uTarget: { value: THREE.Vector2 };
  uAmount: { value: number };
}

export function createCutawayUniforms(): CutawayUniforms {
  return {
    uCam: { value: new THREE.Vector2() },
    uTarget: { value: new THREE.Vector2() },
    uAmount: { value: 1 },
  };
}

/** A hero further than this beyond what the view looks at has left the view: the walls stand. */
const HERO_REACH = 6;

/** How far beyond the point the view looks at the acting hero stands (0: nearer, or out of the view): the walls in front of them give way from there. */
export function behindTarget(camera: THREE.Vector3, target: THREE.Vector3, hero: THREE.Vector3): number {
  const dx = target.x - camera.x;
  const dz = target.z - camera.z;
  const len = Math.hypot(dx, dz) || 1;
  const beyond = ((hero.x - target.x) * dx + (hero.z - target.z) * dz) / len;
  return beyond > 0 && beyond < HERO_REACH ? beyond : 0;
}

/** Per frame: the walls between the camera and its target give way. */
export function aimCutaway(u: CutawayUniforms, camera: THREE.Camera, target: THREE.Vector3, enabled: boolean) {
  const dx = camera.position.x - target.x;
  const dy = camera.position.y - target.y;
  const dz = camera.position.z - target.z;
  // how steep the view is: top-down views need no cutaway
  const flat = Math.hypot(dx, dz) / Math.max(0.001, Math.sqrt(dx * dx + dy * dy + dz * dz));
  u.uCam.value.set(camera.position.x, camera.position.z);
  u.uTarget.value.set(target.x, target.z);
  u.uAmount.value = enabled ? THREE.MathUtils.smoothstep(flat, 0.25, 0.6) : 0;
}

/** The shader's cut factor, on the CPU (keep the two in step). */
export function cutFactor(u: CutawayUniforms, x: number, z: number): number {
  if (u.uAmount.value === 0) return 0;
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
export function stripForMerge(g: THREE.BufferGeometry, colored = false): THREE.BufferGeometry {
  const keep = ['position', 'normal', 'uv', 'aCenter', ...(colored ? ['color'] : [])];
  for (const name of Object.keys(g.attributes)) if (!keep.includes(name)) g.deleteAttribute(name);
  return g.index ? g.toNonIndexed() : g;
}

/** Adds a shader patch to a material: after any patch it already has, with the cut uniforms bound. */
function onCompile(m: THREE.Material, u: CutawayUniforms, patch: (shader: THREE.WebGLProgramParametersWithUniforms) => void) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (shader, renderer) => {
    prev?.call(m, shader, renderer);
    Object.assign(shader.uniforms, u);
    patch(shader);
  };
}

/** What the cut shaders declare: each piece's centre and drop, and the shared uniforms. */
const CUT_DECLS = `attribute vec3 aCenter;
uniform vec2 uCam;
uniform vec2 uTarget;
uniform float uAmount;`;

/** GLSL: how much a piece is in the way, into `out` (keep in step with cutFactor() on the CPU). */
const cutFactorGlsl = (out: string) => `  vec2 toCam = normalize(uCam - uTarget);
  vec2 rel = aCenter.xy - uTarget;
  float ahead = dot(rel, toCam);
  float side = abs(dot(rel, vec2(-toCam.y, toCam.x)));
  ${out} = smoothstep(0.05, 0.6, ahead) * (1.0 - smoothstep(6.0, 10.0, side)) * uAmount;`;

/**
 * Walls between the camera and the target sink to knee height, smoothly. The wall is
 * cut, not squashed: the upper vertices of each piece move down by the piece's drop
 * (so caps and post tops ride down whole and sit on the stub), and the texture moves
 * with them so its bricks keep their size. All wall materials share one set of uniforms.
 */
export function cutaway<M extends THREE.Material>(m: M, u: CutawayUniforms): M {
  m.userData.cutaway = u;
  onCompile(m, u, (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
${CUT_DECLS}`
      )
      .replace(
        '#include <uv_vertex>',
        `float cutDrop = 0.0;
{
${cutFactorGlsl('float cut')}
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
  });
  // the patch is the same for every material and uniforms are bound per material,
  // so one program per base material type is enough
  m.customProgramCacheKey = () => 'cutaway2';
  return m;
}

/** How much of a carved column in the way still shows (its opacity, fully faded). */
const COLUMN_FADE = 0.25;
/** Below this a column fragment is cut "too little" to fade: it stays in the solid pass. */
const FADE_FROM = 0.002;
/** How much its outline adds back (at the very edge). */
const RIM = 0.45;

/**
 * A carved column in the way fades instead of sinking (models/column.ts): it is drawn twice from
 * one merged geometry, with the walls' uniforms and their cut factor (by its `aCenter`, so the
 * whole column fades as one). The `solid` pass is opaque and leaves out what is fading; the
 * `ghost` pass is transparent, draws only that, at down to COLUMN_FADE, and writes no depth (it
 * hides neither the figures nor the columns behind it, whatever order the two are drawn in). The
 * base course, below the walls' split, stays solid in both. No per-frame work: two materials per
 * kind of stone, the fade is a varying. `near`: only close to what the view looks at (a house), and its `aCenter.z` tiles further.
 */
export function columnFade<M extends THREE.Material>(m: M, u: CutawayUniforms, pass: 'solid' | 'ghost', near = false): M {
  m.userData.cutaway = u;
  const ghost = pass === 'ghost';
  if (ghost) {
    m.transparent = true;
    m.depthWrite = false;
  }
  onCompile(m, u, (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
${CUT_DECLS}
varying float vColCut;
varying float vColY;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{
${near ? nearCutGlsl('vColCut', 'aCenter.xy', 'aCenter.z') : cutFactorGlsl('vColCut')}
  vColY = position.y;
}`
      );
    const fading = `(vColCut > ${FADE_FROM.toFixed(3)} && vColY > ${CUT_SPLIT.toFixed(2)})`;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vColCut;
varying float vColY;`
      )
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif (${ghost ? '!' : ''}${fading}) discard;`)
      .replace(
        '#include <opaque_fragment>',
        ghost
          ? `#include <opaque_fragment>
{
  // see-through, its outline a little stronger (where the surface turns away), so it still reads as a column
  float rim = 1.0 - abs(dot(geometryNormal, normalize(vViewPosition)));
  // (what towers over everything, a great trunk, is all but gone up there: several stand one behind the other)
  float tall = 1.0 - 0.65 * vColCut * smoothstep(3.0, 6.0, vColY);
  gl_FragColor.a *= tall * (mix(1.0, ${COLUMN_FADE.toFixed(2)}, vColCut) + vColCut * ${RIM.toFixed(2)} * rim * rim * rim);
}`
          : '#include <opaque_fragment>'
      );
  });
  // keep in step with cutFactor(); one program per base material type and pass
  m.customProgramCacheKey = () => `columnFade4:${pass}:${near}:${m.userData.skin ?? ''}`;
  return m;
}

/** GLSL: how much something standing at `at` hides what the view looks at; past a few tiles (`reach` more, and wider, for what is very tall) it hides nothing that matters. */
const nearCutGlsl = (out: string, at: string, reach = '0.0') => `  vec2 toCam = normalize(uCam - uTarget);
  vec2 rel = ${at} - uTarget;
  float ahead = dot(rel, toCam);
  float side = abs(dot(rel, vec2(-toCam.y, toCam.x)));
  ${out} = smoothstep(0.2, 1.2, ahead) * (1.0 - smoothstep(4.0 + ${reach}, 6.5 + ${reach}, ahead)) * (1.0 - smoothstep(4.0 + 0.4 * ${reach}, 6.5 + 0.4 * ${reach}, side)) * uAmount;`;

/** How low the land and its trees go in front of what the view looks at. */
const LOWERED = 0.34;

/**
 * The open-air boards' cutaway (outdoors.ts): in front of what the view looks at, the `land` (one mesh)
 * settles low and the plants (instanced, `plant`) shrink with the ground they stand on. Plants also
 * sway with `wind` (seconds). Both lie flat until their place is explored (`fog`), then rise.
 */
export function settle<M extends THREE.Material>(m: M, u: CutawayUniforms, what: 'land' | 'plant', wind: { value: number }, fog: Pick<FogOfWar, 'lookup'>): M {
  const plant = what === 'plant';
  onCompile(m, u, (shader) => {
    Object.assign(shader.uniforms, fog.lookup, { uWind: wind });
    const at = plant ? 'instanceMatrix[3].xz' : 'position.xz';
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nuniform vec2 uCam;\nuniform vec2 uTarget;\nuniform float uAmount;\nuniform float uWind;\nuniform sampler2D uFogTex;\nuniform vec2 uFogSize;`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{
  float cut;
${nearCutGlsl('cut', at)}
  float up = smoothstep(0.1, 0.9, texture2D(uFogTex, ${at} / uFogSize + 0.5).g);
  ${
    plant
      ? `transformed *= mix(1.0, ${LOWERED}, cut) * up;
  transformed.y -= instanceMatrix[3].y * ${(1 - LOWERED).toFixed(2)} * cut / length(instanceMatrix[1].xyz);
  float bend = position.y * position.y * 0.012;
  transformed.x += sin(uWind * 1.3 + instanceMatrix[3].x * 0.7) * bend;
  transformed.z += cos(uWind * 1.1 + instanceMatrix[3].z * 0.6) * bend;`
      : `transformed.y *= mix(1.0, ${LOWERED}, cut * step(0.05, position.y)) * up;`
  }
}`
      );
  });
  m.customProgramCacheKey = () => `settle2:${what}:${m.userData.skin ?? ''}`;
  return m;
}

/**
 * What stands tall on the ground beyond the floor (instanced: steles, dead trees, piers, stalagmites) shrinks
 * to a stump where it would hide what the view looks at.
 */
export function bow<M extends THREE.Material>(m: M, u: CutawayUniforms): M {
  const prevKey = m.customProgramCacheKey.bind(m);
  onCompile(m, u, (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec2 uCam;\nuniform vec2 uTarget;\nuniform float uAmount;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
#ifdef USE_INSTANCING
{
  float cut;
${nearCutGlsl('cut', 'instanceMatrix[3].xz')}
  transformed *= mix(1.0, ${LOWERED}, cut);
}
#endif`
      );
  });
  m.customProgramCacheKey = () => `bow1:${prevKey()}`;
  return m;
}

/** What stands taller than this can hide a figure behind it (a head comes to about 0.8): it gives way to the view. */
export const TALL = 0.75;
/** What stays solid of a tall piece in the way: enough to read what stands there. */
const TALL_SPLIT = 0.3;
/** How much of the rest still shows. */
const TALL_FADE = 0.22;

/**
 * Tall furniture (a throne's back, a pillar, a bookcase, a statue) in front of what the view looks at
 * fades above its foot: drawn as a fine sieve, so it needs no sorting, stays batched and costs no second
 * pass; its outline stays denser. Its shadow stays whole. For single and instanced meshes.
 */
export function tallFade<M extends THREE.Material>(m: M, u: CutawayUniforms): M {
  m.userData.cutaway = u;
  const prevKey = m.customProgramCacheKey.bind(m);
  onCompile(m, u, (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec2 uCam;\nuniform vec2 uTarget;\nuniform float uAmount;\nvarying float vTallCut;\nvarying float vTallY;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{
  mat4 tm = modelMatrix;
  #ifdef USE_INSTANCING
  tm = tm * instanceMatrix;
  #endif
${nearCutGlsl('vTallCut', 'tm[3].xz')}
  vTallY = (tm * vec4(position, 1.0)).y;
}`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vTallCut;\nvarying float vTallY;')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
if (vTallCut > 0.01) {
  float tRim = 1.0 - abs(dot(nonPerturbedNormal, normalize(vViewPosition)));
  float tKeep = mix(1.0, ${TALL_FADE.toFixed(2)} + 0.4 * tRim * tRim, vTallCut * smoothstep(${TALL_SPLIT.toFixed(2)}, ${(TALL_SPLIT + 0.15).toFixed(2)}, vTallY));
  if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > tKeep) discard;
}`
      );
  });
  m.customProgramCacheKey = () => `tallFade1:${prevKey()}`;
  return m;
}

const DOOR_CUT_DECLS = `uniform vec2 uCam;
uniform vec2 uTarget;
uniform float uAmount;
varying vec3 vDoorCutWorld;`;

/** Where a lowered door is cut: proud of the wall's stub, so a way out in the near wall still reads as a door. */
const DOOR_CUT_HEIGHT = 0.42;

/** GLSL: how far the door's wall is down (`dcCut`) and the height it is cut at (`dcClipY`); `top`: that height when the wall is down. */
const doorCutGlsl = (top: number) => `  vec2 dcToCam = normalize(uCam - uTarget);
  vec2 dcRel = vDoorCutWorld.xz - uTarget;
  float dcAhead = dot(dcRel, dcToCam);
  float dcSide = abs(dot(dcRel, vec2(-dcToCam.y, dcToCam.x)));
  float dcCut = smoothstep(0.05, 0.6, dcAhead) * (1.0 - smoothstep(6.0, 10.0, dcSide)) * uAmount;
  float dcClipY = mix(${(WALL_HEIGHT + 0.45).toFixed(3)}, ${top.toFixed(3)}, dcCut);`;

/** Nothing of the door shows above its cut. */
const doorCutClipGlsl = (top: number) => `{
${doorCutGlsl(top)}
  if (dcCut > 0.01 && vDoorCutWorld.y > dcClipY) discard;
}`;

/** Hands the fragment shader where each point of the door stands in the world. */
function doorCutVertex(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vDoorCutWorld;')
    .replace(
      '#include <project_vertex>',
      `#include <project_vertex>
{
  vec4 dcp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  dcp = instanceMatrix * dcp;
  #endif
  vDoorCutWorld = (modelMatrix * dcp).xyz;
}`
    );
}

/**
 * Fragment-shader clipping cutaway for doors, worked doors and portcullises: instead of squashing
 * the door with `scale.y`, fragments above the cutaway height are discarded cleanly. Works for
 * both standard meshes and `PropBatcher` instanced meshes. A door is cut a little higher than its
 * wall and its cut edge glows like lamplight on wood; a `secret` one is cut level with the wall, unlit,
 * and so gives nothing away.
 */
export function doorCutaway<M extends THREE.Material>(m: M, u: CutawayUniforms, secret = false): M {
  const top = secret ? CUT_HEIGHT : DOOR_CUT_HEIGHT;
  m.userData.cutaway = u;
  const prevKey = m.customProgramCacheKey?.bind(m);
  onCompile(m, u, (shader) => {
    doorCutVertex(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${DOOR_CUT_DECLS}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${doorCutClipGlsl(top)}`)
      .replace(
        '#include <opaque_fragment>',
        `#include <opaque_fragment>
{
${doorCutGlsl(top)}
  ${
    secret
      ? 'if (dcCut > 0.15 && vDoorCutWorld.y > dcClipY - 0.025) gl_FragColor.rgb *= 0.65;'
      : `gl_FragColor.rgb *= 1.0 + 0.6 * dcCut;
  gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.36, 0.17, 0.06), 0.8 * dcCut * smoothstep(dcClipY - 0.07, dcClipY - 0.01, vDoorCutWorld.y));`
  }
}`
      );
  });
  m.customProgramCacheKey = () => `doorCut2:${secret}:${prevKey ? prevKey() : ''}`;
  return m;
}

/** Matching depth material for door shadows so clipped doors stop casting full-height shadows. */
export function doorCutawayDepth(u: CutawayUniforms, secret = false): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.userData.cutaway = u;
  onCompile(m, u, (shader) => {
    doorCutVertex(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${DOOR_CUT_DECLS}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${doorCutClipGlsl(secret ? CUT_HEIGHT : DOOR_CUT_HEIGHT)}`);
  });
  m.customProgramCacheKey = () => `doorCutDepth2:${secret}`;
  return m;
}
