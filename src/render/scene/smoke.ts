// Smoke clouds from smoke bombs: large soft camera-facing puffs churning slowly
// around the cloud's centre. A figure inside stays visible, dimmed by the puffs in
// front of it. Clouds roll out when made and thin away when the state drops them.

import * as THREE from 'three';
import type { SmokeState } from '../../engine/types';
import type { Quality } from '../types';

interface Puff {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  a: number;
  d: number;
  y: number;
  size: number;
  alpha: number;
  w: number;
  rotV: number;
  phase: number;
}

interface Cloud {
  key: string;
  root: THREE.Group;
  puffs: Puff[];
  /** 0 → 1 while it rolls out, 1 → 0 while it thins away. */
  k: number;
  dir: 1 | -1;
  t: number;
}

const COUNT: Record<Quality, number> = { low: 14, medium: 24, high: 34 };

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);

export class SmokeLayer {
  readonly root = new THREE.Group();
  private clouds = new Map<string, Cloud>();
  private dying: Cloud[] = [];
  private tex: THREE.CanvasTexture | null = null;
  private quality: Quality = 'high';
  private reduced = false;

  constructor(private toWorld: (x: number, y: number) => THREE.Vector3) {
    this.root.name = 'smoke';
    this.root.userData.noAO = true;
  }

  setQuality(q: Quality) {
    this.quality = q;
  }

  setReducedMotion(v: boolean) {
    this.reduced = v;
  }

  /** Makes the clouds match the state: new ones roll out, gone ones thin away. */
  sync(list: SmokeState[], instant = false) {
    const keep = new Set<string>();
    for (const c of list) {
      const key = `${c.x},${c.y}`;
      keep.add(key);
      if (!this.clouds.has(key)) this.add(c.x, c.y, c.r, instant);
    }
    for (const key of [...this.clouds.keys()]) if (!keep.has(key)) this.fadeKey(key);
  }

  /** A new cloud of radius r (tiles, Chebyshev) around (x, y). */
  add(x: number, y: number, r: number, instant = false) {
    const key = `${x},${y}`;
    const old = this.clouds.get(key);
    if (old) {
      old.dir = 1;
      return;
    }
    const root = new THREE.Group();
    root.position.copy(this.toWorld(x, y));
    root.userData.noAO = true;
    const n = Math.round(COUNT[this.quality] * (this.reduced ? 0.6 : 1) * Math.max(0.6, r / 2));
    const tex = this.texture();
    const puffs: Puff[] = [];
    const reach = r + 0.55;
    for (let i = 0; i < n; i++) {
      // denser towards the middle, reaching the corners of the square a little
      const a = (i / n) * Math.PI * 2 * 3.7 + Math.random() * 0.8;
      const d = Math.min(reach * 1.25, reach * Math.sqrt((i + 0.5) / n) * (0.85 + Math.random() * 0.3));
      const size = 1.2 + Math.random() * 1.0 + (d < reach * 0.5 ? 0.35 : 0);
      // dark grey-black (linear): unlit sprites must stay darker than the lit stone they cover
      const grey = 0.07 + Math.random() * 0.09;
      const mat = new THREE.SpriteMaterial({
        map: tex,
        color: new THREE.Color(grey, grey * 0.97, grey * 0.94),
        transparent: true,
        depthWrite: false,
        opacity: 0,
        rotation: Math.random() * Math.PI * 2,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.userData.noAO = true;
      root.add(sprite);
      puffs.push({
        sprite,
        mat,
        a,
        d,
        // high enough that the floor cuts a puff only where it is already faint
        y: size * 0.24 + Math.pow(Math.random(), 1.6) * 0.9,
        size,
        alpha: 0.45 + Math.random() * 0.22,
        w: (Math.random() < 0.5 ? -1 : 1) * (0.05 + Math.random() * 0.09),
        rotV: (Math.random() - 0.5) * 0.3,
        phase: Math.random() * 10,
      });
    }
    this.root.add(root);
    const cloud: Cloud = { key, root, puffs, k: instant ? 1 : 0, dir: 1, t: 0 };
    this.clouds.set(key, cloud);
    this.place(cloud, 0);
  }

  /** The cloud at (x, y) thins away. */
  fade(x: number, y: number) {
    this.fadeKey(`${x},${y}`);
  }

  private fadeKey(key: string) {
    const c = this.clouds.get(key);
    if (!c) return;
    this.clouds.delete(key);
    c.dir = -1;
    this.dying.push(c);
  }

  update(dt: number) {
    for (const c of this.clouds.values()) {
      c.k = Math.min(1, c.k + dt / 0.9);
      this.place(c, dt);
    }
    for (let i = this.dying.length - 1; i >= 0; i--) {
      const c = this.dying[i];
      c.k = Math.max(0, c.k - dt / 1.4);
      this.place(c, dt);
      if (c.k <= 0) {
        this.dispose1(c);
        this.dying.splice(i, 1);
      }
    }
  }

  private place(c: Cloud, dt: number) {
    const still = this.reduced;
    if (!still) c.t += dt;
    // rolling out: the puffs grow and spread from the centre; thinning: they rise and swell
    const out = c.dir > 0 ? easeOut(c.k) : 1;
    const thin = c.dir < 0 ? 1 - c.k : 0;
    for (const p of c.puffs) {
      if (!still) {
        p.a += p.w * dt;
        p.mat.rotation += p.rotV * dt;
      }
      const d = p.d * (0.3 + 0.7 * out) * (1 + 0.06 * Math.sin(c.t * 0.35 + p.phase));
      p.sprite.position.set(Math.cos(p.a) * d, p.y + 0.05 * Math.sin(c.t * 0.5 + p.phase) + thin * 0.5, Math.sin(p.a) * d);
      p.sprite.scale.setScalar(p.size * (0.45 + 0.55 * out) * (1 + thin * 0.35));
      p.mat.opacity = p.alpha * Math.min(1, c.k * 1.15);
    }
  }

  /** A soft, lumpy puff (white; each sprite tints it). */
  private texture() {
    if (this.tex) return this.tex;
    const size = 128;
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const ctx = cv.getContext('2d')!;
    let seed = 7;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 16; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * size * 0.2;
      const x = size / 2 + Math.cos(a) * d;
      const y = size / 2 + Math.sin(a) * d;
      const rad = size * (0.12 + r() * 0.16);
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, `rgba(255,255,255,${(0.3 + r() * 0.5).toFixed(2)})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    }
    // round the edges off so no square shows
    ctx.globalCompositeOperation = 'destination-in';
    const edge = ctx.createRadialGradient(size / 2, size / 2, size * 0.12, size / 2, size / 2, size / 2);
    edge.addColorStop(0, 'rgba(255,255,255,1)');
    edge.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, size, size);
    this.tex = new THREE.CanvasTexture(cv);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    return this.tex;
  }

  private dispose1(c: Cloud) {
    c.root.removeFromParent();
    for (const p of c.puffs) p.mat.dispose();
  }

  /** Drops every cloud at once (a new quest). */
  clear() {
    for (const c of this.clouds.values()) this.dispose1(c);
    for (const c of this.dying) this.dispose1(c);
    this.clouds.clear();
    this.dying = [];
  }

  dispose() {
    this.clear();
    this.tex?.dispose();
    this.tex = null;
    this.root.removeFromParent();
  }
}
