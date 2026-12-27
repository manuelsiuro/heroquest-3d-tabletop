// The effects' shaders and materials: rings, the glowing core, the ice dome, the veil, the ribbons and the ice.

import * as THREE from 'three';
import { OUTPUT_GLSL, VNOISE_GLSL } from '../glsl';
import { L } from './palette';

const RING_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const RING_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uAlpha, uR, uW, uTime, uStyle, uSeed;
varying vec2 vUv;
${VNOISE_GLSL}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float d = length(p);
  float ang = atan(p.y, p.x);
  float a = 0.0;
  vec3 col = uColor;
  int style = int(uStyle + 0.5);
  if (style == 0) {
    float x = (d - uR) / max(uW, 1e-3);
    a = exp(-x * x * 2.0) + smoothstep(uR, uR * 0.2, d) * 0.05;
  } else if (style == 1) {
    float n = vnoise(vec2(ang * 5.0 + uSeed, d * 7.0 - uTime * 4.0));
    float n2 = vnoise(vec2(ang * 13.0 - uSeed, d * 13.0 - uTime * 7.0));
    float x = (d - uR + (n - 0.5) * uW * 1.4) / max(uW, 1e-3);
    float ring = exp(-x * x * 1.4);
    float tongues = smoothstep(0.45, 1.0, n2) * smoothstep(uR + uW * 2.5, uR - uW, d) * step(uR - uW * 1.5, d);
    a = ring * (0.55 + 0.8 * n) + tongues * 0.7 + smoothstep(uR, 0.0, d) * 0.08;
    col = mix(uColor * vec3(1.0, 0.32, 0.1) * 0.55, uColor * 1.25, clamp(n * ring + n2 * 0.3, 0.0, 1.0));
  } else if (style == 2) {
    float rr = ang / 6.28318 + 0.5 + uTime * 0.05;
    float outer = exp(-pow((d - uR) / (uW * 0.22), 2.0));
    float inner = exp(-pow((d - uR * 0.8) / (uW * 0.18), 2.0));
    float band = step(uR * 0.8, d) * step(d, uR);
    float seg = floor(rr * 30.0);
    float lc = fract(rr * 30.0);
    float h = hash(vec2(seg, uSeed));
    float h2 = hash(vec2(seg + 7.0, uSeed));
    float rmid = uR * (0.84 + 0.12 * h2);
    float tick = step(abs(lc - 0.5), 0.06 + 0.05 * h) * step(0.3, h);
    float arc = step(abs(d - rmid), uW * 0.07) * step(abs(lc - 0.5), 0.36) * step(0.55, h2);
    float dotm = step(length(vec2((lc - 0.5) * 6.28318 * d / 30.0, d - uR * 0.9)), uW * 0.11) * step(h, 0.3);
    float glyph = band * clamp(tick + arc + dotm, 0.0, 1.0);
    float fill = smoothstep(uR * 0.8, 0.0, d) * 0.12;
    a = outer + inner * 0.8 + glyph * 0.95 + fill;
  } else if (style == 3) {
    float swirl = 0.5 + 0.5 * sin(ang * 3.0 + d * 14.0 / max(uR, 0.1) - uTime * 5.0);
    float disc = smoothstep(uR, uR * 0.72, d);
    float rim = exp(-pow((d - uR * 0.9) / max(uW * 0.6, 1e-3), 2.0));
    col = mix(vec3(0.006, 0.0, 0.014), uColor * 0.18, pow(swirl, 2.0) * smoothstep(0.1 * uR, uR, d)) + uColor * rim * 1.6;
    a = max(disc * (0.8 + 0.2 * swirl), rim);
  } else {
    a = exp(-pow(d / max(uR, 1e-3), 2.0) * 3.0);
  }
  a *= uAlpha * smoothstep(1.0, 0.94, d);
  if (a < 0.003) discard;
  gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
  ${OUTPUT_GLSL}
}
`;

const CORE_VERT = /* glsl */ `
varying vec3 vN; varying vec3 vV; varying vec3 vP;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  vP = position;
  gl_Position = projectionMatrix * mv;
}
`;
const CORE_FRAG = /* glsl */ `
uniform vec3 uColor, uCore;
uniform float uAlpha, uTime;
varying vec3 vN; varying vec3 vV; varying vec3 vP;
${VNOISE_GLSL}
void main() {
  float f = max(dot(normalize(vN), normalize(vV)), 0.0);
  float n = vnoise(vP.xy * 3.5 + vec2(uTime * 5.0, -uTime * 3.0)) * 0.6 + vnoise(vP.zy * 6.0 - uTime * 6.0) * 0.4;
  vec3 col = mix(uColor, uCore, pow(f, 2.5)) * (0.65 + 0.7 * n);
  float a = pow(f, 1.3) * uAlpha;
  gl_FragColor = vec4(col, a);
  ${OUTPUT_GLSL}
}
`;

const DOME_VERT = /* glsl */ `
varying vec3 vLocal; varying vec3 vView;
void main() {
  vLocal = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vView = mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;
const DOME_FRAG = /* glsl */ `
uniform vec3 uColor, uRim;
uniform float uAlpha, uTime, uSweep;
varying vec3 vLocal; varying vec3 vView;
${VNOISE_GLSL}
void main() {
  vec3 n = normalize(cross(dFdx(vView), dFdy(vView)));
  vec3 nl = normalize(cross(dFdx(vLocal), dFdy(vLocal)));
  vec3 v = normalize(-vView);
  float f = abs(dot(n, v));
  float rim = pow(1.0 - f, 2.2);
  float h = hash(floor(nl.xz * 23.0 + nl.y * 11.0));
  float glint = pow(max(0.0, sin(uTime * 3.0 + h * 40.0)), 18.0);
  float band = exp(-pow((vLocal.y - uSweep) * 6.0, 2.0));
  float foot = smoothstep(0.1, 0.0, vLocal.y);
  vec3 col = uColor * (0.3 + 0.5 * h) + uRim * (rim * 1.1 + band * 0.6 + glint * 1.4 + foot * 0.6);
  float a = (0.08 + 0.1 * h + rim * 0.5 + band * 0.22 + glint * 0.4 + foot * 0.3) * uAlpha;
  gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
  ${OUTPUT_GLSL}
}
`;

const VEIL_VERT = /* glsl */ `
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`;
const VEIL_FRAG = /* glsl */ `
uniform vec3 uColor, uColor2;
uniform float uAlpha, uTime, uSweep;
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
${VNOISE_GLSL}
void main() {
  float n1 = vnoise(vec2(vUv.x * 16.0, vUv.y * 2.5 - uTime * 1.2));
  float n2 = vnoise(vec2(vUv.x * 37.0 + 5.0, vUv.y * 5.0 - uTime * 2.4));
  float streams = pow(n1, 3.0) * 1.1 + pow(n2, 4.0) * 1.0;
  float vfade = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.4, vUv.y);
  float f = abs(dot(normalize(vN), normalize(vV)));
  float rim = pow(1.0 - f, 1.5);
  float sweep = exp(-pow((vUv.y - uSweep) * 7.0, 2.0));
  float a = (streams + rim * 0.3 + 0.05 + sweep * 0.5) * vfade * uAlpha;
  vec3 col = mix(uColor, uColor2, clamp(n2 * 1.3 + sweep * 0.5, 0.0, 1.0));
  gl_FragColor = vec4(col, a);
  ${OUTPUT_GLSL}
}
`;

const RIBBON_VERT = /* glsl */ `
attribute vec3 aUv; attribute vec4 aColor;
varying vec3 vUv; varying vec4 vColor;
void main() { vUv = aUv; vColor = aColor; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const RIBBON_FRAG = /* glsl */ `
varying vec3 vUv; varying vec4 vColor;
void main() {
  float y = vUv.y;
  float core = exp(-y * y * 40.0);
  float glow = exp(-y * y * 4.0) * (1.0 - smoothstep(0.85, 1.0, abs(y)));
  float k = mix(glow, glow * 0.35 + core * 2.5, vUv.z);
  float m = max(vColor.r, max(vColor.g, vColor.b));
  vec3 col = mix(vColor.rgb, vec3(m), core * vUv.z * 0.6) * k;
  if (vColor.a * k < 0.002) discard;
  gl_FragColor = vec4(col, vColor.a);
  ${OUTPUT_GLSL}
}
`;

/** A see-through material whose time is the system's clock (`uTime`, one object for all). */
const shaded = (
  vertexShader: string,
  fragmentShader: string,
  uTime: THREE.IUniform<number>,
  uniforms: Record<string, THREE.IUniform>,
  blending: THREE.Blending,
  side: THREE.Side = THREE.DoubleSide,
) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...uniforms, uTime }, transparent: true, depthWrite: false, blending, side });

const colour = (hex: string, k: number) => ({ value: new THREE.Vector3(...L(hex, k)) });

export const ringMaterial = (uTime: THREE.IUniform<number>, blending: THREE.Blending) =>
  shaded(
    RING_VERT,
    RING_FRAG,
    uTime,
    {
      uColor: { value: new THREE.Vector3(1, 1, 1) },
      uAlpha: { value: 1 },
      uR: { value: 0.5 },
      uW: { value: 0.1 },
      uStyle: { value: 0 },
      uSeed: { value: 0 },
    },
    blending,
  );

export const coreMaterial = (uTime: THREE.IUniform<number>) =>
  shaded(
    CORE_VERT,
    CORE_FRAG,
    uTime,
    { uColor: { value: new THREE.Vector3() }, uCore: { value: new THREE.Vector3() }, uAlpha: { value: 1 } },
    THREE.AdditiveBlending,
    THREE.FrontSide,
  );

export const domeMaterial = (uTime: THREE.IUniform<number>) =>
  shaded(
    DOME_VERT,
    DOME_FRAG,
    uTime,
    { uColor: colour('#6fa8e8', 0.5), uRim: colour('#bfe0ff', 1.15), uAlpha: { value: 1 }, uSweep: { value: 0 } },
    THREE.NormalBlending,
  );

export const veilMaterial = (uTime: THREE.IUniform<number>) =>
  shaded(
    VEIL_VERT,
    VEIL_FRAG,
    uTime,
    { uColor: colour('#5fcf5a', 0.55), uColor2: colour('#e6f29a', 0.9), uAlpha: { value: 1 }, uSweep: { value: 0 } },
    THREE.AdditiveBlending,
  );

export const ribbonMaterial = () =>
  new THREE.ShaderMaterial({
    vertexShader: RIBBON_VERT,
    fragmentShader: RIBBON_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

/** Clear ice with a bright rim. */
export function iceMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    color: '#cfeaff',
    roughness: 0.08,
    metalness: 0.1,
    emissive: '#2f6fd0',
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0.82,
    flatShading: true,
  });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      totalEmissiveRadiance += vec3(0.55, 0.85, 1.0) * 3.2 * pow(1.0 - saturate(abs(dot(normal, normalize(vViewPosition)))), 3.0);`,
    );
  };
  m.customProgramCacheKey = () => 'fx-ice-rim';
  return m;
}
