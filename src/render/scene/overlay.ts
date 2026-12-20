// What the World draws over the board for the player: soft glowing tile highlights (reach,
// path, targets, hover) and floating text (damage numbers, words) that rises and fades.

import * as THREE from 'three';
import { tileToWorld } from './tiles';

export interface Highlights {
  reach?: Iterable<number>;
  path?: number[];
  targets?: number[];
  tiles?: number[];
  aoe?: number[];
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
    for (const i of h.aoe ?? []) set(i, 0xff6b2b, 0.92);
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
      // Float above standing water (y = 0.03 in board.ts) so highlights never clip underneath
      m.makeTranslation(p.x, 0.045, p.z);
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
  baseX: number;
  baseY: number;
  baseZ: number;
  cached: boolean;
}

const MAX_FLOATER_CACHE = 48;

/** Words that rise from a point and fade (damage numbers, "Blocked", a find). */
export class Floaters {
  private list: Floater[] = [];
  private texCache = new Map<string, { tex: THREE.CanvasTexture; wide: number }>();

  constructor(private scene: THREE.Scene) {}

  add(at: THREE.Vector3, text: string, color: string, big = false, style: FloatStyle = {}) {
    const key = `${big ? 'B' : 'N'}|${color}|${style.stroke ?? ''}|${text}`;
    let entry = this.texCache.get(key);
    let cached = true;
    if (entry) {
      // refresh LRU order
      this.texCache.delete(key);
      this.texCache.set(key, entry);
    } else {
      const c = document.createElement('canvas');
      const font = `700 ${big ? 58 : 46}px Cinzel, Georgia, serif`;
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
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(10,6,4,0.85)';
        ctx.strokeText(text, wide / 2, 50, wide - 10);
      }
      ctx.fillStyle = color;
      ctx.fillText(text, wide / 2, 50, wide - 10);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      entry = { tex, wide };
      if (text.length <= 16) {
        if (this.texCache.size >= MAX_FLOATER_CACHE) {
          const oldest = this.texCache.keys().next().value;
          if (oldest !== undefined) {
            const oldestEntry = this.texCache.get(oldest);
            this.texCache.delete(oldest);
            if (oldestEntry) {
              let inUse = false;
              for (const f of this.list) {
                if (f.sprite.material.map === oldestEntry.tex) {
                  f.cached = false;
                  inUse = true;
                }
              }
              if (!inUse) oldestEntry.tex.dispose();
            }
          }
        }
        this.texCache.set(key, entry);
      } else {
        cached = false;
      }
    }
    // Offset vertically when multiple floaters spawn near the same spot within 0.3s
    let stack = 0;
    for (const f of this.list) {
      if (f.t < 0.35 && Math.hypot(f.sprite.position.x - at.x, f.sprite.position.z - at.z) < 0.45) stack++;
    }
    const y0 = at.y + stack * 0.42;
    const mat = new THREE.SpriteMaterial({ map: entry.tex, transparent: true, depthTest: false, toneMapped: false });
    const s = new THREE.Sprite(mat);
    const k = style.scale ?? 1;
    const baseX = (big ? 1.9 : 1.5) * k * (entry.wide / 256);
    const baseY = (big ? 0.71 : 0.56) * k;
    s.scale.set(baseX, baseY, 1);
    s.position.set(at.x, y0, at.z);
    s.renderOrder = 10;
    s.userData.noAO = true;
    this.scene.add(s);
    this.list.push({ sprite: s, t: 0, dur: style.dur ?? (big ? 1.6 : 1.2), y0, rise: 0.9, baseX, baseY, baseZ: 1, cached });
  }

  update(dt: number, reduced: boolean) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i];
      f.t += dt;
      const k = f.t / f.dur;
      f.sprite.position.y = f.y0 + (reduced ? 0.2 : k * f.rise);
      // Crisp pop-in spring (0 -> 1.15 -> 1.0 over first 0.16s)
      const pop = reduced ? 1 : f.t < 0.08 ? 0.4 + (f.t / 0.08) * 0.75 : f.t < 0.18 ? 1.15 - ((f.t - 0.08) / 0.1) * 0.15 : 1;
      f.sprite.scale.set(f.baseX * pop, f.baseY * pop, f.baseZ);
      f.sprite.material.opacity = k < 0.7 ? 1 : Math.max(0, 1 - (k - 0.7) / 0.3);
      if (k >= 1) {
        this.disposeSprite(f);
        this.list.splice(i, 1);
      }
    }
  }

  clear() {
    this.list.forEach((f) => this.disposeSprite(f));
    this.list = [];
  }

  dispose() {
    this.clear();
    for (const v of this.texCache.values()) v.tex.dispose();
    this.texCache.clear();
  }

  private disposeSprite(f: Floater) {
    this.scene.remove(f.sprite);
    const tex = f.sprite.material.map;
    if (tex && !f.cached && !this.list.some((o) => o !== f && o.sprite.material.map === tex)) tex.dispose();
    f.sprite.material.dispose();
  }
}
