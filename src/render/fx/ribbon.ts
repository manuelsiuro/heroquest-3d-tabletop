// Camera-facing ribbons (lightning, wind streaks) and the jagged polylines lightning is drawn with.

import * as THREE from 'three';
import { randomDir, type RGB, type V3 } from './kit';

/** A camera-facing strip through a polyline; positions rebuilt on the CPU. */
export class Ribbon {
  readonly mesh: THREE.Mesh;
  readonly n: number;
  /** Polyline points (n × xyz), widths and alphas per point; fill then call build(). */
  readonly pts: Float32Array;
  readonly width: Float32Array;
  readonly alpha: Float32Array;
  private pos: Float32Array;
  private uv: Float32Array;
  private col: Float32Array;
  private geom: THREE.BufferGeometry;

  constructor(n: number, mat: THREE.Material, core: number) {
    this.n = n;
    this.pts = new Float32Array(n * 3);
    this.width = new Float32Array(n).fill(0.1);
    this.alpha = new Float32Array(n).fill(1);
    this.pos = new Float32Array(n * 2 * 3);
    this.uv = new Float32Array(n * 2 * 3);
    this.col = new Float32Array(n * 2 * 4);
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      this.uv.set([u, -1, core, u, 1, core], i * 6);
    }
    const idx: number[] = [];
    for (let i = 0; i < n - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    this.geom = new THREE.BufferGeometry();
    this.geom.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geom.setAttribute('aUv', new THREE.BufferAttribute(this.uv, 3));
    this.geom.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    this.geom.setIndex(idx);
    this.mesh = new THREE.Mesh(this.geom, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 13;
  }

  build(cam: V3, c: RGB, alphaMul = 1) {
    const { pts, n } = this;
    const t = new THREE.Vector3();
    const v = new THREE.Vector3();
    const s = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1);
      const b = Math.min(n - 1, i + 1);
      t.set(pts[b * 3] - pts[a * 3], pts[b * 3 + 1] - pts[a * 3 + 1], pts[b * 3 + 2] - pts[a * 3 + 2]);
      const px = pts[i * 3];
      const py = pts[i * 3 + 1];
      const pz = pts[i * 3 + 2];
      v.set(cam.x - px, cam.y - py, cam.z - pz);
      s.crossVectors(t, v);
      const len = s.length();
      if (len < 1e-6) s.set(0, 1, 0);
      else s.multiplyScalar(1 / len);
      s.multiplyScalar(this.width[i] * 0.5);
      this.pos[i * 6] = px - s.x;
      this.pos[i * 6 + 1] = py - s.y;
      this.pos[i * 6 + 2] = pz - s.z;
      this.pos[i * 6 + 3] = px + s.x;
      this.pos[i * 6 + 4] = py + s.y;
      this.pos[i * 6 + 5] = pz + s.z;
      const al = this.alpha[i] * alphaMul;
      for (let k = 0; k < 2; k++) {
        const o = (i * 2 + k) * 4;
        this.col[o] = c[0];
        this.col[o + 1] = c[1];
        this.col[o + 2] = c[2];
        this.col[o + 3] = al;
      }
    }
    this.geom.attributes.position.needsUpdate = true;
    this.geom.attributes.aColor.needsUpdate = true;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.geom.dispose();
  }
}

/** Midpoint-displacement jagged line from a to b into out (n = 2^k + 1 points). */
export function jagged(out: Float32Array, n: number, a: V3, b: V3, amp: number) {
  out[0] = a.x;
  out[1] = a.y;
  out[2] = a.z;
  out[(n - 1) * 3] = b.x;
  out[(n - 1) * 3 + 1] = b.y;
  out[(n - 1) * 3 + 2] = b.z;
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length() || 1;
  dir.multiplyScalar(1 / len);
  const perp = new THREE.Vector3();
  const sub = (i0: number, i1: number, h: number) => {
    if (i1 - i0 < 2) return;
    const m = (i0 + i1) >> 1;
    randomDir(perp);
    perp.addScaledVector(dir, -perp.dot(dir)).normalize();
    const k = (Math.random() * 2 - 1) * h;
    for (let c = 0; c < 3; c++) out[m * 3 + c] = (out[i0 * 3 + c] + out[i1 * 3 + c]) * 0.5 + perp.getComponent(c) * k;
    sub(i0, m, h * 0.55);
    sub(m, i1, h * 0.55);
  };
  sub(0, n - 1, amp * len);
}
