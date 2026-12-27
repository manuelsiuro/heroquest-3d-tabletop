// The ember runes of the title backdrop: queued by the stonework that carries them, drawn as one mesh.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { OUTPUT_GLSL } from './glsl';
import { type Geo, runeAtlas, type TitleKit } from './titleKit';

export class TitleRunes {
  private planes: Geo[] = [];

  /** Queues a rune (atlas cell `k`), `w` by `h`; `phase`: when the pulse reaches it (0..1). */
  add(k: number, w: number, h: number, m: THREE.Matrix4, phase: number) {
    const g = new THREE.PlaneGeometry(w, h);
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    const u0 = (k % 4) / 4;
    const v0 = Math.floor(k / 4) / 2;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) / 4, 1 - (v0 + (1 - uv.getY(i)) / 2));
    g.applyMatrix4(m);
    g.setAttribute('aPhase', new THREE.Float32BufferAttribute(new Float32Array(uv.count).fill(phase), 1));
    this.planes.push(g);
  }

  /** Every queued rune as one merged mesh. */
  mesh({ own, tex, timeU }: TitleKit): THREE.Mesh {
    const runeTex = tex(runeAtlas(), false);
    const runeMat = own(
      new THREE.ShaderMaterial({
        uniforms: { uTime: timeU, uMap: { value: runeTex }, uColor: { value: new THREE.Color('#ff7a2a') } },
        vertexShader: /* glsl */ `
          attribute float aPhase;
          varying vec2 vUv;
          varying float vPhase;
          void main() {
            vUv = uv;
            vPhase = aPhase;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform sampler2D uMap;
          uniform vec3 uColor;
          varying vec2 vUv;
          varying float vPhase;
          void main() {
            float m = texture2D(uMap, vUv).r;
            // a slow pulse travels along the arch, with a faint flicker
            float wave = 0.5 + 0.5 * sin(uTime * 0.9 - vPhase * 6.2831);
            float flick = 0.9 + 0.1 * sin(uTime * 13.0 + vPhase * 40.0);
            float k = (0.45 + 0.75 * wave) * flick;
            vec3 col = mix(uColor, vec3(1.0, 0.85, 0.55), m * m * 0.6);
            gl_FragColor = vec4(col * k * 2.4, m);
            ${OUTPUT_GLSL}
          }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
    );
    const g = own(mergeGeometries(this.planes, false)!);
    this.planes.forEach((p) => p.dispose());
    const runes = new THREE.Mesh(g, runeMat);
    runes.renderOrder = 3;
    return runes;
  }
}
