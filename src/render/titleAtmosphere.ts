// The title backdrop's air: god-rays through the cracks (and their pools of light), embers and
// ash drifting, and low fog over the flagstones. All shaders, timed by the scene's clock.
import * as THREE from 'three';
import { radialCanvas } from './canvas';
import { OUTPUT_GLSL } from './glsl';
import { rng } from '../lib/math';
import { byTier } from './fx/tiers';
import { CEILING, GX, HALL_Y, NOISE, RAY_DIR, THRONE_X, THRONE_Z, type TitleKit } from './titleKit';

/** Adds all of it; `scaleU` is the size of one unit in pixels, one unit away (set on resize). */
export function addAtmosphere(kit: TitleKit, scaleU: { value: number }) {
  addRays(kit);
  addEmbers(kit, scaleU);
  addFog(kit);
}

/** The god-rays and, where they land, soft pools of light. */
function addRays(kit: TitleKit) {
  const { scene, own, tex, q } = kit;
  const rayMat = rayMaterial(kit);
  const rays: Array<[number, number, number, number]> = [
    // ground x, ground z, bottom radius, seed
    [GX + 0.4, -2.2, 1.9, 0.1], // through the gate onto the stair
    [GX + 6.6, 3.4, 1.5, 0.4], // onto the right king
    [GX - 1.2, 4.6, 2.3, 0.7], // the forecourt
    [GX + 3.2, 6.6, 1.4, 0.2],
    [GX - 5.9, 3.0, 1.2, 0.9], // a thin one on the left king
  ];
  const n = byTier(q, { low: 2, medium: 3, high: 5 });
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < n; i++) {
    const [x, z, r, seed] = rays[i];
    const y0 = i === 0 ? HALL_Y * 0.35 : 0;
    const len = (CEILING - y0) / -RAY_DIR.y;
    const g = new THREE.CylinderGeometry(0.35, r, len, q === 'low' ? 16 : 32, 1, true);
    g.translate(0, len / 2, 0); // base at the origin, apex up
    g.setAttribute('aSeed', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(seed), 1));
    const m = new THREE.Mesh(own(g), rayMat);
    m.position.set(x, y0, z);
    m.quaternion.setFromUnitVectors(up, RAY_DIR.clone().negate());
    m.renderOrder = 6;
    scene.add(m);
  }
  // soft pools of light where the shafts land
  const poolTex = tex(
    radialCanvas(
      [
        [0, 'rgba(170,190,255,0.16)'],
        [1, 'rgba(170,190,255,0)'],
      ],
      128,
    ),
  );
  const poolMat = own(new THREE.MeshBasicMaterial({ map: poolTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  const poolGeo = own(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  for (let i = 1; i < n; i++) {
    const [x, z, r] = rays[i];
    const p = new THREE.Mesh(poolGeo, poolMat);
    p.position.set(x, 0.03, z);
    p.scale.set(r * 2.6, 1, r * 3.2);
    scene.add(p);
  }
}

function rayMaterial({ own, timeU, q }: TitleKit) {
  return own(
    new THREE.ShaderMaterial({
      uniforms: { uTime: timeU, uColor: { value: new THREE.Color('#a9c0ff') }, uIntensity: { value: q === 'low' ? 0.22 : 0.17 } },
      vertexShader: /* glsl */ `
        attribute float aSeed;
        varying vec2 vUv;
        varying vec3 vN;
        varying vec3 vV;
        varying float vSeed;
        void main() {
          vUv = uv;
          vSeed = aSeed;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vN = normalize(mat3(modelMatrix) * normal);
          vV = normalize(cameraPosition - wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uColor;
        uniform float uIntensity;
        varying vec2 vUv;
        varying vec3 vN;
        varying vec3 vV;
        varying float vSeed;
        ${NOISE}
        void main() {
          float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
          float n = fbm(vec2(vUv.x * 7.0 + vSeed * 3.0, vUv.y * 2.5 + uTime * 0.05 + vSeed * 11.0), 7.0);
          float dust = fbm(vec2(vUv.x * 21.0, vUv.y * 14.0 - uTime * 0.12 + vSeed), 21.0);
          float streak = smoothstep(0.25, 0.8, n) * (0.75 + 0.5 * dust);
          float fade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.62, vUv.y);
          float a = uIntensity * edge * streak * fade;
          gl_FragColor = vec4(uColor, a);
          ${OUTPUT_GLSL}
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );
}

/** Embers rising in the forecourt, over the braziers and round the throne, and ash falling. */
function addEmbers(kit: TitleKit, scaleU: { value: number }) {
  const { scene, own, q } = kit;
  const addParticles = (count: number, ash: boolean, min: THREE.Vector3, size: THREE.Vector3, speed: number, pt: number, seed: number) => {
    const rand = rng(seed);
    const pos = new Float32Array(count * 3);
    const rnd = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = rand();
      pos[i * 3 + 1] = rand();
      pos[i * 3 + 2] = rand();
      for (let k = 0; k < 4; k++) rnd[i * 4 + k] = rand();
    }
    const g = own(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aRand', new THREE.BufferAttribute(rnd, 4));
    const p = new THREE.Points(g, particleMaterial(kit, scaleU, ash, min, size, speed, pt));
    p.frustumCulled = false;
    p.renderOrder = ash ? 4 : 7;
    scene.add(p);
  };
  const pk = byTier(q, { low: 0.35, medium: 1, high: 1.6 });
  addParticles(Math.round(260 * pk), false, new THREE.Vector3(GX - 9, 0, -2), new THREE.Vector3(20, 13, 13), 0.55, 0.09, 11);
  for (const side of [-1, 1]) {
    addParticles(Math.round(70 * pk), false, new THREE.Vector3(GX + side * 3.75 - 0.5, 1.8, 2.8), new THREE.Vector3(1.0, 6, 1.0), 1.1, 0.07, 20 + side);
  }
  addParticles(Math.round(60 * pk), false, new THREE.Vector3(THRONE_X - 3, HALL_Y, THRONE_Z - 3), new THREE.Vector3(6, 10, 8), 0.5, 0.12, 31);
  addParticles(Math.round(220 * pk), true, new THREE.Vector3(GX - 16, 0, -2), new THREE.Vector3(32, 14, 18), 0.35, 0.07, 41);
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

/** Low fog in layers over the flagstones, warm near the fires. */
function addFog(kit: TitleKit) {
  const { scene, own, q } = kit;
  const lo = q === 'low';
  const layers = byTier(q, { low: 2, medium: 3, high: 5 });
  const fogGeo = own(new THREE.PlaneGeometry(44, 22).rotateX(-Math.PI / 2));
  for (let i = 0; i < layers; i++) {
    const m = new THREE.Mesh(fogGeo, fogMaterial(kit, i * 0.37, (lo ? 0.22 : 0.15) * (1 - i * 0.12), new THREE.Vector2(i % 2 ? -1 : 1, i % 3 ? 0.4 : -0.3)));
    m.position.set(GX, 0.12 + i * (lo ? 0.5 : 0.3), 7.5);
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
        uWarmA: { value: new THREE.Vector3(GX - 3.75, 0, 3.3) },
        uWarmB: { value: new THREE.Vector3(GX + 3.75, 0, 3.3) },
        uGate: { value: new THREE.Vector3(GX, 0, 0) },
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
            uniform vec3 uWarmA;
            uniform vec3 uWarmB;
            uniform vec3 uGate;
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
              float warm = exp(-dot(vW.xz - uWarmA.xz, vW.xz - uWarmA.xz) / 7.0)
                         + exp(-dot(vW.xz - uWarmB.xz, vW.xz - uWarmB.xz) / 7.0)
                         + 0.6 * exp(-dot(vW.xz - uGate.xz, vW.xz - uGate.xz) / 10.0);
              vec3 col = mix(vec3(0.09, 0.09, 0.12), vec3(0.6, 0.27, 0.11), clamp(warm, 0.0, 1.0));
              gl_FragColor = vec4(col, d * edge * uAlpha);
              ${OUTPUT_GLSL}
            }`,
      transparent: true,
      depthWrite: false,
    }),
  );
}
