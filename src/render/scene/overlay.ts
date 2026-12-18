// What the World draws over the board for the player: soft glowing tile highlights (reach,
// path, targets, hover) and floating text (damage numbers, words) that rises and fades.

import * as THREE from 'three';
import { tileToWorld } from './board';

export interface Highlights {
  reach?: Iterable<number>;
  path?: number[];
  targets?: number[];
  tiles?: number[];
  hover?: number | null;
  selected?: number | null;
}

/** One instanced glowing square per highlighted tile. */
export class TileOverlay {
  readonly mesh: THREE.InstancedMesh;
  private geo: THREE.PlaneGeometry;
  private mat: THREE.ShaderMaterial;

  constructor(private b: { w: number; h: number }) {
    const n = b.w * b.h;
    this.geo = new THREE.PlaneGeometry(0.94, 0.94);
    this.geo.rotateX(-Math.PI / 2);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vCol;
        void main() {
          vUv = uv;
          vCol = vec3(1.0);
          #ifdef USE_INSTANCING_COLOR
          vCol = instanceColor;
          #endif
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vCol;
        void main() {
          vec2 q = abs(vUv - 0.5) * 2.0;
          float box = max(q.x, q.y);
          float edge = smoothstep(0.62, 0.93, box) * (1.0 - smoothstep(0.93, 1.0, box));
          float fill = 0.16 * (1.0 - smoothstep(0.0, 0.95, box));
          float pulse = 0.85 + 0.15 * sin(uTime * 3.0);
          gl_FragColor = vec4(vCol * (edge * 0.9 + fill) * pulse, 1.0);
        }`,
    });
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, n);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.userData.noAO = true;
  }

  /** `usable`: braziers and shrines within reach of the active hero (a soft ring while a hero is selected). */
  set(h: Highlights, usable: number[]) {
    const colors = new Map<number, THREE.Color>();
    const set = (i: number, c: number, mul = 1) => colors.set(i, new THREE.Color(c).multiplyScalar(mul));
    for (const i of h.reach ?? []) set(i, 0xd9a54a, 0.45);
    for (const i of h.tiles ?? []) set(i, 0x9d7bff, 0.8);
    for (const i of h.path ?? []) set(i, 0xffd27a, 1.1);
    for (const i of h.targets ?? []) set(i, 0xff4a3a, 1.1);
    // braziers and shrines within reach of the active hero, when nothing else is asked
    if (h.selected != null) for (const i of usable) if (!colors.has(i)) set(i, 0xff9a3a, 0.5);
    if (h.selected != null) set(h.selected, 0xffe2a0, 0.9);
    if (h.hover != null && !colors.has(h.hover)) set(h.hover, 0xffffff, 0.35);
    const m = new THREE.Matrix4();
    let k = 0;
    colors.forEach((c, i) => {
      const x = i % this.b.w;
      const y = (i - x) / this.b.w;
      const p = tileToWorld(this.b, x, y);
      m.makeTranslation(p.x, 0.02, p.z);
      this.mesh.setMatrixAt(k, m);
      this.mesh.setColorAt(k, c);
      k++;
    });
    this.mesh.count = k;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(time: number, reduced: boolean) {
    this.mat.uniforms.uTime.value = reduced ? 0 : time;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.geo.dispose();
    this.mat.dispose();
  }
}

/** Optional look of a floating text. */
export interface FloatStyle {
  /** Outline colour (default near-black). */
  stroke?: string;
  /** Size multiplier over the normal/big size. */
  scale?: number;
  /** Seconds on screen (default 1.2, big 1.6). */
  dur?: number;
}

interface Floater {
  sprite: THREE.Sprite;
  t: number;
  dur: number;
  y0: number;
  rise: number;
}

/** Words that rise from a point and fade (damage numbers, "Blocked", a find). */
export class Floaters {
  private list: Floater[] = [];

  constructor(private scene: THREE.Scene) {}

  add(at: THREE.Vector3, text: string, color: string, big = false, style: FloatStyle = {}) {
    const c = document.createElement('canvas');
    const font = `700 ${big ? 58 : 46}px Cinzel, Georgia, serif`;
    // long lines (a whole sentence) get a wider canvas rather than a squeezed one
    let ctx = c.getContext('2d')!;
    ctx.font = font;
    const wide = Math.min(1024, Math.max(256, Math.ceil(ctx.measureText(text).width / 64) * 64 + 32));
    c.width = wide;
    c.height = 96;
    ctx = c.getContext('2d')!;
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 9;
    ctx.strokeStyle = style.stroke ?? 'rgba(10,6,4,0.92)';
    ctx.strokeText(text, wide / 2, 50, wide - 10);
    if (style.stroke) {
      // a dark inner outline keeps a coloured outline readable on light floors
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(10,6,4,0.85)';
      ctx.strokeText(text, wide / 2, 50, wide - 10);
    }
    ctx.fillStyle = color;
    ctx.fillText(text, wide / 2, 50, wide - 10);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, toneMapped: false });
    const s = new THREE.Sprite(mat);
    const k = style.scale ?? 1;
    s.scale.set((big ? 1.9 : 1.5) * k * (wide / 256), (big ? 0.71 : 0.56) * k, 1);
    s.position.copy(at);
    s.renderOrder = 10;
    s.userData.noAO = true;
    this.scene.add(s);
    this.list.push({ sprite: s, t: 0, dur: style.dur ?? (big ? 1.6 : 1.2), y0: at.y, rise: 0.9 });
  }

  update(dt: number, reduced: boolean) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i];
      f.t += dt;
      const k = f.t / f.dur;
      f.sprite.position.y = f.y0 + (reduced ? 0.2 : k * f.rise);
      f.sprite.material.opacity = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      if (k >= 1) {
        this.disposeSprite(f.sprite);
        this.list.splice(i, 1);
      }
    }
  }

  clear() {
    this.list.forEach((f) => this.disposeSprite(f.sprite));
    this.list = [];
  }

  private disposeSprite(s: THREE.Sprite) {
    this.scene.remove(s);
    s.material.map?.dispose();
    s.material.dispose();
  }
}
