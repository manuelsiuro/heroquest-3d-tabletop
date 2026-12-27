// The title backdrop's fire: the braziers before the gate, and the small flames the menu stages light.
import * as THREE from 'three';
import { radialCanvas } from './canvas';
import { OUTPUT_GLSL } from './glsl';
import { mergePlain, plain, xform } from './geometry';
import { glowMaterial } from './materials';
import { type Geo, GX, NOISE, type TitleKit, type TitleStone } from './titleKit';

export interface TitleFires {
  /** The soft disc of light round a fire. */
  glowTex: THREE.Texture;
  /** Adds a small flame (billboard) at a world position. */
  addFlame(pos: THREE.Vector3, scale: number, seed: number): void;
  /** The braziers' light at time `t`. */
  flicker(t: number): void;
}

/** Lights the two braziers of the gate. */
export function addFires(kit: TitleKit, stone: TitleStone): TitleFires {
  const { scene, own, tex, q, segs } = kit;
  const flameMat = flameMaterial(kit);
  const glowTex = tex(
    radialCanvas([
      [0, 'rgba(255,190,110,0.9)'],
      [0.25, 'rgba(255,120,40,0.35)'],
      [1, 'rgba(255,80,20,0)'],
    ], 128)
  );
  const standGeo = own(standGeometry(segs));
  const coalGeo = own(plain(new THREE.CylinderGeometry(0.6, 0.6, 0.06, segs), xform([0, 1.74, 0])));
  const flameGeo = own(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0));
  const flame = (seed: number) => {
    const g = own(flameGeo.clone());
    g.setAttribute('aSeed', new THREE.Float32BufferAttribute(new Float32Array(4).fill(seed), 1));
    const m = new THREE.Mesh(g, flameMat);
    m.renderOrder = 5;
    m.frustumCulled = false;
    return m;
  };

  const braziers = [-1, 1].map((side) => {
    const phase = side * 2.7;
    const root = new THREE.Group();
    root.position.set(GX + side * 3.75, 0, 3.3);
    const stand = new THREE.Mesh(standGeo, stone.iron);
    stand.castShadow = q !== 'low';
    root.add(stand, new THREE.Mesh(coalGeo, glowMaterial('#ff5a1a', 2.4)));
    for (let f = 0; f < 3; f++) {
      const fl = flame(f * 0.37 + phase * 0.21);
      fl.position.set((f - 1) * 0.18, 1.7, (f % 2) * 0.05);
      fl.scale.set(f === 1 ? 1.1 : 0.8, f === 1 ? 1.9 : 1.4, 1);
      root.add(fl);
    }
    const glow = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, opacity: 0.55 })));
    glow.position.set(0, 2.2, 0);
    glow.scale.setScalar(3.6);
    root.add(glow);
    const light = new THREE.PointLight('#ff9040', 0, 22, 2);
    light.position.set(0, 2.3, 0.2);
    if (q === 'high') {
      light.castShadow = true;
      light.shadow.mapSize.set(512, 512);
      light.shadow.bias = -0.004;
      light.shadow.radius = 3;
    }
    root.add(light);
    scene.add(root);
    return { light, phase, glow };
  });

  return {
    glowTex,
    addFlame(pos, scale, seed) {
      const fl = flame(seed);
      fl.position.copy(pos);
      fl.scale.set(scale * 0.55, scale, 1);
      scene.add(fl);
    },
    flicker(t) {
      for (const { light, phase: p, glow } of braziers) {
        const k = 0.82 + 0.1 * Math.sin(t * 11.3 + p) + 0.06 * Math.sin(t * 23.7 + p * 2.1) + 0.05 * Math.sin(t * 5.3 + p * 0.7);
        light.intensity = 34 * k;
        glow.material.opacity = 0.42 + 0.18 * k;
      }
    },
  };
}

/** A brazier's iron stand: the bowl on three legs. */
function standGeometry(segs: number): Geo {
  const bowl = new THREE.LatheGeometry(
    [
      [0.0, 0.0],
      [0.32, 0.02],
      [0.58, 0.16],
      [0.7, 0.38],
      [0.76, 0.48],
      [0.66, 0.46],
      [0.58, 0.3],
      [0.3, 0.16],
      [0.0, 0.14],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    segs
  );
  const parts: Geo[] = [plain(bowl, xform([0, 1.35, 0]))];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    parts.push(plain(new THREE.CylinderGeometry(0.045, 0.06, 1.55, 6), xform([Math.cos(a) * 0.34, 0.72, Math.sin(a) * 0.34], [Math.sin(a) * 0.28, 0, -Math.cos(a) * 0.28])));
    parts.push(plain(new THREE.SphereGeometry(0.09, 6, 4), xform([Math.cos(a) * 0.55, 0.05, Math.sin(a) * 0.55])));
  }
  parts.push(plain(new THREE.TorusGeometry(0.38, 0.035, 6, segs), xform([0, 0.75, 0], [Math.PI / 2, 0, 0])));
  return mergePlain(parts);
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
