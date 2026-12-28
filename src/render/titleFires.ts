// The menu scene's flames: billboards for the company's fire and the war table's candles.
import * as THREE from 'three';
import { radialCanvas } from './canvas';
import { OUTPUT_GLSL } from './glsl';
import { NOISE, type TitleKit } from './titleKit';

export interface TitleFires {
  /** The soft light round a fire or a lamp. */
  glowTex: THREE.Texture;
  /** Adds a small flame (billboard) at a world position. */
  addFlame(pos: THREE.Vector3, scale: number, seed: number): void;
}

export function createFires(kit: TitleKit): TitleFires {
  const { scene, own, tex } = kit;
  const flameMat = flameMaterial(kit);
  const flameGeo = own(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0));
  return {
    glowTex: tex(
      radialCanvas([
        [0, 'rgba(255,214,150,0.95)'],
        [0.05, 'rgba(255,176,92,0.62)'],
        [0.14, 'rgba(255,136,56,0.3)'],
        [0.3, 'rgba(255,112,40,0.13)'],
        [0.55, 'rgba(255,100,34,0.045)'],
        [0.8, 'rgba(255,95,30,0.012)'],
        [1, 'rgba(255,90,30,0)'],
      ], 256)
    ),
    addFlame(pos, scale, seed) {
      const g = own(flameGeo.clone());
      g.setAttribute('aSeed', new THREE.Float32BufferAttribute(new Float32Array(4).fill(seed), 1));
      const m = new THREE.Mesh(g, flameMat);
      m.renderOrder = 5;
      m.frustumCulled = false;
      m.position.copy(pos);
      m.scale.set(scale * 0.55, scale, 1);
      scene.add(m);
    },
  };
}

function flameMaterial({ own, timeU }: TitleKit) {
  return own(
    new THREE.ShaderMaterial({
      uniforms: { uTime: timeU },
      vertexShader: /* glsl */ `
        attribute float aSeed;
        varying vec2 vUv;
        varying float vSeed;
        void main() {
          vUv = uv;
          vSeed = aSeed;
          // cylindrical billboard: the quad always faces the camera
          vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float sx = length(modelMatrix[0].xyz);
          float sy = length(modelMatrix[1].xyz);
          mv.xy += position.xy * vec2(sx, sy);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        varying float vSeed;
        ${NOISE}
        void main() {
          vec2 uv = vUv;
          float n = fbm(vec2(uv.x * 3.0 + vSeed * 7.0, uv.y * 3.5 - uTime * 2.6), 0.0);
          float h = uv.y;
          float x = (uv.x - 0.5) * 2.0 + (n - 0.5) * 0.7 * h;
          float width = mix(0.85, 0.05, pow(h, 0.8)) * smoothstep(0.0, 0.12, h + 0.05);
          float body = 1.0 - smoothstep(width * 0.5, width, abs(x));
          float top = 1.0 - smoothstep(0.35, 1.0, h + (n - 0.5) * 0.55);
          float a = body * top;
          float core = body * (1.0 - smoothstep(0.0, 0.55, h)) * (1.0 - smoothstep(0.0, 0.5, abs(x) / max(width, 0.01)));
          vec3 col = mix(vec3(1.0, 0.28, 0.05), vec3(1.0, 0.62, 0.22), smoothstep(0.1, 0.7, a));
          col = mix(col, vec3(1.0, 0.92, 0.7), core);
          gl_FragColor = vec4(col * 1.45, a);
          ${OUTPUT_GLSL}
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );
}
