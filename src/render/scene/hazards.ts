// The ground giving way (0.9): the collapse of a slain lord's hall and falling masonry.
// One `HazardLayer` for the whole board, in world space (instanced, one particle pool):
// - cracks: tiles that fall next round. Hot fissures right across the tile, glowing and
//   pulsing, a dark split under them, grit trembling on top and dust puffing out. Made to
//   read at a phone's zoom: the glow covers most of the tile and beats.
// - slabs: a cracked tile drops away into the dark, turning, with dust at the rim.
// - masonry: tiles where loose stones will fall. A dark shadow from above that breathes, an
//   amber warning ring, grit trickling down out of the dark; then the stones crash down
//   (impact, dust, a jolt) and the rubble overlay takes over.
// - the exit beacon while the collapse runs: a pale column and a beating ring on the way out.
// - collapse dust: grit falling all over the hall (a heavy fall at the start, a trickle after).

import * as THREE from 'three';
import { Shape } from '../fx/particles';
import type { Quality, SceneHost } from '../types';
import { rng, rand } from '../../lib/math';
import { decalMaterial, emit, fxDust, glowSprite, makePool } from '../models/pieceKit';
import { ownTex } from '../models/kitCache';
import { OUTPUT_GLSL } from '../glsl';

/** What the hazards need from the scene that owns them. */
type HazardHost = Pick<SceneHost, 'fx' | 'at' | 'explored' | 'fog' | 'shake' | 'reduced'>;

/** The stone of a slab that drops into the dark. */
const SLAB_COLOR = '#a49e92';

/** Fissures running right across a tile, edge to edge, with branches (white on clear). */
function fissureTex(glow: boolean): THREE.Texture {
  return ownTex(`hz:fissure:${glow ? 1 : 0}`, 256, (c, s) => {
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const draw = (style: string, wk: number, blur: number) => {
      const r = rng(9091);
      c.strokeStyle = style;
      c.shadowColor = style;
      c.shadowBlur = blur;
      const run = (x: number, y: number, a: number, len: number, w: number, depth: number) => {
        c.lineWidth = w * wk;
        c.beginPath();
        c.moveTo(x, y);
        const pts: Array<[number, number, number]> = [];
        const n = 9;
        for (let i = 0; i < n; i++) {
          a += (r() - 0.5) * 0.8;
          x += Math.cos(a) * (len / n);
          y += Math.sin(a) * (len / n);
          c.lineTo(x, y);
          pts.push([x, y, a]);
        }
        c.stroke();
        if (depth > 0) for (const [bx, by, ba] of pts) if (r() < 0.28) run(bx, by, ba + (r() < 0.5 ? -1 : 1) * (0.6 + r() * 0.6), len * 0.35, w * 0.6, depth - 1);
      };
      // two great splits across, one the other way
      run(4, s * (0.3 + r() * 0.2), 0.05, s * 1.05, 6, 2);
      run(s * (0.35 + r() * 0.2), 4, Math.PI / 2, s * 1.05, 5, 2);
      run(s - 4, s * (0.7 + r() * 0.15), Math.PI + 0.1, s * 0.7, 4, 1);
    };
    if (glow) {
      draw('rgba(255,255,255,0.25)', 3.2, 14);
      draw('rgba(255,255,255,1)', 1, 3);
    } else draw('rgba(0,0,0,0.85)', 2.2, 4);
  });
}

/** A soft round shadow (dark at the middle). */
function shadowTex(): THREE.Texture {
  return ownTex('hz:shadow', 128, (c, s) => {
    const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.9)');
    g.addColorStop(0.6, 'rgba(0,0,0,0.55)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, s, s);
  });
}

/** A ring with notches, like a warning painted on the floor (white on clear). */
function warnRingTex(): THREE.Texture {
  return ownTex('hz:ring', 128, (c, s) => {
    c.strokeStyle = '#fff';
    c.shadowColor = '#fff';
    c.shadowBlur = 6;
    c.lineWidth = 7;
    for (let k = 0; k < 8; k++) {
      c.beginPath();
      c.arc(s / 2, s / 2, s * 0.4, (k / 8) * Math.PI * 2 + 0.1, ((k + 1) / 8) * Math.PI * 2 - 0.1);
      c.stroke();
    }
  });
}

interface CrackTile {
  i: number;
  k: number;
  /** Seconds since it appeared (for the appearing flash). */
  age: number;
  rot: number;
}

interface MasonryTile {
  i: number;
  age: number;
}

interface Stone {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  y: number;
  vy: number;
  delay: number;
  spin: THREE.Vector3;
  landed: boolean;
  tile: number;
}

interface Slab {
  mesh: THREE.Mesh;
  t: number;
  spin: THREE.Vector3;
  from: THREE.Vector3;
}

/** The way out while the collapse runs: a pale column, a beating ring and a glow. */
class ExitBeacon {
  private group = new THREE.Group();
  private mat: THREE.ShaderMaterial;
  private column: THREE.BufferGeometry;
  private ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private glow: THREE.Sprite;
  private on = 0;
  private target = 0;

  /** `flat`: a tile lying on the ground, its owner's. Without an exit nothing is shown. */
  constructor(root: THREE.Object3D, flat: THREE.BufferGeometry, exit: THREE.Vector3 | null) {
    this.group.name = 'exit-beacon';
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 }, uColor: { value: new THREE.Color('#ffe6a8') } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uTime; uniform float uAlpha; uniform vec3 uColor; varying vec2 vUv;
void main(){
  float s = 0.6 + 0.4 * sin(vUv.x * 18.85 + vUv.y * 4.0 - uTime * 2.0);
  float a = uAlpha * pow(1.0 - vUv.y, 1.6) * smoothstep(0.0, 0.06, vUv.y) * s;
  if (a < 0.003) discard;
  gl_FragColor = vec4(uColor * a, a);
${OUTPUT_GLSL}
}`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.column = new THREE.CylinderGeometry(0.36, 0.42, 3.2, 20, 1, true).translate(0, 1.6, 0);
    const beam = new THREE.Mesh(this.column, this.mat);
    beam.renderOrder = 9;
    beam.userData.noAO = true;
    this.ring = new THREE.Mesh(flat, decalMaterial(warnRingTex(), '#ffe0a0', true, 0));
    this.ring.position.y = 0.03;
    this.ring.renderOrder = 9;
    this.ring.userData.noAO = true;
    this.glow = glowSprite('#ffdc90', 1.6, 0);
    this.glow.position.y = 0.5;
    this.group.add(beam, this.ring, this.glow);
    this.group.visible = false;
    if (exit) {
      this.group.position.copy(exit);
      root.add(this.group);
    }
  }

  show(on: boolean) {
    this.target = on ? 1 : 0;
    if (on) this.group.visible = true;
  }

  update(dt: number, t: number, rm: boolean) {
    this.on += (this.target - this.on) * Math.min(1, dt * 2.5);
    if (!this.group.visible) return;
    const pulse = rm ? 0.8 : 0.65 + 0.35 * Math.sin(t * 3.4);
    this.mat.uniforms.uTime.value = rm ? 0 : t;
    this.mat.uniforms.uAlpha.value = 0.55 * this.on * pulse;
    this.ring.material.opacity = this.on * (0.5 + 0.5 * pulse);
    this.ring.scale.setScalar(0.8 + (rm ? 0.1 : 0.15 * Math.sin(t * 3.4)));
    this.glow.material.opacity = 0.45 * this.on * pulse;
    if (this.target === 0 && this.on < 0.01) this.group.visible = false;
  }

  dispose() {
    for (const o of [this.column, this.mat, this.ring.material, this.glow.material]) o.dispose();
  }
}

export class HazardLayer {
  readonly root = new THREE.Group();
  private cracks = new Map<number, CrackTile>();
  private crackDark: THREE.InstancedMesh;
  private crackGlow: THREE.InstancedMesh;
  private chips: THREE.InstancedMesh;
  private glowMat: THREE.MeshBasicMaterial;
  private masonry = new Map<number, MasonryTile>();
  private shadowMat: THREE.MeshBasicMaterial;
  private ringMat: THREE.MeshBasicMaterial;
  private shadows: THREE.InstancedMesh;
  private rings: THREE.InstancedMesh;
  private stones: Stone[] = [];
  private stoneGeo: THREE.BufferGeometry;
  private stoneMat: THREE.MeshStandardMaterial;
  private slabs: Slab[] = [];
  private slabGeo: THREE.BufferGeometry;
  private slabMat: THREE.MeshStandardMaterial;
  private pool: ReturnType<typeof makePool>;
  private falling: ReturnType<typeof makePool>;
  private dummy = new THREE.Object3D();
  private waits: Array<{ until: () => boolean; done: () => void }> = [];
  private beacon: ExitBeacon;
  /** The collapse: seconds of the heavy fall left, and whether the trickle runs. */
  private heavy = 0;
  private trickle = false;
  private owned: Array<{ dispose(): void }> = [];
  private disposed = false;

  constructor(
    private host: HazardHost,
    private quality: Quality,
    /** Half the board's size (x, z) for the dust over the hall. */
    private half: THREE.Vector2,
    exit: THREE.Vector3 | null,
  ) {
    this.root.name = 'hazards';
    const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.owned.push(flat);
    const cap = 64;
    const darkMat = host.fog(decalMaterial(fissureTex(false), '#ffffff', false, 0.9));
    this.glowMat = host.fog(decalMaterial(fissureTex(true), '#ff9a3a', true, 1));
    this.crackDark = new THREE.InstancedMesh(flat, darkMat, cap);
    this.crackGlow = new THREE.InstancedMesh(flat, this.glowMat, cap);
    const chipGeo = new THREE.DodecahedronGeometry(0.035, 0);
    this.stoneMat = host.fog(new THREE.MeshStandardMaterial({ color: '#4a4540', roughness: 0.95, flatShading: true }));
    this.chips = new THREE.InstancedMesh(chipGeo, this.stoneMat, cap * 4);
    this.owned.push(darkMat, this.glowMat, chipGeo, this.stoneMat);
    this.shadowMat = host.fog(decalMaterial(shadowTex(), '#ffffff', false, 0.75));
    this.ringMat = host.fog(decalMaterial(warnRingTex(), '#ffb040', true, 1));
    this.shadows = new THREE.InstancedMesh(flat, this.shadowMat, 16);
    this.rings = new THREE.InstancedMesh(flat, this.ringMat, 16);
    this.owned.push(this.shadowMat, this.ringMat);
    let order = 2;
    for (const m of [this.crackDark, this.crackGlow, this.shadows, this.rings]) {
      m.count = 0;
      m.renderOrder = order++;
      m.userData.noAO = true;
      m.frustumCulled = false;
      this.root.add(m);
    }
    this.chips.count = 0;
    this.chips.castShadow = false;
    this.chips.frustumCulled = false;
    this.root.add(this.chips);
    this.stoneGeo = new THREE.DodecahedronGeometry(0.11, 0);
    this.slabGeo = new THREE.BoxGeometry(0.96, 0.14, 0.96);
    this.slabMat = host.fog(new THREE.MeshStandardMaterial({ color: SLAB_COLOR, roughness: 0.8 }));
    this.owned.push(this.stoneGeo, this.slabGeo, this.slabMat);
    this.pool = makePool(this.root, quality === 'low' ? 200 : 600, 'normal');
    this.falling = makePool(this.root, quality === 'low' ? 150 : 500, 'normal');
    this.beacon = new ExitBeacon(this.root, flat, exit);
    this.owned.push(this.pool, this.falling, this.beacon);
  }

  // ---------------------------------------------------------------- cracks

  /** The tiles cracked now (`animate`: the new ones split open with a jolt and dust). */
  setCracks(tiles: number[], animate = false) {
    const want = new Set(tiles);
    for (const i of [...this.cracks.keys()]) if (!want.has(i)) this.cracks.delete(i);
    let fresh = 0;
    for (const i of tiles) {
      if (this.cracks.has(i)) continue;
      this.cracks.set(i, { i, k: 0, age: animate ? 0 : 99, rot: ((i * 2654435761) % 4) * (Math.PI / 2) });
      if (animate && this.host.explored(i)) {
        fresh++;
        const p = this.host.at(i);
        for (let n = 0; n < 4; n++) fxDust(this.pool, p.x + rand(-0.4, 0.4), 0.03, p.z + rand(-0.4, 0.4), rand(-0.3, 0.3), rand(-0.3, 0.3), 0.8);
      }
    }
    if (fresh) this.host.shake(0.12);
    this.layoutCracks();
  }

  get crackTiles(): number[] {
    return [...this.cracks.keys()];
  }

  private layoutCracks() {
    let k = 0;
    const cap = this.crackGlow.instanceMatrix.count;
    for (const c of this.cracks.values()) {
      if (k >= cap) break;
      c.k = k++;
    }
    this.crackDark.count = this.crackGlow.count = Math.min(cap, this.cracks.size);
    this.chips.count = Math.min(this.chips.instanceMatrix.count, this.cracks.size * 4);
  }

  // ---------------------------------------------------------------- slabs falling away

  /** These tiles drop into the dark (the chasm overlay plays in under them); resolves when gone. */
  dropSlabs(tiles: number[]): Promise<void> {
    const rm = this.host.reduced();
    for (const i of tiles) {
      if (!this.host.explored(i)) continue;
      const p = this.host.at(i);
      const mesh = new THREE.Mesh(this.slabGeo, this.slabMat);
      mesh.position.set(p.x, -0.07, p.z);
      mesh.rotation.y = rand(-0.05, 0.05);
      mesh.receiveShadow = true;
      this.root.add(mesh);
      this.slabs.push({ mesh, t: rm ? 0.2 : rand(-0.15, 0), spin: new THREE.Vector3(rand(-1.4, 1.4), rand(-0.5, 0.5), rand(-1.4, 1.4)), from: mesh.position.clone() });
      for (let n = 0; n < (rm ? 2 : 6); n++) {
        const a = rand(0, Math.PI * 2);
        fxDust(this.pool, p.x + Math.cos(a) * 0.45, 0.05, p.z + Math.sin(a) * 0.45, Math.cos(a) * 0.5, Math.sin(a) * 0.5, 1.2);
      }
    }
    if (!this.slabs.length) return Promise.resolve();
    this.host.shake(0.22);
    return this.wait(() => this.slabs.length === 0);
  }

  // ---------------------------------------------------------------- masonry

  /** Tiles where stones will fall (`animate`: the first grit comes down with a rumble). */
  setMasonry(tiles: number[], animate = false) {
    const want = new Set(tiles);
    for (const i of [...this.masonry.keys()]) if (!want.has(i)) this.masonry.delete(i);
    for (const i of tiles) if (!this.masonry.has(i)) this.masonry.set(i, { i, age: animate ? 0 : 99 });
    if (animate && tiles.length) this.host.shake(0.08);
    this.shadows.count = this.rings.count = Math.min(16, this.masonry.size);
  }

  /** The stones crash down on these tiles; resolves when the last has landed (the marks go). */
  dropStones(tiles: number[]): Promise<void> {
    const rm = this.host.reduced();
    for (const i of tiles) {
      const seen = this.host.explored(i);
      const p = this.host.at(i);
      const n = rm ? 2 : 4 + Math.floor(Math.random() * 2);
      for (let k = 0; k < n; k++) {
        const mesh = new THREE.Mesh(this.stoneGeo, this.stoneMat);
        mesh.castShadow = this.quality !== 'low';
        mesh.visible = false;
        const s = rand(0.7, 1.5);
        mesh.scale.set(s, s * rand(0.6, 1), s);
        this.root.add(mesh);
        this.stones.push({
          mesh,
          x: p.x + rand(-0.3, 0.3),
          z: p.z + rand(-0.3, 0.3),
          y: 3.4 + rand(0, 0.8),
          vy: 0,
          delay: rm ? 0 : k * 0.07 + rand(0, 0.08),
          spin: new THREE.Vector3(rand(-6, 6), rand(-6, 6), rand(-6, 6)),
          landed: !seen,
          tile: i,
        });
      }
    }
    this.setMasonry([...this.masonry.keys()].filter((i) => !tiles.includes(i)));
    if (!this.stones.length) return Promise.resolve();
    return this.wait(() => this.stones.every((s) => s.landed));
  }

  // ---------------------------------------------------------------- the collapse

  /** The collapse runs (the exit beacon shows; grit keeps falling); `start`: the hall begins to fall now. */
  setCollapse(on: boolean, start = false) {
    this.beacon.show(on);
    this.trickle = on;
    if (start) {
      this.heavy = this.host.reduced() ? 1.2 : 3.2;
      this.host.shake(0.45);
    }
  }

  // ---------------------------------------------------------------- frame

  private wait(until: () => boolean): Promise<void> {
    return new Promise((done) => this.waits.push({ until, done }));
  }

  update(dt: number, t: number) {
    if (this.disposed) return;
    const rm = this.host.reduced();
    const q = (this.quality === 'low' ? 0.4 : this.quality === 'medium' ? 0.7 : 1) * (rm ? 0.5 : 1);
    this.beatCracks(dt, t, rm, q);
    this.beatMasonry(dt, t, rm, q);
    this.moveStones(dt);
    this.moveSlabs(dt, rm);
    this.fallDust(dt, q);
    this.beacon.update(dt, t, rm);
    this.pool.update(dt);
    this.falling.update(dt);
    for (let i = this.waits.length - 1; i >= 0; i--) {
      if (!this.waits[i].until()) continue;
      const w = this.waits.splice(i, 1)[0];
      w.done();
    }
  }

  /** The cracks beat like something straining underneath. (`rm`: reduced motion; `q`: how much of the grit is shown.) */
  private beatCracks(dt: number, t: number, rm: boolean, q: number) {
    if (!this.cracks.size) return;
    const d = this.dummy;
    const beat = rm ? 0.75 : 0.55 + 0.45 * Math.pow(0.5 + 0.5 * Math.sin(t * 4.2), 2);
    this.glowMat.color.setRGB(1.0, 0.56, 0.2).multiplyScalar(1.1 + 1.6 * beat);
    for (const c of this.cracks.values()) {
      c.age += dt;
      const p = this.host.at(c.i);
      const open = Math.min(1, c.age / 0.5);
      const s = 0.5 + 0.5 * (1 - (1 - open) * (1 - open));
      d.position.set(p.x, 0.012, p.z);
      d.rotation.set(0, c.rot, 0);
      d.scale.set(s * 0.98, 1, s * 0.98);
      d.updateMatrix();
      this.crackDark.setMatrixAt(c.k, d.matrix);
      d.position.y = 0.016;
      d.updateMatrix();
      this.crackGlow.setMatrixAt(c.k, d.matrix);
      // grit on the split, trembling
      const r = rng(c.i * 7 + 3);
      for (let n = 0; n < 4; n++) {
        const jit = rm ? 0 : 0.006;
        d.position.set(p.x + (r() - 0.5) * 0.7 + rand(-jit, jit), 0.02 + rand(0, jit), p.z + (r() - 0.5) * 0.7 + rand(-jit, jit));
        d.rotation.set(r() * 6, r() * 6, r() * 6);
        d.scale.setScalar(0.7 + r() * 0.8);
        d.updateMatrix();
        this.chips.setMatrixAt(c.k * 4 + n, d.matrix);
      }
      if (this.host.explored(c.i) && Math.random() < dt * 0.9 * q) fxDust(this.pool, p.x + rand(-0.4, 0.4), 0.03, p.z + rand(-0.4, 0.4), rand(-0.1, 0.1), rand(-0.1, 0.1), 0.6);
    }
    this.crackDark.instanceMatrix.needsUpdate = true;
    this.crackGlow.instanceMatrix.needsUpdate = true;
    this.chips.instanceMatrix.needsUpdate = true;
  }

  /** Where stones will fall the shadow breathes, the ring turns and beats, grit trickles down. */
  private beatMasonry(dt: number, t: number, rm: boolean, q: number) {
    if (!this.masonry.size) return;
    const d = this.dummy;
    const beat = rm ? 0.7 : 0.5 + 0.5 * Math.sin(t * 5);
    this.ringMat.color.setRGB(1, 0.62, 0.2).multiplyScalar(0.9 + 1.3 * beat);
    let k = 0;
    for (const m of this.masonry.values()) {
      if (k >= 16) break;
      m.age += dt;
      const p = this.host.at(m.i);
      const grow = Math.min(1, m.age / 0.6);
      d.position.set(p.x, 0.014, p.z);
      d.rotation.set(0, 0, 0);
      d.scale.setScalar((0.6 + 0.35 * grow) * (rm ? 1 : 0.95 + 0.05 * Math.sin(t * 2 + m.i)));
      d.updateMatrix();
      this.shadows.setMatrixAt(k, d.matrix);
      d.position.y = 0.018;
      d.rotation.y = rm ? 0 : t * 0.6;
      d.scale.setScalar(0.92 * grow + 0.05);
      d.updateMatrix();
      this.rings.setMatrixAt(k, d.matrix);
      k++;
      if (!this.host.explored(m.i)) continue;
      // a thin stream of grit out of the dark above, a pebble now and then
      if (Math.random() < dt * 14 * q)
        emit(this.falling, { x: p.x + rand(-0.12, 0.12), y: 2.6, z: p.z + rand(-0.12, 0.12), vy: -1.2, gravity: -5, drag: 0.4, life: 0.75, size0: 0.05, size1: 0.1, r0: 0.16, g0: 0.15, b0: 0.13, r1: 0.12, g1: 0.11, b1: 0.1, alpha: 0.55, fadeIn: 0.15, fadeOut: 0.3, shape: Shape.Smoke });
      if (Math.random() < dt * 1.5 * q)
        emit(this.falling, { x: p.x + rand(-0.25, 0.25), y: 2.6, z: p.z + rand(-0.25, 0.25), vy: -2, gravity: -9.8, life: 0.62, size0: 0.04, size1: 0.04, r0: 0.08, g0: 0.075, b0: 0.07, r1: 0.08, g1: 0.075, b1: 0.07, alpha: 1, fadeIn: 0.05, fadeOut: 0.1, shape: Shape.Shard });
    }
    this.shadows.instanceMatrix.needsUpdate = true;
    this.rings.instanceMatrix.needsUpdate = true;
  }

  /** Stones crash down, then sink into the rubble laid there. */
  private moveStones(dt: number) {
    for (const s of this.stones) {
      if (s.landed) continue;
      if (s.delay > 0) {
        s.delay -= dt;
        continue;
      }
      s.mesh.visible = true;
      s.vy -= 14 * dt;
      s.y += s.vy * dt;
      s.mesh.rotation.x += s.spin.x * dt;
      s.mesh.rotation.y += s.spin.y * dt;
      s.mesh.rotation.z += s.spin.z * dt;
      if (s.y <= 0.08) {
        s.y = 0.08;
        s.landed = true;
        const at = new THREE.Vector3(s.x, 0.1, s.z);
        this.host.fx.burst('crash', at);
        for (let n = 0; n < 3; n++) fxDust(this.pool, s.x, 0.05, s.z, rand(-0.8, 0.8), rand(-0.8, 0.8), 1.3);
        this.host.shake(0.16);
      }
      s.mesh.position.set(s.x, s.y, s.z);
    }
    if (this.stones.length && this.stones.every((s) => s.landed)) {
      // the rubble overlay is laid by now: the stones sink into it
      for (const s of this.stones) {
        s.delay -= dt;
        s.mesh.position.y -= dt * 0.25;
      }
      if (this.stones.every((s) => s.delay < -0.6)) {
        this.stones.forEach((s) => s.mesh.removeFromParent());
        this.stones = [];
      }
    }
  }

  /** Slabs shudder, then drop away. */
  private moveSlabs(dt: number, rm: boolean) {
    for (let i = this.slabs.length - 1; i >= 0; i--) {
      const sl = this.slabs[i];
      sl.t += dt;
      const m = sl.mesh;
      if (sl.t < 0.18) {
        // a shudder before it goes
        m.position.set(sl.from.x + (rm ? 0 : rand(-0.012, 0.012)), sl.from.y - sl.t * 0.1, sl.from.z + (rm ? 0 : rand(-0.012, 0.012)));
      } else {
        const k = sl.t - 0.18;
        m.position.set(sl.from.x, sl.from.y - 0.02 - 4.5 * k * k, sl.from.z);
        if (!rm) {
          m.rotation.x = sl.spin.x * k;
          m.rotation.z = sl.spin.z * k;
        }
        m.scale.setScalar(Math.max(0.05, 1 - k * 0.35));
      }
      if (sl.t > 1.05) {
        m.removeFromParent();
        this.slabs.splice(i, 1);
      }
    }
  }

  /** Dust over the hall. */
  private fallDust(dt: number, q: number) {
    if (this.heavy <= 0 && !this.trickle) return;
    const rate = (this.heavy > 0 ? 260 : 10) * q;
    this.heavy = Math.max(0, this.heavy - dt);
    for (let n = Math.floor(rate * dt + Math.random()); n > 0; n--)
      emit(this.falling, {
        x: rand(-this.half.x, this.half.x),
        y: 3 + rand(0, 1),
        z: rand(-this.half.y, this.half.y),
        vx: rand(-0.1, 0.1),
        vy: rand(-1.2, -0.6),
        vz: rand(-0.1, 0.1),
        gravity: -1.5,
        drag: 0.8,
        life: rand(1.6, 2.4),
        size0: 0.08,
        size1: 0.3,
        r0: 0.2,
        g0: 0.19,
        b0: 0.17,
        r1: 0.14,
        g1: 0.13,
        b1: 0.12,
        alpha: 0.4,
        fadeIn: 0.2,
        fadeOut: 0.4,
        shape: Shape.Smoke,
      });
  }

  dispose() {
    this.disposed = true;
    this.waits.forEach((w) => w.done());
    this.waits = [];
    for (const m of [this.crackDark, this.crackGlow, this.chips, this.shadows, this.rings]) m.dispose();
    this.owned.forEach((o) => o.dispose());
    this.root.removeFromParent();
  }
}
