// The menu scene's air: embers and ash drifting, and low fog over the flagstones. All shaders,
// timed by the scene's clock.
import * as THREE from 'three';
import { OUTPUT_GLSL } from './glsl';
import { rng } from '../lib/math';
import { byTier } from './fx/tiers';
import { NOISE, type TitleKit } from './titleKit';

/** Points drifting in a box: embers up, ash down. */
export interface Drift {
  kind: 'ember' | 'ash';
  /** On medium quality. */
  count: number;
  min: THREE.Vector3;
  size: THREE.Vector3;
  speed: number;
  /** A point's size in the world. */
  pt: number;
  seed: number;
}

/** Adds each of them; `scaleU` is the size of one unit in pixels, one unit away (set with the view). */
export function addDrift(kit: TitleKit, scaleU: { value: number }, drifts: Drift[]) {
  const { scene, own, q } = kit;
  for (const { kind, count, min, size, speed, pt, seed } of drifts) {
    const ash = kind === 'ash';
    const n = Math.round(count * byTier(q, { low: 0.35, medium: 1, high: 1.6 }));
    const rand = rng(seed);
    const g = own(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, rand), 3));
    g.setAttribute('aRand', new THREE.BufferAttribute(Float32Array.from({ length: n * 4 }, rand), 4));
    const p = new THREE.Points(g, particleMaterial(kit, scaleU, ash, min, size, speed, pt));
    p.frustumCulled = false;
    p.renderOrder = ash ? 4 : 7;
    scene.add(p);
  }
}

/** Points drifting in a box, up as embers or down as `ash`. */
function particleMaterial({ own, timeU }: TitleKit, scaleU: { value: number }, ash: boolean, boxMin: THREE.Vector3, boxSize: THREE.Vector3, speed: number, size: number) {
  return own(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: timeU,
        uScale: scaleU,
        uMin: { value: boxMin },
        uSize: { value: boxSize },
        uSpeed: { value: speed },
        uPt: { value: size },
      },
      vertexShader: /* glsl */ `
          attribute vec4 aRand;
          uniform float uTime;
          uniform float uScale;
          uniform vec3 uMin;
          uniform vec3 uSize;
          uniform float uSpeed;
          uniform float uPt;
          varying float vAlpha;
          varying float vHeat;
          void main() {
            float t = uTime * uSpeed * mix(0.5, 1.4, aRand.y);
            vec3 p = position;
            ${ash ? 'p.y = fract(p.y - t / uSize.y);' : 'p.y = fract(p.y + t / uSize.y);'}
            float sway = uTime * (0.4 + aRand.z * 0.8) + aRand.w * 6.2831;
            p.x = fract(p.x + ${ash ? '0.012' : '0.02'} * uTime * mix(0.5, 1.5, aRand.x) / uSize.x * 10.0);
            vec3 w = uMin + p * uSize;
            w.x += sin(sway) * ${ash ? '0.6' : '0.35'};
            w.z += cos(sway * 0.8) * ${ash ? '0.4' : '0.25'};
            vec4 mv = modelViewMatrix * vec4(w, 1.0);
            gl_Position = projectionMatrix * mv;
            float life = smoothstep(0.0, 0.12, p.y) * smoothstep(1.0, 0.6, p.y);
            float flick = ${ash ? '1.0' : '0.55 + 0.45 * sin(uTime * (3.0 + aRand.x * 7.0) + aRand.w * 30.0)'};
            vAlpha = life * flick;
            vHeat = ${ash ? '0.0' : '1.0 - p.y'};
            gl_PointSize = uPt * mix(0.5, 1.5, aRand.x) * uScale / max(0.5, -mv.z);
          }`,
      fragmentShader: /* glsl */ `
          varying float vAlpha;
          varying float vHeat;
          void main() {
            vec2 d = gl_PointCoord - 0.5;
            float r = length(d);
            ${
              ash
                ? `float a = smoothstep(0.5, 0.2, r) * vAlpha * 0.45;
                   gl_FragColor = vec4(vec3(0.42, 0.4, 0.42), a);`
                : `float a = smoothstep(0.5, 0.0, r) * vAlpha;
                   vec3 col = mix(vec3(1.0, 0.32, 0.06), vec3(1.0, 0.78, 0.4), vHeat * smoothstep(0.35, 0.0, r));
                   gl_FragColor = vec4(col * 2.6, a);`
            }
            ${OUTPUT_GLSL}
          }`,
      transparent: true,
      depthWrite: false,
      blending: ash ? THREE.NormalBlending : THREE.AdditiveBlending,
    }),
  );
}

/** Low fog in layers over the flagstones. */
export function addFog(kit: TitleKit) {
  const { scene, own, q } = kit;
  const lo = q === 'low';
  const layers = byTier(q, { low: 2, medium: 3, high: 5 });
  const fogGeo = own(new THREE.PlaneGeometry(76, 22).rotateX(-Math.PI / 2));
  for (let i = 0; i < layers; i++) {
    const m = new THREE.Mesh(fogGeo, fogMaterial(kit, i * 0.37, (lo ? 0.22 : 0.15) * (1 - i * 0.12), new THREE.Vector2(i % 2 ? -1 : 1, i % 3 ? 0.4 : -0.3)));
    m.position.set(0, 0.12 + i * (lo ? 0.5 : 0.3), 7.5);
    m.renderOrder = 8 + i;
    scene.add(m);
  }
}

function fogMaterial({ own, timeU }: TitleKit, seed: number, alpha: number, dir: THREE.Vector2) {
  return own(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: timeU,
        uSeed: { value: seed },
        uAlpha: { value: alpha },
        uDir: { value: dir },
      },
      vertexShader: /* glsl */ `
            varying vec3 vW;
            varying vec2 vUv;
            void main() {
              vUv = uv;
              vec4 wp = modelMatrix * vec4(position, 1.0);
              vW = wp.xyz;
              gl_Position = projectionMatrix * viewMatrix * wp;
            }`,
      fragmentShader: /* glsl */ `
            uniform float uTime;
            uniform float uSeed;
            uniform float uAlpha;
            uniform vec2 uDir;
            varying vec3 vW;
            varying vec2 vUv;
            ${NOISE}
            void main() {
              vec2 p = vW.xz * 0.16 + uDir * uTime * 0.035 + uSeed * 13.0;
              float n = fbm(p, 0.0);
              n = fbm(p + vec2(n * 1.6, n * 0.9) - uDir.yx * uTime * 0.02, 0.0);
              float d = smoothstep(0.3, 0.8, n);
              vec2 e = abs(vUv - 0.5) * 2.0;
              float edge = (1.0 - smoothstep(0.6, 1.0, e.x)) * (1.0 - smoothstep(0.5, 1.0, e.y));
              vec3 col = vec3(0.09, 0.09, 0.12);
              gl_FragColor = vec4(col, d * edge * uAlpha);
              ${OUTPUT_GLSL}
            }`,
      transparent: true,
      depthWrite: false,
    }),
  );
}
