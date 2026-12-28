// The night over Varnhold: the sky dome with its moon, and the material of everything far away.
// Both read the same `skyBase`, so what is distant fades into exactly the sky behind it.
import * as THREE from 'three';
import { OUTPUT_GLSL } from './glsl';
import { NOISE, type TitleKit } from './titleKit';

/** Where the moon stands, seen from the ledge: behind the citadel's shoulder. */
export const MOON_DIR = new THREE.Vector3(0.315, 0.235, -0.92).normalize();
/** Which way the city lies: its fires redden the sky above it. */
const CITY_DIR = new THREE.Vector2(0.17, -0.985).normalize();

const vec3 = (v: THREE.Vector3) => `vec3(${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})`;

const SKY_GLSL = /* glsl */ `
const vec3 MOON_DIR = ${vec3(MOON_DIR)};
const vec2 CITY_DIR = vec2(${CITY_DIR.x.toFixed(4)}, ${CITY_DIR.y.toFixed(4)});
vec3 skyBase(vec3 d) {
  float h = max(d.y, 0.0);
  vec3 c = mix(vec3(0.05, 0.078, 0.128), vec3(0.018, 0.038, 0.082), smoothstep(0.0, 0.24, h));
  c = mix(c, vec3(0.005, 0.01, 0.026), smoothstep(0.14, 0.7, h));
  float m = max(dot(d, MOON_DIR), 0.0);
  c += vec3(0.5, 0.62, 0.92) * (pow(m, 9.0) * 0.06 + pow(m, 60.0) * 0.17 + pow(m, 300.0) * 0.34);
  float e = max(dot(normalize(d.xz + 1e-5), CITY_DIR), 0.0);
  c += vec3(1.0, 0.27, 0.07) * pow(e, 26.0) * exp(-h * 13.0) * 0.17;
  return c;
}
`;

/** The dome: stars, long clouds lit from behind, and a great pale moon. */
export function addSky({ scene, own, timeU, q }: TitleKit) {
  const mat = own(
    new THREE.ShaderMaterial({
      uniforms: { uTime: timeU },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = (modelMatrix * vec4(position, 0.0)).xyz;
          gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * vDir, 1.0);
          gl_Position.z = gl_Position.w;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vDir;
        ${NOISE}
        ${SKY_GLSL}
        void main() {
          vec3 d = normalize(vDir);
          vec3 c = skyBase(d);
          // clouds in long bands, higher ones smaller
          vec2 p = d.xz / (max(d.y, 0.0) + 0.16);
          float n = fbm(vec2(p.x * 0.9 + uTime * 0.006, p.y * 2.1), 0.0);
          n = fbm(vec2(p.x * 1.5 + n * 1.4 + uTime * 0.01, p.y * 3.4 + n), 0.0);
          float cloud = smoothstep(0.42, 0.78, n) * smoothstep(0.0, 0.1, d.y) * smoothstep(0.8, 0.3, d.y);
          float m = max(dot(d, MOON_DIR), 0.0);
          // stars, thinner towards the horizon
          vec2 sp = vec2(atan(d.x, -d.z) * 90.0, d.y * 110.0);
          float s = hash12(floor(sp));
          float star = step(0.988, s) * smoothstep(0.34, 0.0, length(fract(sp) - 0.5)) * smoothstep(0.06, 0.4, d.y);
          star *= 0.6 + 0.4 * sin(uTime * (0.8 + s * 2.0) + s * 900.0);
          c += vec3(0.75, 0.83, 1.0) * star * 0.7 * (1.0 - cloud);
          // the moon: its seas, a little darker towards the rim
          float ang = acos(clamp(dot(d, MOON_DIR), -1.0, 1.0)) / 0.058;
          float disc = smoothstep(1.0, 0.975, ang);
          vec2 mp = vec2(dot(d, normalize(cross(MOON_DIR, vec3(0.0, 1.0, 0.0)))), d.y - MOON_DIR.y) / 0.058;
          float seas = smoothstep(0.38, 0.6, fbm(mp * 1.5 + 4.3, 0.0)) * 0.42 + 0.3 * smoothstep(0.35, 0.75, fbm(mp * 6.0, 0.0));
          vec3 moon = vec3(1.18, 1.16, 1.08) * (1.05 - seas) * (1.0 - 0.3 * ang * ang);
          c = mix(c, moon, disc * (1.0 - cloud * 0.62));
          // clouds: dark in the body, silver where the moon is behind them
          vec3 cc = skyBase(d) * 0.62 + vec3(0.5, 0.6, 0.85) * (pow(m, 10.0) * 0.16 + pow(m, 90.0) * 0.4) * (1.1 - cloud * 0.7);
          c = mix(c, cc, cloud * 0.8 * (1.0 - disc));
          gl_FragColor = vec4(c, 1.0);
          ${OUTPUT_GLSL}
        }`,
      side: THREE.BackSide,
      depthWrite: false,
    })
  );
  const dome = new THREE.Mesh(own(new THREE.SphereGeometry(10, q === 'low' ? 16 : 32, 16)), mat);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  scene.add(dome);
}

export interface FarLook {
  color: THREE.ColorRepresentation;
  /** How fast it fades into the sky, per unit of distance. */
  haze: number;
  /** Firelight from the streets: how strong, and the height it starts from. */
  ember?: [strength: number, from: number];
  /** Below the first height nothing shows but mist, above the second there is none. */
  mist?: [from: number, to: number];
  /** Courses of masonry. */
  masonry?: boolean;
}

/** What stands far off: lit by the moon from behind, by the city's fires from below, and lost in the haze. */
export function farMaterial({ own, timeU }: TitleKit, { color, haze, ember = [0, 0], mist = [-40, -30], masonry }: FarLook) {
  return own(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: timeU,
        uColor: { value: new THREE.Color(color) },
        uHaze: { value: haze },
        uEmber: { value: new THREE.Vector2(...ember) },
        uMist: { value: new THREE.Vector2(...mist) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vW;
        varying vec3 vN;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vW = w.xyz;
          vN = mat3(modelMatrix) * normal;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uColor;
        uniform float uHaze;
        uniform vec2 uEmber;
        uniform vec2 uMist;
        varying vec3 vW;
        varying vec3 vN;
        ${NOISE}
        ${SKY_GLSL}
        void main() {
          vec3 n = normalize(vN);
          vec3 v = vW - cameraPosition;
          float dist = length(v);
          vec3 d = v / dist;
          vec3 base = uColor;
          ${
            masonry
              ? `vec2 b = vec2((vW.x + vW.z) * 1.1, vW.y * 2.2);
          b.x += 0.5 * mod(floor(b.y), 2.0);
          base *= 0.78 + 0.42 * hash12(floor(b));
          base *= 0.72 + 0.28 * smoothstep(0.0, 0.14, fract(b.y));`
              : 'base *= 0.7 + 0.6 * fbm(vec2(vW.x + vW.z * 0.6, vW.y * 1.4) * 0.35, 0.0);'
          }
          float moon = max(dot(n, MOON_DIR), 0.0);
          // edges turned to the moon catch it
          float rim = pow(1.0 - abs(dot(n, d)), 3.0) * max(dot(n, MOON_DIR) + 0.55, 0.0);
          vec3 c = base * (vec3(0.16, 0.21, 0.34) * (0.55 + 0.45 * n.y) + vec3(1.7, 2.1, 2.9) * (moon * 0.9 + rim));
          float fl = 0.85 + 0.15 * sin(uTime * 1.7 + vW.x * 0.6);
          c += base * vec3(3.6, 0.95, 0.22) * uEmber.x * fl * exp(-max(vW.y - uEmber.y, 0.0) / 3.4) * (0.35 + 0.65 * fbm(vW.xz * 0.22, 0.0));
          vec3 air = skyBase(normalize(vec3(d.x, max(d.y, 0.0) * 0.6 + 0.02, d.z)));
          c = mix(c, air, 1.0 - exp(-dist * uHaze));
          float w = fbm(vec2(vW.x * 0.12 + uTime * 0.03, vW.y * 0.2 + vW.z * 0.1), 0.0);
          c = mix(air * 1.12, c, smoothstep(uMist.x, uMist.y, vW.y + (w - 0.5) * 5.0));
          gl_FragColor = vec4(c, 1.0);
          ${OUTPUT_GLSL}
        }`,
    })
  );
}

/** Ridges of mountains round the city, each paler than the one before it. */
export function addMountains(kit: TitleKit) {
  const { scene, own, q } = kit;
  const n = q === 'low' ? 60 : 140;
  const ridges: Array<[z: number, base: number, high: number, seed: number, haze: number]> = [
    [-130, 6, 20, 3.1, 0.0082],
    [-185, 14, 34, 7.7, 0.0092],
    [-250, 24, 52, 12.4, 0.0102],
  ];
  for (const [z, base, high, seed, haze] of ridges) {
    const w = -z * 2.6;
    const g = own(new THREE.PlaneGeometry(w, 1, n, 5));
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const u = (p.getX(i) / w) * 26 + seed;
      const tooth = (k: number) => 1 - Math.abs(((u * k + seed * k) % 2) - 1);
      const top = base + high * (0.42 * (0.5 + 0.5 * Math.sin(u * 0.83 + seed)) + 0.3 * tooth(0.55) + 0.18 * tooth(1.37) + 0.1 * tooth(3.1));
      const v = p.getY(i) + 0.5;
      // the slopes lean back and ripple, so the moon models them
      p.setXYZ(i, p.getX(i) + Math.sin(v * 9 + u * 3) * 2.5 * (1 - v), -20 + (top + 20) * v, -v * 26 + Math.sin(u * 5 + v * 7) * 3.5);
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, farMaterial(kit, { color: '#59627a', haze, mist: [-14, 9] }));
    m.position.set(0, 0, z);
    m.frustumCulled = false;
    scene.add(m);
  }
}
