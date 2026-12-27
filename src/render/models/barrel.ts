// The powder barrel: a lit fuse, the blast and what it throws about.

import * as THREE from 'three';
import { type ParticlePool, Rate } from '../fx/particles';
import type { LightAnchor, Quality } from '../types';
import { flameFlicker } from './flame';
import { cached, cyl, instance, lathe, sphere, T, torus, tube } from './kit';
import { mat } from './kitMaterials';
import { rand, rng, span } from '../../lib/math';
import { modelsReducedMotion } from './motion';
import { cachedGeo, ownTex } from './kitCache';
import { base, budget, count, decal, decalMaterial, disposeBase, emit, fxEmber, fxSmoke, fxSpark, glowSprite, poolOf, scorchTex, stepDebris, tickBase, type Base, type Debris, type SetPiece } from './pieceKit';

export interface BarrelProp extends SetPiece {
  light: LightAnchor;
  /**
   * ~2.8 s: the fuse burns down (0.5 s), then the blast (`onBlast` fires at that moment): flash,
   * fire ball, flying staves and hoops, smoke. Afterwards only a scorch mark remains (dispose when
   * convenient). Ignored once exploded.
   */
  explode(onBlast?: () => void): Promise<void>;
  /** A sputtering lit fuse (the "about to blow" warning; only the preview page lights it so far). */
  setLit(lit: boolean): void;
  /** Whole again (previews). */
  reset(): void;
}

const HEIGHT = 0.5;

/** Barrel radius at height y (0..HEIGHT). */
const barrelR = (y: number) => 0.168 + 0.046 * Math.sin((Math.PI * y) / HEIGHT);

/** The fuse, from the bung to its loose end. */
const FUSE: Array<[number, number, number]> = [
  [0.07, HEIGHT + 0.01, 0.03],
  [0.08, HEIGHT + 0.07, 0.05],
  [0.12, HEIGHT + 0.11, 0.03],
  [0.165, HEIGHT + 0.09, -0.02],
  [0.18, HEIGHT + 0.05, -0.04],
];

function warningTex(): THREE.Texture {
  // an original hazard mark: a ring round a three-tongued blast, two bars beneath
  return ownTex('sp:warning', 128, (c, s) => {
    const r = rng(9);
    c.fillStyle = 'rgba(0,0,0,0)';
    c.fillRect(0, 0, s, s);
    c.strokeStyle = '#c0391b';
    c.fillStyle = '#c0391b';
    c.lineWidth = 7;
    c.beginPath();
    c.arc(s / 2, s * 0.44, s * 0.3, 0, Math.PI * 2);
    c.stroke();
    const tongue = (x: number, h: number, lean: number) => {
      c.beginPath();
      c.moveTo(x - 9, s * 0.62);
      c.quadraticCurveTo(x - 10 + lean, s * 0.62 - h * 0.6, x + lean * 1.6, s * 0.62 - h);
      c.quadraticCurveTo(x + 9 + lean, s * 0.62 - h * 0.5, x + 9, s * 0.62);
      c.closePath();
      c.fill();
    };
    tongue(s / 2 - 16, 34, -6);
    tongue(s / 2 + 16, 34, 6);
    tongue(s / 2, 52, 0);
    c.fillRect(s * 0.26, s * 0.82, s * 0.48, 7);
    c.fillRect(s * 0.34, s * 0.91, s * 0.32, 6);
    // weathering
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 260; i++) {
      c.fillStyle = `rgba(0,0,0,${0.3 + r() * 0.7})`;
      const z = 1 + r() * 4;
      c.fillRect(r() * s, r() * s, z, z);
    }
    c.globalCompositeOperation = 'source-over';
  });
}

/** The whole barrel: staves, hoops, bung and fuse, a little spilled powder. */
const barrelParts = (quality: Quality) =>
  cached('sp:barrel', quality, (k) => {
    const seg = k.seg(14, 20, 26);
    const prof: Array<[number, number]> = [[0, 0.005]];
    for (let i = 0; i <= 10; i++) {
      const y = (i / 10) * HEIGHT;
      prof.push([barrelR(y), y]);
    }
    prof.push([0.15, HEIGHT], [0.15, HEIGHT - 0.015], [0, HEIGHT - 0.015]);
    // staves: lathe UVs (u around, v up), twelve seams round, the grain stretched along the height
    const body = lathe(prof, seg);
    const uv = body.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 0.3);
    k.add('wood', body, { uv: false });
    k.add('wood', T(cyl(0.152, 0.152, 0.006, seg), 0, HEIGHT - 0.012, 0), { uv: 3 });
    for (const y of [0.04, 0.14, 0.36, 0.46]) k.add('blackiron', T(torus(barrelR(y) + 0.002, 0.009, 4, seg), 0, y, 0, Math.PI / 2, 0, 0, 1, 1, 1.9));
    k.add('wood', T(cyl(0.025, 0.025, 0.022, 8), 0.07, HEIGHT, 0.03));
    k.add('rope', tube(FUSE, 0.0065, 12, 5));
    k.add('soot', T(sphere(0.009, 6, 4), ...FUSE[FUSE.length - 1]));
    // spilled black powder at the foot
    if (k.q !== 'low') {
      const r = rng(3);
      for (let i = 0; i < 10; i++) {
        const a = 0.3 + r() * 1.4;
        const d = 0.22 + r() * 0.12;
        k.add('coal', T(sphere(0.012 + r() * 0.01, 5, 3), Math.cos(a) * d, 0.0, Math.sin(a) * d, 0, 0, 0, 1, 0.4, 1));
      }
    }
  });

/** The curved patch the hazard mark is painted on. */
const markGeo = () =>
  cachedGeo('sp:barrel_mark', () => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 6; i++) {
      const y = 0.15 + (i / 6) * 0.22;
      pts.push(new THREE.Vector2(barrelR(y) + 0.0035, y));
    }
    return new THREE.LatheGeometry(pts, 10, -0.62, 1.24);
  });

/** A loose stave, bowed like the barrel it came from. */
const staveGeo = () =>
  cachedGeo('sp:stave', () => {
    const g = new THREE.BoxGeometry(0.075, 0.46, 0.022, 1, 4, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / 0.23;
      p.setZ(i, p.getZ(i) + 0.035 * (1 - y * y));
    }
    g.computeVertexNormals();
    return g;
  });

/** A loose hoop. */
const hoopGeo = () =>
  cachedGeo('sp:hoop', () => new THREE.TorusGeometry(0.2, 0.009, 4, 20).rotateX(Math.PI / 2).scale(1, 1.9, 1));

const STAVES = 10;

/** The staves and hoops the blast throws: hidden until `launch`, stepped each frame after it. */
function barrelDebris(b: Base) {
  const staves = new THREE.InstancedMesh(staveGeo(), mat('wood'), STAVES);
  staves.castShadow = true;
  staves.visible = false;
  staves.frustumCulled = false;
  b.root.add(staves);
  b.owned.push({ dispose: () => staves.dispose() });
  const hoops = [0, 1].map(() => {
    const h = new THREE.Mesh(hoopGeo(), mat('blackiron'));
    h.castShadow = true;
    h.visible = false;
    b.root.add(h);
    return h;
  });
  const dummy = new THREE.Object3D();
  let bits: Debris[] = [];
  return {
    hide() {
      staves.visible = false;
      hoops.forEach((h) => (h.visible = false));
    },
    launch() {
      staves.visible = true;
      bits = [];
      for (let i = 0; i < STAVES; i++) {
        const a = (i / STAVES) * Math.PI * 2 + rand(-0.2, 0.2);
        const sp = rand(0.6, 1.3);
        bits.push({
          p: new THREE.Vector3(Math.sin(a) * 0.19, 0.25, Math.cos(a) * 0.19),
          v: new THREE.Vector3(Math.sin(a) * sp, rand(1.6, 2.8), Math.cos(a) * sp),
          r: new THREE.Euler(0, a, 0),
          w: new THREE.Vector3(rand(-12, 12), rand(-6, 6), rand(-12, 12)),
          rest: false,
        });
      }
      hoops.forEach((h, i) => {
        h.visible = true;
        const a = rand(0, Math.PI * 2);
        bits.push({
          p: new THREE.Vector3(0, i ? 0.4 : 0.1, 0),
          v: new THREE.Vector3(Math.cos(a) * 0.5, rand(2, 2.8), Math.sin(a) * 0.5),
          r: new THREE.Euler(0, 0, 0),
          w: new THREE.Vector3(rand(-8, 8), 0, rand(-8, 8)),
          rest: false,
        });
      });
    },
    /** `sink`: 0..1, the pieces sinking into the floor at the end. */
    step(dt: number, sink: number) {
      bits.forEach((bt, i) => {
        stepDebris(bt, dt, i < STAVES ? 0.012 : 0.01, { settle: 1, bounce: 0.3, spinKeep: 0.4 });
        const y = bt.p.y - sink * 0.06;
        if (i < STAVES) {
          dummy.position.set(bt.p.x, y, bt.p.z);
          dummy.rotation.copy(bt.r);
          dummy.scale.setScalar(sink >= 1 ? 0 : 1);
          dummy.updateMatrix();
          staves.setMatrixAt(i, dummy.matrix);
        } else {
          const h = hoops[i - STAVES];
          h.position.set(bt.p.x, y, bt.p.z);
          h.rotation.copy(bt.r);
          if (bt.rest) h.rotation.set(0, bt.r.y, 0);
          h.visible = sink < 1;
        }
      });
      staves.instanceMatrix.needsUpdate = true;
      if (sink >= 1) staves.visible = false;
    },
  };
}

/** The blast's fire ball and its sparks (`q`: the particle budget). */
function fireBall(add: ParticlePool, q: number) {
  for (let i = 0; i < 40 * q + 8; i++) {
    const v = new THREE.Vector3(rand(-1, 1), rand(-0.2, 1), rand(-1, 1)).normalize().multiplyScalar(rand(1.4, 3.4));
    emit(add, {
      x: v.x * 0.05,
      y: 0.3 + v.y * 0.05,
      z: v.z * 0.05,
      vx: v.x,
      vy: v.y + 0.6,
      vz: v.z,
      drag: 4,
      gravity: 1.2,
      life: rand(0.45, 0.9),
      size0: 0.3,
      size1: 0.7,
      r0: 2.6,
      g0: 1.2,
      b0: 0.3,
      r1: 0.45,
      g1: 0.05,
      b1: 0.03,
      alpha: 0.55,
      fadeIn: 0.03,
      fadeOut: 0.65,
      flicker: 0.2,
    });
  }
  for (let i = 0; i < 60 * q + 10; i++) {
    const v = new THREE.Vector3(rand(-1, 1), rand(0, 1.2), rand(-1, 1)).normalize().multiplyScalar(rand(2.5, 6));
    fxSpark(add, 0, 0.3, 0, v.x, v.y, v.z, 0.8);
  }
}

export function createBarrel(quality: Quality = 'medium'): BarrelProp {
  const b = base('powder_barrel');
  const whole = new THREE.Group();
  b.root.add(whole);
  instance(barrelParts(quality).parts, whole);
  const markMat = new THREE.MeshStandardMaterial({
    map: warningTex(),
    transparent: true,
    alphaTest: 0.25,
    roughness: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  b.owned.push(markMat);
  const mark = new THREE.Mesh(markGeo(), markMat);
  whole.add(mark);
  const back = new THREE.Mesh(markGeo(), markMat);
  back.rotation.y = Math.PI;
  whole.add(back);
  const debris = barrelDebris(b);
  const scorchMat = decalMaterial(scorchTex(), '#ffffff', false, 0);
  b.owned.push(scorchMat);
  const scorch = decal(1.1, scorchMat, 0.004, 1);
  scorch.visible = false;
  b.root.add(scorch);
  const flash = glowSprite('#ffb070', 2, 0);
  flash.position.y = 0.35;
  b.root.add(flash);
  const fuseGlow = glowSprite('#ffb347', 0.16, 0);
  b.root.add(fuseGlow);
  const add = poolOf(b, 500, 'add');
  const norm = poolOf(b, 120, 'normal');
  const light: LightAnchor = { position: new THREE.Vector3(0, 0.5, 0), color: 0xffa040, intensity: 0, flicker: 0.6 };
  const fuseCurve = new THREE.CatmullRomCurve3(FUSE.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  let lit = false;
  let exploded = false;
  const sputter = new Rate();
  const fusePos = new THREE.Vector3();
  const reset = () => {
    b.tasks.cancel();
    exploded = false;
    whole.visible = true;
    debris.hide();
    scorch.visible = false;
    flash.material.opacity = 0;
    light.intensity = 0;
    add.clear();
    norm.clear();
  };
  const blast = () => {
    whole.visible = false;
    scorch.visible = true;
    fireBall(add, budget(quality));
    debris.launch();
  };
  return {
    root: b.root,
    light,
    setLit(v) {
      lit = v;
    },
    reset,
    explode(onBlast) {
      if (exploded || b.tasks.busy) return Promise.resolve();
      const D = 2.9;
      let boom = false;
      const BURN = 0.5;
      return b.tasks.play(D, (k, dt) => {
        const t = k * D;
        const q = budget(quality);
        if (t < BURN) {
          fuseCurve.getPoint(1 - t / BURN, fusePos);
          fuseGlow.position.copy(fusePos);
          fuseGlow.material.opacity = 0.9;
          for (let n = sputter.tick(dt, 60 * q); n > 0; n--) fxSpark(add, fusePos.x, fusePos.y, fusePos.z, rand(-0.8, 0.8), rand(0.3, 1.4), rand(-0.8, 0.8), 0.3);
          if (!modelsReducedMotion()) whole.position.set(rand(-1, 1) * 0.004 * (t / BURN), 0, rand(-1, 1) * 0.004 * (t / BURN));
          light.intensity = 0.6;
          return;
        }
        if (!boom) {
          boom = true;
          exploded = true;
          lit = false;
          fuseGlow.material.opacity = 0;
          whole.position.set(0, 0, 0);
          blast();
          onBlast?.();
        }
        const tb = t - BURN;
        flash.material.opacity = 0.75 * Math.max(0, 1 - tb / 0.25);
        flash.scale.setScalar(1.4 + tb * 3);
        light.intensity = 6 * Math.max(0, 1 - tb / 0.7) ** 2;
        scorchMat.opacity = Math.min(0.85, tb * 4);
        if (tb > 0.08 && tb < 0.7) for (let n = count(dt * 40 * q); n > 0; n--) fxSmoke(norm, rand(-0.3, 0.3), rand(0.2, 0.6), rand(-0.3, 0.3), 1.6, 0.06, 0.7);
        if (tb > 0.2 && tb < 1.4 && Math.random() < dt * 14 * q) fxEmber(add, rand(-0.5, 0.5), rand(0.05, 0.4), rand(-0.5, 0.5), 0.4);
        debris.step(dt, span(tb, 1.7, 2.35));
      });
    },
    update(dt, t) {
      tickBase(b, dt, t);
      if (lit && !b.tasks.busy && !exploded) {
        fusePos.set(...FUSE[FUSE.length - 1]);
        fuseGlow.position.copy(fusePos);
        fuseGlow.material.opacity = 0.6 + 0.4 * Math.random();
        for (let n = sputter.tick(dt, 22 * budget(quality)); n > 0; n--) fxSpark(add, fusePos.x, fusePos.y, fusePos.z, rand(-0.6, 0.6), rand(0.3, 1.2), rand(-0.6, 0.6), 0.25);
        light.intensity = 0.4 * flameFlicker(t, 2);
        light.position.copy(fusePos);
      } else if (!b.tasks.busy) {
        fuseGlow.material.opacity = 0;
        if (!exploded) light.intensity = 0;
        light.position.set(0, 0.5, 0);
      }
    },
    dispose() {
      disposeBase(b);
    },
  };
}
