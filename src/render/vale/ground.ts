// The skins of a land's map: its ground (bare rock, snow or ripples go by the slope and the height of
// each facet, as the land's recipe says; clouds shade it; what is unknown lies in their shadow) and its
// streams and pools (deep and shallow, a moving shimmer, foam along the shore). The sea has its own (sea.ts).

import * as THREE from 'three';
import { VNOISE_GLSL } from '../glsl';
import type { Skylight } from './hours';
import type { Land } from './land';

/** World x, z to the sheet's own 0..1. */
export const onSheet = ({ size: [w, h] }: Land) => /* glsl */ `vec2 onSheet(vec2 w) { return w / vec2(${w.toFixed(2)}, ${h.toFixed(2)}) + 0.5; }`;

/** Adds the shared uniforms and some code to a standard material. */
export function extend<M extends THREE.MeshStandardMaterial>(m: M, land: Land, uniforms: Record<string, THREE.IUniform>, head: string, vertex: string, edits: Array<[string, string]>): M {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = `varying vec3 vAt;\n${head}\n${s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.0)).xyz;\n${vertex}`)}`;
    s.fragmentShader = `varying vec3 vAt;\n${VNOISE_GLSL}${onSheet(land)}\n${head.replace(/^attribute.*$/gm, '')}\n${s.fragmentShader}`;
    for (const [chunk, code] of edits) s.fragmentShader = s.fragmentShader.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`);
  };
  // (three tells programs apart by the text of the function above, which is the same for all of these)
  m.customProgramCacheKey = () => vertex + head + edits.join();
  return m;
}

/**
 * The ground. The recipe's skin works on `diffuseColor.rgb` (painted: paint.ts) by
 * `vNature` (its `nature` there), `up` (how level it is), `n` (a grain, 0..1) and `at` (the spot, turned
 * a little so that no pattern runs along the sheet). `veil`: how thick the cloud lies over each spot (clouds.ts).
 */
export function landMaterial(land: Land, map: THREE.Texture, u: Skylight, veil: THREE.Texture): THREE.MeshStandardMaterial {
  const { skin, shine } = land.recipe;
  return extend(
    new THREE.MeshStandardMaterial({ map, roughness: 0.96, flatShading: true }),
    land,
    { uVeil: { value: veil }, uTime: u.uTime, uShade: u.uShade, uSnow: u.uSnow, uRain: u.uRain, uGlow: u.uGlow, uNight: u.uNight, uSea: u.uSea, uMood: u.uMood, uSunCol: u.uSunCol, uSkyCol: u.uSkyCol },
    'attribute vec2 nature;\nvarying vec2 vNature;\nvarying float vRise;\nvarying vec3 vSwell;\nuniform sampler2D uVeil;\nuniform float uTime, uShade, uSnow, uRain, uGlow, uNight, uSea;\nuniform vec2 uMood;\nuniform vec3 uSunCol, uSkyCol;\nfloat gHid;',
    'vNature = nature;\nvRise = normal.y;\nvSwell = normalMatrix * normal;',
    [
      [
        'normal_fragment_maps',
        /* glsl */ `
      {
        // grass, sand and snow lie smooth (a low sun would draw the grid's teeth on every slope), rock is broken
        normal = normalize(mix(normalize(vSwell), normal, smoothstep(0.25, 0.6, vNature.x)));
        // half the facet's own slope, half the hill's
        float up = mix(vRise, (vec4(normal, 0.0) * viewMatrix).y, 0.35);
        vec2 at = mat2(0.8, 0.6, -0.6, 0.8) * vAt.xz;
        float n = vnoise(at * 4.0) * 0.6 + vnoise(at.yx * 11.0 + 3.0) * 0.4;
        ${skin}
        diffuseColor.rgb *= 1.0 - uRain * 0.22;
        float passing = smoothstep(0.52, 0.74, vnoise(vAt.xz * 0.42 + vec2(uTime * 0.035, uTime * 0.012)) * 0.7 + vnoise(vAt.xz * 1.1 + uTime * 0.03) * 0.3);
        gHid = 1.0 - 0.72 * smoothstep(0.05, 0.75, texture2D(uVeil, onSheet(vAt.xz)).r);
        diffuseColor.rgb *= (1.0 - uShade * passing) * gHid;
      }`,
      ],
      ...(shine ? [['emissivemap_fragment', shine] as [string, string]] : []),
    ],
  );
}

/** The water's depth over the sheet, as a texture: 0 at the shore, 1 at 0.12 and deeper. */
export function soundings(land: Land): THREE.DataTexture {
  const [w, h] = land.grid;
  const data = new Uint8Array(w * h);
  land.depth.forEach((d, i) => (data[i] = Math.max(0, Math.min(255, 40 + (d / 0.12) * 215))));
  const t = new THREE.DataTexture(data, w, h, THREE.RedFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

/** `flow`: tiles a second along the mesh's own uv (a river's); still water moves on its spot. */
export function waterMaterial(land: Land, u: Skylight, depth: THREE.Texture, deep: string, shallow: string, flow: number): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0, side: THREE.DoubleSide });
  m.defines = { ...m.defines, USE_UV: '' };
  return extend(
    m,
    land,
    { uDepth: { value: depth }, uTime: u.uTime, uRain: u.uRain, uSunCol: u.uSunCol, uSkyCol: u.uSkyCol, uDeep: { value: new THREE.Color(deep) }, uShallow: { value: new THREE.Color(shallow) }, uFlow: { value: flow } },
    'uniform sampler2D uDepth;\nuniform float uTime, uRain, uFlow;\nuniform vec3 uDeep, uShallow, uSunCol, uSkyCol;\nvarying float vFall;',
    'vFall = 1.0 - abs(normal.y);',
    [
      ['color_fragment', /* glsl */ `
      vec2 at = vAt.xz * 5.0;
      vec2 run = uFlow > 0.0 ? vec2(vUv.x * 1.6, vUv.y - uTime * uFlow) : at;
      float w1 = vnoise(run * vec2(2.2, uFlow > 0.0 ? 1.3 : 5.0) + uTime * vec2(0.12, 0.2));
      float w2 = vnoise(run * vec2(4.6, uFlow > 0.0 ? 2.8 : 11.0) - uTime * vec2(0.23, 0.1) + 7.0);
      float deepness = (texture2D(uDepth, onSheet(vAt.xz)).r * 255.0 - 40.0) / 215.0;
      diffuseColor.rgb = mix(uShallow, uDeep, smoothstep(0.05, 1.0, deepness + (w1 - 0.5) * 0.15));
      // the sky on its ripples, the sun in their crests
      float w3 = vnoise(run * 13.0 + uTime * vec2(-0.5, 0.35));
      float crest = smoothstep(0.5, 0.95, w1 * 0.4 + w2 * 0.35 + w3 * 0.25);
      // foam: a broken line that comes and goes along the shore
      float edge = deepness + (vnoise(at * 1.7) - 0.5) * 0.12;
      float lap = 0.10 + 0.05 * sin(uTime * 0.9 + vnoise(at * 0.5) * 9.0);
      float foam = smoothstep(lap + 0.08, lap, edge) * smoothstep(0.02, 0.07, edge + 0.04) * smoothstep(0.36, 0.7, vnoise(at * 5.0 + uTime * 0.15));
      foam = max(foam, uFlow * 0.8 * smoothstep(0.62, 0.9, w2) * smoothstep(0.6, 0.1, deepness));
      // where it falls it is all foam, in streaks
      foam = max(foam, smoothstep(0.12, 0.45, vFall) * (0.55 + 0.45 * vnoise(vec2(vUv.x * 9.0, (vUv.y - uTime * 1.6) * 1.4))) * 2.2);`],
      ['emissivemap_fragment', /* glsl */ `
      totalEmissiveRadiance += uSkyCol * (0.05 + 0.10 * w1 + 0.13 * crest) + uSunCol * pow(crest, 2.0) * 0.3 * (1.0 - uRain);
      totalEmissiveRadiance += (uSkyCol + uSunCol) * foam * 0.32;
      if (uRain > 0.01) {
        // rings where the drops fall
        vec2 cell = floor(at * 2.2);
        float beat = fract(uTime * 1.3 + hash(cell) * 7.0);
        float ring = abs(length(fract(at * 2.2) - 0.5) - beat * 0.45);
        totalEmissiveRadiance += uSkyCol * uRain * 0.5 * smoothstep(0.07, 0.0, ring) * (1.0 - beat);
      }`],
    ],
  );
}
