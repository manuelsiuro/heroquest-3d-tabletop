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
  /** Tiles a hero watches on guard. */
  guarded?: number[];
  /** An ally whose place beside the foe aimed at is worth a die. */
  allies?: number[];
  hover?: number | null;
  selected?: number | null;
}

export interface PathDir {
  dx: number;
  dz: number;
  /** 1 = directional step chevron, 2 = final destination reticle. */
  kind: 1 | 2;
  step: number;
}

/**
 * Compute directional chevron metadata for a contiguous orthogonal path.
 * Non-adjacent lists (e.g. barrel blast victims) yield an empty map so they keep square highlights.
 */
export function computePathDirs(w: number, path?: number[]): Map<number, PathDir> {
  const out = new Map<number, PathDir>();
  if (!path || path.length < 2) return out;
  for (let k = 0; k < path.length - 1; k++) {
    const a = path[k];
    const b = path[k + 1];
    const ax = a % w;
    const ay = (a - ax) / w;
    const bx = b % w;
    const by = (b - bx) / w;
    if (Math.abs(bx - ax) + Math.abs(by - ay) !== 1) return new Map();
    out.set(a, { dx: bx - ax, dz: by - ay, kind: 1, step: k });
  }
  const last = path[path.length - 1];
  const prev = path[path.length - 2];
  const px = prev % w;
  const py = (prev - px) / w;
  const lx = last % w;
  const ly = (last - lx) / w;
  out.set(last, { dx: lx - px, dz: ly - py, kind: 2, step: path.length - 1 });
  return out;
}

/** One instanced glowing square per highlighted tile. */
export class TileOverlay {
  readonly mesh: THREE.InstancedMesh;
  private geo: THREE.PlaneGeometry;
  private mat: THREE.ShaderMaterial;
  private dirAttr: THREE.InstancedBufferAttribute;
  private patAttr: THREE.InstancedBufferAttribute;

  constructor(private b: { w: number; h: number }) {
    const n = b.w * b.h;
    this.geo = new THREE.PlaneGeometry(0.94, 0.94);
    this.geo.rotateX(-Math.PI / 2);
    this.dirAttr = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
    this.geo.setAttribute('aDir', this.dirAttr);
    this.patAttr = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    this.geo.setAttribute('aPat', this.patAttr);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uColorblind: { value: 0 } },
      transparent: true,
      depthWrite: false,
      // a mark is a bright line in a dark contour: one of the two stands out on any floor, warm brick or snow
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `
        attribute vec4 aDir;
        attribute float aPat;
        varying vec2 vUv;
        varying vec3 vCol;
        varying vec4 vDir;
        varying float vPat;
        void main() {
          vUv = uv;
          vDir = aDir;
          vPat = aPat;
          vCol = vec3(1.0);
          #ifdef USE_INSTANCING_COLOR
          vCol = instanceColor;
          #endif
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uColorblind;
        varying vec2 vUv;
        varying vec3 vCol;
        varying vec4 vDir;
        varying float vPat;
        void main() {
          vec2 q = abs(vUv - 0.5) * 2.0;
          float box = max(q.x, q.y);
          // the frame: a line at least a pixel and a half wide, however far or low the picture's resolution
          float px = fwidth(box);
          float hw = max(vPat > 0.5 && vPat < 1.5 ? 0.045 : 0.07, 0.75 * px);
          float at = 0.98 - hw - px;
          float edge = 1.0 - smoothstep(hw - 0.5 * px, hw + 0.5 * px, abs(box - at));
          float ink = 0.0;
          float fill = 0.16 * (1.0 - smoothstep(0.0, 0.95, box));
          float pulse = 0.85 + 0.15 * sin(uTime * 3.0);
          float alpha = (edge * 0.9 + fill) * pulse;
          if (vDir.z > 0.5 && vDir.z < 1.5) {
            // Directional double chevron oriented along (vDir.x, -vDir.y) in UV space
            vec2 p = vUv - 0.5;
            vec2 fwd = normalize(vec2(vDir.x, -vDir.y));
            vec2 right = vec2(-fwd.y, fwd.x);
            float u = dot(p, fwd);
            float v = abs(dot(p, right));
            float wave = 0.72 + 0.28 * sin(uTime * 5.0 - vDir.w * 0.85);
            float d1 = abs((u - 0.08) + v * 0.95);
            float d2 = abs((u + 0.14) + v * 0.95);
            float chev = max(
              (1.0 - smoothstep(0.025, 0.075, d1)) * step(v, 0.3),
              (1.0 - smoothstep(0.025, 0.075, d2)) * step(v, 0.26)
            );
            alpha = (edge * 0.55 + fill * 0.85 + chev * 0.95 * wave) * pulse;
          } else if (vDir.z >= 1.5) {
            // Pulsing destination diamond reticle
            vec2 p = abs(vUv - 0.5) * 2.0;
            float dm = p.x + p.y;
            float ring = smoothstep(0.42, 0.58, dm) * (1.0 - smoothstep(0.58, 0.74, dm));
            float core = 1.0 - smoothstep(0.12, 0.24, dm);
            float beat = 0.8 + 0.25 * sin(uTime * 4.5);
            alpha = (edge * 0.7 + fill + (ring * 0.95 + core * 0.65) * beat) * pulse;
          } else if (vPat > 6.5) {
            // guarded: the corners of a frame round a small shield, for everybody (a boss's marks are full and hatched: omenMarks.ts)
            vec2 p = vUv - 0.5;
            float corners = edge * step(0.5, min(q.x, q.y));
            float wide = p.y > 0.0 ? 0.13 : 0.13 * sqrt(max(0.0, 1.0 + p.y / 0.2));
            float shield = (1.0 - smoothstep(wide - 0.02, wide + 0.02, abs(p.x))) * step(p.y, 0.15) * step(-0.2, p.y);
            alpha = corners * 0.95 + shield * 0.75 + fill * 0.4;
          } else if (uColorblind > 0.5 && vPat > 0.5) {
            // Colorblind geometric patterns: 1=reach(dots), 2=tiles(dashed ring), 3=aoe(crosshatch), 4=targets(stripes), 5=usable(corners), 6=selected, an ally beside the foe(double frame)
            vec2 p = vUv - 0.5;
            float pat = 0.0;
            if (vPat < 1.5) {
              vec2 g = abs(fract(vUv * 3.0) - 0.5);
              pat = 1.0 - smoothstep(0.2, 0.32, g.x + g.y);
            } else if (vPat < 2.5) {
              float r = length(p) * 2.0;
              float ang = atan(p.y, p.x);
              float dash = step(0.0, sin(ang * 6.0));
              pat = smoothstep(0.42, 0.52, r) * (1.0 - smoothstep(0.58, 0.68, r)) * dash;
            } else if (vPat < 3.5) {
              float d1 = abs(fract((vUv.x + vUv.y) * 3.5) - 0.5);
              float d2 = abs(fract((vUv.x - vUv.y) * 3.5) - 0.5);
              pat = max(1.0 - smoothstep(0.06, 0.14, d1), 1.0 - smoothstep(0.06, 0.14, d2)) * 0.85;
            } else if (vPat < 4.5) {
              float d1 = abs(fract((vUv.x + vUv.y) * 3.0) - 0.5);
              pat = (1.0 - smoothstep(0.08, 0.18, d1)) * 0.9;
            } else if (vPat < 5.5) {
              float c = step(0.52, min(q.x, q.y)) * step(box, 0.92);
              pat = c;
            } else {
              float inner = smoothstep(0.42, 0.52, box) * (1.0 - smoothstep(0.52, 0.62, box));
              pat = inner * 0.9;
            }
            // (the floor between the marks dims, so the pattern reads on a busy one)
            ink = 0.38 * (1.0 - smoothstep(0.9, 1.0, box));
            alpha = (max(edge * 0.9, pat * 0.85 * step(box, at - hw)) + fill * 0.5) * pulse;
          }
          float band = smoothstep(at - hw - 0.2, at - hw, box) * 0.5;
          gl_FragColor = vec4(vCol, clamp(max(smoothstep(0.1, 0.75, alpha), max(band, ink)), 0.0, 1.0));
          // (drawn straight to the screen on the low tier: the same gold as through the higher tiers' picture)
          #include <colorspace_fragment>
          gl_FragColor.rgb *= alpha;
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
    const pats = new Map<number, number>();
    const set = (i: number, c: number, mul = 1, pat = 0) => {
      colors.set(i, new THREE.Color(c).multiplyScalar(mul));
      pats.set(i, pat);
    };
    for (const i of h.guarded ?? []) set(i, 0x6fb4ff, 0.6, 7);
    for (const i of h.reach ?? []) set(i, 0xffc861, 0.95, 1);
    for (const i of h.tiles ?? []) set(i, 0x9d7bff, 0.8, 2);
    for (const i of h.aoe ?? []) set(i, 0xff8b3a, 0.95, 3);
    for (const i of h.path ?? []) set(i, 0xffd27a, 1.1, 0);
    for (const i of h.targets ?? []) set(i, 0xff4a3a, 1.1, 4);
    for (const i of h.allies ?? []) set(i, 0x7fe08a, 1.1, 6);
    // braziers and shrines within reach of the active hero, when nothing else is asked
    if (h.selected != null) for (const i of usable) if (!colors.has(i)) set(i, 0xff9a3a, 0.5, 5);
    if (h.selected != null) set(h.selected, 0xffe2a0, 0.9, 6);
    if (h.hover != null && !colors.has(h.hover)) set(h.hover, 0xffffff, 0.35, 0);
    const pathDirs = computePathDirs(this.b.w, h.path);
    const m = new THREE.Matrix4();
    const dirs = this.dirAttr.array as Float32Array;
    const patArr = this.patAttr.array as Float32Array;
    let k = 0;
    colors.forEach((c, i) => {
      const x = i % this.b.w;
      const y = (i - x) / this.b.w;
      const p = tileToWorld(this.b, x, y);
      // Float above standing water (y = 0.03 in boardFloor.ts) so highlights never clip underneath
      m.makeTranslation(p.x, 0.045, p.z);
      this.mesh.setMatrixAt(k, m);
      this.mesh.setColorAt(k, c);
      const pd = pathDirs.get(i);
      const o = k * 4;
      if (pd) {
        dirs[o] = pd.dx;
        dirs[o + 1] = pd.dz;
        dirs[o + 2] = pd.kind;
        dirs[o + 3] = pd.step;
      } else {
        dirs[o] = 0;
        dirs[o + 1] = 0;
        dirs[o + 2] = 0;
        dirs[o + 3] = 0;
      }
      patArr[k] = pats.get(i) ?? 0;
      k++;
    });
    this.mesh.count = k;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.dirAttr.needsUpdate = true;
    this.patAttr.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  setColorblind(on: boolean) {
    this.mat.uniforms.uColorblind.value = on ? 1 : 0;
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
  x: number;
  z: number;
  y0: number;
  rise: number;
  baseX: number;
  baseY: number;
  baseZ: number;
  cached: boolean;
}

const MAX_FLOATER_CACHE = 48;
const AT = new THREE.Vector3();
const VIEW = new THREE.Vector3();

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
      if (f.t < 0.35 && Math.hypot(f.x - at.x, f.z - at.z) < 0.45) stack++;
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
    this.list.push({ sprite: s, t: 0, dur: style.dur ?? (big ? 1.6 : 1.2), x: at.x, z: at.z, y0, rise: 0.9, baseX, baseY, baseZ: 1, cached });
  }

  /**
   * Keeps a text whole inside the picture: smaller if it is wider than the view, moved in
   * if it hangs over an edge, and under an older one it would cover (`placed`: x, y, half width, half height). */
  private keepInView(f: Floater, camera: THREE.PerspectiveCamera, placed: Array<[number, number, number, number]>) {
    AT.set(f.x, f.sprite.position.y, f.z);
    const depth = -VIEW.copy(AT).applyMatrix4(camera.matrixWorldInverse).z;
    if (depth < camera.near) return;
    const p = camera.projectionMatrix.elements;
    const wide = Math.min(1, ((camera.aspect < 1 ? 0.72 : 0.94) * 2 * depth) / (f.baseX * p[0]));
    f.sprite.scale.multiplyScalar(wide);
    // half its size, and where its centre may be, as shares of half the picture
    const hx = (f.baseX * wide * p[0]) / (2 * depth);
    const hy = (f.baseY * wide * p[5]) / (2 * depth);
    AT.project(camera);
    AT.x = THREE.MathUtils.clamp(AT.x, -0.97 + hx, 0.97 - hx);
    // (above the action bar and, on an upright screen, below the heroes' cards)
    AT.y = THREE.MathUtils.clamp(AT.y, -0.72 + hy, (camera.aspect < 1 ? 0.44 : 0.9) - hy);
    // (twice: moved from under one, it may meet another)
    for (const [x, y, w, h] of [...placed, ...placed]) if (Math.abs(AT.x - x) < (hx + w) * 0.9 && Math.abs(AT.y - y) < (hy + h) * 0.72) AT.y = y - (hy + h) * 0.72;
    placed.push([AT.x, AT.y, hx, hy]);
    f.sprite.position.copy(AT.unproject(camera));
  }

  update(dt: number, reduced: boolean, camera: THREE.PerspectiveCamera) {
    const placed: Array<[number, number, number, number]> = [];
    for (const f of [...this.list]) {
      f.t += dt;
      const k = f.t / f.dur;
      f.sprite.position.y = f.y0 + (reduced ? 0.2 : k * f.rise);
      // Crisp pop-in spring (0 -> 1.15 -> 1.0 over first 0.16s)
      const pop = reduced ? 1 : f.t < 0.08 ? 0.4 + (f.t / 0.08) * 0.75 : f.t < 0.18 ? 1.15 - ((f.t - 0.08) / 0.1) * 0.15 : 1;
      f.sprite.scale.set(f.baseX * pop, f.baseY * pop, f.baseZ);
      this.keepInView(f, camera, placed);
      f.sprite.material.opacity = k < 0.7 ? 1 : Math.max(0, 1 - (k - 0.7) / 0.3);
      if (k >= 1) {
        this.disposeSprite(f);
        this.list.splice(this.list.indexOf(f), 1);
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
