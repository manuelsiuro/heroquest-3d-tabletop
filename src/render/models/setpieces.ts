// Set pieces: the interactive dungeon furniture of the room pieces (scene/pieces.ts): powder
// barrels, chandeliers, levers, sliding statues, rope bridges, bone piles and ritual circles.
// The other set pieces follow the same conventions: shrines and portcullises (furnishPieces.ts,
// for scene/furnish.ts), the mine cart, rails and vents (terrainPieces.ts, for scene/terrain.ts)
// and elite auras (eliteAura.ts, for scene/figures.ts). What they share with terrain and hazards
// (lifecycle, particles, decals) is in pieceKit.ts, the textures more than one group draws in
// setpieceKit.ts. Terrain overlays (water, rubble, chasm, embers, darkness) live in terrainTiles.ts.
//
// CONVENTIONS
// - Units: one tile = 1×1, floor at y = 0, a piece's origin is its tile centre on the floor.
//   Multi-tile builders (createRails, createBridge, terrain layers) work in the GRID FRAME:
//   tile [x, y] sits at local (x, 0, y); put their root where tile [0, 0]'s centre is
//   (e.g. `tileToWorld(board, 0, 0)`), with no rotation.
// - Every factory returns a `SetPiece`: `root`, optional `light` (a LightAnchor the scene may
//   give one of its pooled point lights; its position is in root space and may move), an
//   `update(dt, time)` that MUST be called every frame (it drives idle motion, particles
//   and the animations), and `dispose()`.
// - Animations are methods that return a Promise resolved when the animation has finished
//   (they advance inside `update`, so they never resolve while update is not called).
//   Calling one again while it runs restarts or is ignored, as documented per method.
// - Static geometry is built once per (piece, quality) through the geometry kit (kit.ts:
//   merged per material, shared canvas materials); instances only make meshes. `quality` trims
//   segments, rivets, links and particle counts on 'low'.
// - `setModelsReducedMotion(true)` (models/index.ts) calms everything that moves a lot
//   (shakes, spins, particle storms, sways); states and key moments still read.
// - Additive cards, sprites and particles are kept out of the GTAO pass (transparent or
//   `userData.noAO`), like the rest of the props.
//
// API SUMMARY (see each factory's doc comment; reset() and setLit() serve the preview page,
// dev/setpieces.ts: the game builds a piece again instead)
//   createShrine(q)            pray(): Promise; setUsed(b); used                  (furnishPieces.ts)
//   createMineCart(q)          run(path: Tile[]): Promise; reset()      (path = tile offsets from the cart's tile; terrainPieces.ts)
//   createRails(tiles, q)      static rail strip (grid frame)                     (terrainPieces.ts)
//   createVentMark(q)          erupt(): Promise; setActive(b)                     (terrainPieces.ts)
//   createBarrel(q)            explode(onBlast?): Promise; setLit(b); reset()
//   createChandelier(q)        fall(): Promise; reset()
//   createLever(q)             pull(on): Promise; setOn(b); on
//   createPortcullis(q)        raise(): Promise; lower(): Promise; setOpen(b); open   (furnishPieces.ts)
//   createStatue(q)            slide(dx, dy): Promise (root moves one tile when done)
//   createBridge(tiles, q)     cut(): Promise; reset()                  (grid frame)
//   createBonePile(q)          reassemble(): Promise; reset()
//   createRitualCircle(q)      progress(0..1); break(): Promise; reset()
//   createEliteAura(trait, q)  parent `root` to a figure's base                   (eliteAura.ts)

import * as THREE from 'three';
import { Rate } from '../fx/particles';
import type { LightAnchor, Quality } from '../types';
import { flameFlicker, type FlameSpec } from './flame';
import { addBone, addCandle, addSkull, box, cached, chipBlock, cyl, extrude, instance, Kit, lathe, mtx, rbox, rock, sphere, T, torus, tube } from './kit';
import { mat } from './kitMaterials';
import { clamp01, rand, rng, smooth01, span } from '../../lib/math';
import { modelsReducedMotion } from './motion';
import { cachedGeo, ownTex } from './kitCache';
import { base, budget, type Debris, count, decal, decalMaterial, disposeBase, emit, flamesOf, fxDust, fxEmber, fxSmoke, fxSpark, glowSprite, poolOf, scorchTex, stepDebris, type SetPiece, tickBase, type Tile } from './pieceKit';
import { crackTex, ringTex } from './setpieceKit';

// ================================================================ powder barrel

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

/** Barrel radius at height y (0..0.5). */
const barrelR = (y: number) => 0.168 + 0.046 * Math.sin((Math.PI * y) / 0.5);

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

export function createBarrel(quality: Quality = 'medium'): BarrelProp {
  const HB = 0.5;
  const fusePts: Array<[number, number, number]> = [
    [0.07, HB + 0.01, 0.03],
    [0.08, HB + 0.07, 0.05],
    [0.12, HB + 0.11, 0.03],
    [0.165, HB + 0.09, -0.02],
    [0.18, HB + 0.05, -0.04],
  ];
  const c = cached('sp:barrel', quality, (k) => {
    const seg = k.seg(14, 20, 26);
    const prof: Array<[number, number]> = [[0, 0.005]];
    for (let i = 0; i <= 10; i++) {
      const y = (i / 10) * HB;
      prof.push([barrelR(y), y]);
    }
    prof.push([0.15, HB], [0.15, HB - 0.015], [0, HB - 0.015]);
    // staves: lathe UVs (u around, v up), twelve seams round, the grain stretched along the height
    const body = lathe(prof, seg);
    const uv = body.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 0.3);
    k.add('wood', body, { uv: false });
    k.add('wood', T(cyl(0.152, 0.152, 0.006, seg), 0, HB - 0.012, 0), { uv: 3 });
    for (const y of [0.04, 0.14, 0.36, 0.46]) k.add('blackiron', T(torus(barrelR(y) + 0.002, 0.009, 4, seg), 0, y, 0, Math.PI / 2, 0, 0, 1, 1, 1.9));
    k.add('wood', T(cyl(0.025, 0.025, 0.022, 8), 0.07, HB, 0.03));
    k.add('rope', tube(fusePts, 0.0065, 12, 5));
    k.add('soot', T(sphere(0.009, 6, 4), ...fusePts[fusePts.length - 1]));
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
  const markGeo = cachedGeo('sp:barrel_mark', () => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 6; i++) {
      const y = 0.15 + (i / 6) * 0.22;
      pts.push(new THREE.Vector2(barrelR(y) + 0.0035, y));
    }
    return new THREE.LatheGeometry(pts, 10, -0.62, 1.24);
  });
  const staveGeo = cachedGeo('sp:stave', () => {
    const g = new THREE.BoxGeometry(0.075, 0.46, 0.022, 1, 4, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / 0.23;
      p.setZ(i, p.getZ(i) + 0.035 * (1 - y * y));
    }
    g.computeVertexNormals();
    return g;
  });
  const hoopGeo = cachedGeo('sp:hoop', () => new THREE.TorusGeometry(0.2, 0.009, 4, 20).rotateX(Math.PI / 2).scale(1, 1.9, 1));
  const b = base('powder_barrel');
  const whole = new THREE.Group();
  b.root.add(whole);
  instance(c.parts, whole);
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
  const mark = new THREE.Mesh(markGeo, markMat);
  whole.add(mark);
  const back = new THREE.Mesh(markGeo, markMat);
  back.rotation.y = Math.PI;
  whole.add(back);
  // debris (hidden until the blast)
  const NS = 10;
  const staves = new THREE.InstancedMesh(staveGeo, mat('wood'), NS);
  staves.castShadow = true;
  staves.visible = false;
  staves.frustumCulled = false;
  b.root.add(staves);
  b.owned.push({ dispose: () => staves.dispose() });
  const hoops = [0, 1].map(() => {
    const h = new THREE.Mesh(hoopGeo, mat('blackiron'));
    h.castShadow = true;
    h.visible = false;
    b.root.add(h);
    return h;
  });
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
  const fuseCurve = new THREE.CatmullRomCurve3(fusePts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  let lit = false;
  let exploded = false;
  const dummy = new THREE.Object3D();
  let bits: Debris[] = [];
  const sputter = new Rate();
  const fusePos = new THREE.Vector3();
  const reset = () => {
    b.tasks.cancel();
    exploded = false;
    whole.visible = true;
    staves.visible = false;
    hoops.forEach((h) => (h.visible = false));
    scorch.visible = false;
    flash.material.opacity = 0;
    light.intensity = 0;
    add.clear();
    norm.clear();
  };
  const blast = () => {
    whole.visible = false;
    scorch.visible = true;
    staves.visible = true;
    const q = budget(quality);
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
    bits = [];
    for (let i = 0; i < NS; i++) {
      const a = (i / NS) * Math.PI * 2 + rand(-0.2, 0.2);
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
  };
  const stepBits = (dt: number, sink: number) => {
    bits.forEach((bt, i) => {
      stepDebris(bt, dt, i < NS ? 0.012 : 0.01, { settle: 1, bounce: 0.3, spinKeep: 0.4 });
      const y = bt.p.y - sink * 0.06;
      if (i < NS) {
        dummy.position.set(bt.p.x, y, bt.p.z);
        dummy.rotation.copy(bt.r);
        dummy.scale.setScalar(sink >= 1 ? 0 : 1);
        dummy.updateMatrix();
        staves.setMatrixAt(i, dummy.matrix);
      } else {
        const h = hoops[i - NS];
        h.position.set(bt.p.x, y, bt.p.z);
        h.rotation.copy(bt.r);
        if (bt.rest) h.rotation.set(0, bt.r.y, 0);
        h.visible = sink < 1;
      }
    });
    staves.instanceMatrix.needsUpdate = true;
    if (sink >= 1) staves.visible = false;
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
      const FUSE = 0.5;
      return b.tasks.play(D, (k, dt) => {
        const t = k * D;
        const q = budget(quality);
        if (t < FUSE) {
          fuseCurve.getPoint(1 - t / FUSE, fusePos);
          fuseGlow.position.copy(fusePos);
          fuseGlow.material.opacity = 0.9;
          for (let n = sputter.tick(dt, 60 * q); n > 0; n--) fxSpark(add, fusePos.x, fusePos.y, fusePos.z, rand(-0.8, 0.8), rand(0.3, 1.4), rand(-0.8, 0.8), 0.3);
          if (!modelsReducedMotion()) whole.position.set(rand(-1, 1) * 0.004 * (t / FUSE), 0, rand(-1, 1) * 0.004 * (t / FUSE));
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
        const tb = t - FUSE;
        flash.material.opacity = 0.75 * Math.max(0, 1 - tb / 0.25);
        flash.scale.setScalar(1.4 + tb * 3);
        light.intensity = 6 * Math.max(0, 1 - tb / 0.7) ** 2;
        scorchMat.opacity = Math.min(0.85, tb * 4);
        if (tb > 0.08 && tb < 0.7) for (let n = count(dt * 40 * q); n > 0; n--) fxSmoke(norm, rand(-0.3, 0.3), rand(0.2, 0.6), rand(-0.3, 0.3), 1.6, 0.06, 0.7);
        if (tb > 0.2 && tb < 1.4 && Math.random() < dt * 14 * q) fxEmber(add, rand(-0.5, 0.5), rand(0.05, 0.4), rand(-0.5, 0.5), 0.4);
        stepBits(dt, span(tb, 1.7, 2.35));
      });
    },
    update(dt, t) {
      tickBase(b, dt, t);
      if (lit && !b.tasks.busy && !exploded) {
        fusePos.set(...fusePts[fusePts.length - 1]);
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

// ================================================================ chandelier

export interface ChandelierProp extends SetPiece {
  light: LightAnchor;
  /** ~1.8 s: the chain lets go, the ring drops and crashes, candles scatter (two keep burning on the floor); the wreck stays. Ignored once fallen. */
  fall(): Promise<void>;
  /** Hanging again (previews). */
  reset(): void;
}

/**
 * An iron ring chandelier with six candles hanging over its tile. The ring hangs at 0.95
 * (just under the 1.15 walls, clear of the figures); its chain rises 1.4 above that and
 * darkens into the gloom, so from the board camera it reads as hanging from the dark.
 */
export function createChandelier(quality: Quality = 'medium'): ChandelierProp {
  const HANG = 0.95;
  const RING = 0.28;
  const N = 6;
  const ringParts = cached('sp:chandelier', quality, (k) => {
    const seg = k.seg(16, 24, 32);
    k.add('blackiron', T(torus(RING, 0.014, 5, seg), 0, 0, 0, Math.PI / 2, 0, 0));
    k.add('blackiron', T(torus(0.09, 0.01, 4, seg / 2), 0, 0, 0, Math.PI / 2, 0, 0));
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      k.add('blackiron', T(box(RING - 0.09, 0.012, 0.012), Math.cos(a) * (RING + 0.09) * 0.5, 0, Math.sin(a) * (RING + 0.09) * 0.5, 0, -a, 0));
      k.add(
        'iron',
        T(
          lathe(
            [
              [0, 0],
              [0.032, 0.002],
              [0.036, 0.014],
              [0.03, 0.014],
              [0, 0.007],
            ],
            k.seg(8, 10, 12),
          ),
          Math.cos(a) * RING,
          0.008,
          Math.sin(a) * RING,
        ),
      );
      k.add('blackiron', T(cyl(0.001, 0.008, 0.05, 5), Math.cos(a) * RING, -0.03, Math.sin(a) * RING, Math.PI, 0, 0));
    }
    k.add(
      'blackiron',
      lathe(
        [
          [0, -0.13],
          [0.012, -0.1],
          [0.03, -0.04],
          [0.02, 0],
          [0, 0.01],
        ],
        k.seg(8, 10, 12),
      ),
    );
    // three suspension chains to the hub
    const hub = new THREE.Vector3(0, 0.34, 0);
    for (let j = 0; j < 3; j++) {
      const a = (j / 3) * Math.PI * 2 + Math.PI / 6;
      const from = new THREE.Vector3(Math.cos(a) * RING, 0.01, Math.sin(a) * RING);
      addChain(k, from, hub, 'blackiron');
    }
    k.add(
      'blackiron',
      T(
        lathe(
          [
            [0, -0.02],
            [0.03, -0.01],
            [0.035, 0.02],
            [0.012, 0.04],
            [0, 0.05],
          ],
          10,
        ),
        0,
        0.33,
        0,
      ),
    );
  });
  const candleParts = cached('sp:chandelier_candles', quality, (k) => {
    const specs: FlameSpec[] = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      specs.push(addCandle(k, Math.cos(a) * RING, 0.02, Math.sin(a) * RING, 0.07 + ((i * 37) % 5) * 0.008, 0.016));
    }
    return specs;
  });
  const chainParts = cached('sp:chandelier_chain', quality, (k) => {
    addChain(k, new THREE.Vector3(0, 0.38, 0), new THREE.Vector3(0, 1.8, 0), 'tintm', (y) => {
      const v = 0.42 * (1 - THREE.MathUtils.smoothstep(y, 0.5, 1.6)) + 0.012;
      return [v, v, v * 1.05];
    });
  });
  const looseParts = cached('sp:loose_candle', quality, (k) => {
    k.add(
      'iron',
      lathe(
        [
          [0, 0],
          [0.032, 0.002],
          [0.036, 0.014],
          [0.03, 0.014],
          [0, 0.007],
        ],
        k.seg(8, 10, 12),
      ),
    );
    return addCandle(k, 0, 0.008, 0, 0.08, 0.016);
  });
  const coilParts = cached('sp:chain_coil', quality, (k) => {
    const r = rng(5);
    const n = k.seg(10, 18, 26);
    const ws = k.seg(4, 6, 8);
    for (let i = 0; i < n; i++) {
      const a = i * 0.9;
      const d = 0.03 + i * 0.006;
      k.add('blackiron', T(torus(0.016, 0.004, 4, ws), 0.12 + Math.cos(a) * d, 0.008 + (i % 3) * 0.004, 0.1 + Math.sin(a) * d, Math.PI / 2 + (r() - 0.5) * 0.6, a, (i % 2) * 1.2), {
        uv: 6,
      });
    }
  });
  const b = base('chandelier');
  const pivot = new THREE.Group();
  pivot.position.y = HANG + 1.8;
  b.root.add(pivot);
  const hang = new THREE.Group();
  hang.position.y = -1.8;
  pivot.add(hang);
  instance(ringParts.parts, hang);
  const candles = new THREE.Group();
  instance(candleParts.parts, candles);
  hang.add(candles);
  flamesOf(b, candleParts.data, candles);
  const chain = new THREE.Group();
  instance(chainParts.parts, chain);
  hang.add(chain);
  const coil = new THREE.Group();
  instance(coilParts.parts, coil);
  coil.visible = false;
  b.root.add(coil);
  const loose = candleParts.data.map((s, i) => {
    const g = new THREE.Group();
    instance(looseParts.parts, g);
    g.visible = false;
    if (i % 3 === 0) {
      const sp = looseParts.data;
      flamesOf(b, [{ ...sp, seed: i * 1.3 }], g);
    }
    b.root.add(g);
    const piece: Debris & { g: THREE.Group; home: THREE.Vector3 } = { g, p: g.position, r: g.rotation, home: new THREE.Vector3(s.x, 0, s.z), v: new THREE.Vector3(), w: new THREE.Vector3(), rest: false };
    return piece;
  });
  const norm = poolOf(b, 100, 'normal');
  const add = poolOf(b, 200, 'add');
  const light: LightAnchor = { position: new THREE.Vector3(0, HANG + 0.12, 0), color: 0xffb060, intensity: 1.6, flicker: 0.6 };
  let fallen = false;
  let lightK = 1;
  const reset = () => {
    b.tasks.cancel();
    fallen = false;
    pivot.rotation.set(0, 0, 0);
    hang.position.set(0, -1.8, 0);
    hang.rotation.set(0, 0, 0);
    candles.visible = true;
    chain.visible = true;
    coil.visible = false;
    loose.forEach((l) => (l.g.visible = false));
    lightK = 1;
    light.position.y = HANG + 0.12;
  };
  return {
    root: b.root,
    light,
    reset,
    fall() {
      if (fallen || b.tasks.busy) return Promise.resolve();
      fallen = true;
      const REST = 0.03;
      const G = 14;
      const drop = HANG - REST;
      const tHit = Math.sqrt((2 * drop) / G);
      let hit = false;
      const D = 1.9;
      pivot.rotation.set(0, 0, 0);
      return b.tasks.play(D, (k, dt) => {
        const t = k * D;
        if (t < tHit) {
          hang.position.y = -1.8 - 0.5 * G * t * t;
          hang.rotation.z = t * 0.15;
          light.position.y = HANG + 0.12 - 0.5 * G * t * t;
          return;
        }
        if (!hit) {
          hit = true;
          candles.visible = false;
          chain.visible = false;
          coil.visible = true;
          const q = budget(quality);
          for (let i = 0; i < 22 * q + 4; i++) {
            const a = rand(0, Math.PI * 2);
            fxDust(norm, Math.cos(a) * RING, 0.03, Math.sin(a) * RING, Math.cos(a) * rand(0.6, 1.4), Math.sin(a) * rand(0.6, 1.4), 1.2);
          }
          for (let i = 0; i < 26 * q + 4; i++) {
            const a = rand(0, Math.PI * 2);
            fxSpark(add, Math.cos(a) * RING, 0.03, Math.sin(a) * RING, Math.cos(a) * rand(0.5, 2), rand(0.5, 2), Math.sin(a) * rand(0.5, 2), 0.4);
          }
          loose.forEach((l) => {
            l.g.visible = true;
            l.g.position.set(l.home.x, REST + 0.02, l.home.z);
            l.g.rotation.set(0, 0, 0);
            const out = l.home.clone().normalize();
            l.v.set(out.x * rand(0.7, 1.5), rand(1, 2.2), out.z * rand(0.7, 1.5));
            l.w.set(rand(-9, 9), rand(-4, 4), rand(-9, 9));
            l.rest = false;
          });
        }
        const tb = t - tHit;
        // the ring bounces once and settles tilted on its finial
        const bounce = Math.max(0, Math.sin(Math.min(1, tb / 0.28) * Math.PI)) * 0.05 * (modelsReducedMotion() ? 0.4 : 1);
        hang.position.y = -1.8 - drop + bounce + 0.06 * smooth01(span(tb, 0, 0.2));
        hang.rotation.z = 0.15 * tHit + (0.14 - 0.15 * tHit) * smooth01(span(tb, 0, 0.3));
        hang.rotation.x = -0.12 * smooth01(span(tb, 0, 0.35));
        lightK = 1 - smooth01(span(tb, 0, 0.25)) * 0.65;
        light.position.y = 0.2;
        for (const l of loose) stepDebris(l, dt, 0.016, { settle: 0.9, bounce: 0.35 });
        if (k >= 1) {
          for (const l of loose) {
            l.rest = true;
            l.g.position.y = 0.016;
            l.g.rotation.set(Math.PI / 2, l.g.rotation.y, 0);
          }
        }
      });
    },
    update(dt, t) {
      tickBase(b, dt, t);
      if (!fallen && !modelsReducedMotion()) {
        pivot.rotation.z = Math.sin(t * 0.7) * 0.012;
        pivot.rotation.x = Math.sin(t * 0.53 + 1) * 0.008;
      }
      light.intensity = 1.6 * lightK * flameFlicker(t, 5.1);
    },
    dispose() {
      disposeBase(b);
    },
  };
}

/** A chain of alternating oval links from a to b. */
function addChain(k: Kit, a: THREE.Vector3, b2: THREE.Vector3, key: string, shade?: (y: number) => [number, number, number]) {
  const dir = b2.clone().sub(a);
  const len = dir.length();
  dir.normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  if (k.q === 'low') {
    const g = cyl(0.006, 0.006, len, 4);
    g.applyQuaternion(q);
    g.translate((a.x + b2.x) / 2, (a.y + b2.y) / 2, (a.z + b2.z) / 2);
    k.add(key, g, shade ? { shade: (_x, y) => shade(y) } : {});
    return;
  }
  const step = 0.026;
  const n = Math.max(1, Math.floor(len / step));
  const ws = k.seg(4, 5, 6);
  for (let i = 0; i < n; i++) {
    const g = new THREE.TorusGeometry(0.012, 0.0035, 3, ws);
    g.scale(0.75, 1.25, 1);
    if (i % 2) g.rotateY(Math.PI / 2);
    g.applyQuaternion(q);
    const p = a.clone().addScaledVector(dir, (i + 0.5) * (len / n));
    g.translate(p.x, p.y, p.z);
    k.add(key, g, shade ? { shade: (_x, y) => shade(y), uv: 6 } : { uv: 6 });
  }
}

// ================================================================ lever

export interface LeverProp extends SetPiece {
  /** ~0.5 s throw with a clunk; resolves when it has locked. */
  pull(on: boolean): Promise<void>;
  /** Snap to a state without animation. */
  setOn(on: boolean): void;
  readonly on: boolean;
}

export function createLever(quality: Quality = 'medium'): LeverProp {
  const PY = 0.17;
  const baseParts = cached('sp:lever_base', quality, (k) => {
    k.add('stoneDark', T(chipBlock(k, 0.36, 0.12, 0.28, 4, 0.02), 0, 0.06, 0));
    k.add('stone', T(chipBlock(k, 0.3, 0.03, 0.22, 9, 0.01), 0, 0.135, 0));
    k.add('blackiron', T(rbox(k, 0.22, 0.012, 0.12, 0.004), 0, 0.155, 0));
    k.add('void', T(box(0.17, 0.004, 0.03), 0, 0.162, 0));
    for (const s of [-1, 1]) {
      const sh = new THREE.Shape();
      sh.moveTo(-0.06, 0);
      sh.lineTo(0.06, 0);
      sh.lineTo(0.03, 0.06);
      sh.lineTo(-0.03, 0.06);
      sh.closePath();
      const g = extrude(sh, 0.014, 0.003, 1, 1);
      k.add('blackiron', T(g, 0, 0.15, s * 0.032));
      if (k.q !== 'low') k.add('iron', T(sphere(0.012, 8, 6), 0, PY, s * 0.042, 0, 0, 0, 1, 1, 0.6));
    }
    if (k.q !== 'low')
      for (const [x, z] of [
        [-0.12, -0.08],
        [0.12, -0.08],
        [-0.12, 0.08],
        [0.12, 0.08],
      ])
        k.add('iron', T(sphere(0.009, 6, 4), x, 0.156, z, 0, 0, 0, 1, 0.5, 1));
  });
  const armParts = cached('sp:lever_arm', quality, (k) => {
    k.add('iron', T(cyl(0.014, 0.017, 0.4, k.seg(6, 8, 10)), 0, 0.2, 0));
    k.add('leather|#3a2618', T(cyl(0.022, 0.022, 0.11, k.seg(6, 8, 10)), 0, 0.33, 0));
    if (k.q !== 'low') for (const y of [0.285, 0.375]) k.add('blackiron', T(torus(0.022, 0.004, 4, 10), 0, y, 0, Math.PI / 2, 0, 0));
    k.add('blackiron', T(sphere(0.03, k.seg(8, 10, 12), 8), 0, 0.41, 0));
    k.add('blackiron', T(cyl(0.016, 0.016, 0.08, 8), 0, 0, 0, Math.PI / 2, 0, 0));
  });
  const b = base('lever');
  // built at miniature scale, shown a size up so it reads from the board camera
  const inner = new THREE.Group();
  inner.scale.setScalar(1.45);
  b.root.add(inner);
  instance(baseParts.parts, inner);
  const arm = new THREE.Group();
  arm.position.y = PY;
  instance(armParts.parts, arm);
  inner.add(arm);
  // state runes on the front face: dim when off, ember when on
  const runeMat = new THREE.MeshStandardMaterial({ color: '#2a1a12', emissive: new THREE.Color('#ff7a2a'), emissiveIntensity: 0.05, roughness: 0.6 });
  b.owned.push(runeMat);
  const runeGeo = cachedGeo('sp:lever_rune', () => {
    const k = new Kit('medium');
    k.add('tint', T(box(0.012, 0.06, 0.004), 0, 0, 0));
    k.add('tint', T(box(0.04, 0.01, 0.004), 0, 0.018, 0, 0, 0, 0.6));
    k.add('tint', T(box(0.04, 0.01, 0.004), 0, -0.012, 0, 0, 0, -0.6));
    return k.build()[0].geo;
  });
  const rune = new THREE.Mesh(runeGeo, runeMat);
  rune.position.set(0, 0.065, 0.142);
  inner.add(rune);
  const norm = poolOf(b, 30, 'normal', inner);
  const add = poolOf(b, 40, 'add', inner);
  const ANG = 0.6;
  let on = false;
  let glow = 0;
  const setOn = (v: boolean) => {
    b.tasks.cancel();
    on = v;
    arm.rotation.z = v ? -ANG : ANG;
    glow = v ? 1 : 0;
  };
  setOn(false);
  return {
    root: b.root,
    get on() {
      return on;
    },
    setOn,
    pull(v: boolean) {
      if (v === on && !b.tasks.busy) return Promise.resolve();
      b.tasks.cancel();
      const from = arm.rotation.z;
      const to = v ? -ANG : ANG;
      on = v;
      let clunk = false;
      return b.tasks.play(0.55, (k) => {
        // back-eased throw with a small overshoot, then a settle
        const s = 1.6;
        const e =
          k < 0.75
            ? (() => {
                const x = k / 0.75;
                return 1 + (s + 1) * (x - 1) ** 3 + s * (x - 1) ** 2;
              })()
            : 1 + Math.sin((k - 0.75) * 40) * 0.03 * (1 - k) * 4 * (modelsReducedMotion() ? 0 : 1);
        arm.rotation.z = from + (to - from) * e;
        glow = v ? smooth01(span(k, 0.6, 1)) : 1 - smooth01(span(k, 0, 0.3));
        if (!clunk && k >= 0.75) {
          clunk = true;
          for (let i = 0; i < 6; i++) fxDust(norm, rand(-0.15, 0.15), 0.12, rand(-0.12, 0.12), rand(-0.2, 0.2), rand(-0.2, 0.2), 0.45);
          for (let i = 0; i < 8; i++) fxSpark(add, 0, PY, 0, rand(-0.8, 0.8), rand(0.4, 1.2), rand(-0.8, 0.8), 0.25);
        }
      });
    },
    update(dt, t) {
      tickBase(b, dt, t);
      runeMat.emissiveIntensity = 0.05 + glow * (1.6 + (modelsReducedMotion() ? 0 : 0.3 * Math.sin(t * 3)));
    },
    dispose() {
      disposeBase(b);
    },
  };
}

// ================================================================ warden statue

export interface StatueProp extends SetPiece {
  /**
   * ~1.2 s of grinding, juddering motion one tile along (dx, dy) (local x, z; |dx| + |dy| = 1),
   * dust boiling from the base and scrape marks behind; resolves once the dust has settled
   * (~1.9 s), and at that moment `root.position` has moved by (dx, 0, dy).
   */
  slide(dx: number, dy: number): Promise<void>;
}

export function createStatue(quality: Quality = 'medium'): StatueProp {
  const c = cached('sp:statue', quality, (k) => {
    k.add('stoneDark', T(chipBlock(k, 0.82, 0.16, 0.82, 21, 0.025), 0, 0.08, 0));
    k.add('stone', T(chipBlock(k, 0.66, 0.06, 0.66, 22, 0.015), 0, 0.19, 0));
    k.add('paint|#3d4a2a|0.95', T(chipBlock(k, 0.6, 0.012, 0.05, 23, 0.01), 0.02, 0.163, 0.38));
    const Y = 0.22;
    const seg = k.seg(10, 14, 18);
    // robe: a lathe with deep folds that fade towards the shoulders
    const prof: Array<[number, number]> = [
      [0, 0],
      [0.25, 0],
      [0.245, 0.03],
      [0.21, 0.2],
      [0.18, 0.38],
      [0.17, 0.5],
      [0.14, 0.56],
      [0.07, 0.6],
      [0, 0.61],
    ];
    const robe = lathe(prof, seg * 2).toNonIndexed();
    const p = robe.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const a = Math.atan2(z, x);
      const fold = 1 + 0.07 * Math.sin(a * 7) * Math.max(0, 1 - y / 0.5);
      p.setXYZ(i, x * fold, y, z * fold * 0.85);
    }
    robe.computeVertexNormals();
    k.add('sp:carved', T(robe, 0, Y, 0));
    // mantle over the shoulders
    k.add('sp:carved', T(sphere(0.2, seg, 8), 0, Y + 0.52, -0.005, 0, 0, 0, 1.05, 0.42, 0.8));
    // hood with a dark, empty face
    k.add('sp:carved', T(sphere(0.12, seg, 10), 0, Y + 0.66, -0.01, -0.15, 0, 0, 1, 1.12, 1.08));
    k.add('sp:carved', T(cyl(0.0, 0.06, 0.12, 8), 0, Y + 0.78, -0.06, -0.7, 0, 0));
    k.add('stoneBlack', T(sphere(0.08, 10, 8), 0, Y + 0.64, 0.095, -0.15, 0, 0, 0.8, 0.95, 0.5));
    // arms to the hands resting on the sword's pommel
    for (const s of [-1, 1]) {
      k.between('sp:carved', { x: s * 0.16, y: Y + 0.5, z: 0.02 }, { x: s * 0.06, y: Y + 0.36, z: 0.17 }, (len) => cyl(0.045, 0.06, len, 8));
      k.add('sp:carved', T(sphere(0.042, 8, 6), s * 0.035, Y + 0.36, 0.19));
    }
    // greatsword planted point-down in front
    k.add('stoneDark', T(box(0.05, 0.36, 0.014), 0, Y + 0.12, 0.215));
    k.add('stoneDark', T(box(0.18, 0.024, 0.032), 0, Y + 0.31, 0.205));
    k.add('stone', T(cyl(0.013, 0.013, 0.07, 6), 0, Y + 0.35, 0.2));
    k.add('stone', T(sphere(0.022, 8, 6), 0, Y + 0.395, 0.2));
    // a carved band of marks on the plinth front
    for (let i = 0; i < 5; i++) k.add('soot', T(box(0.012, 0.06, 0.004), -0.16 + i * 0.08, 0.08, 0.412, 0, 0, (i % 2 ? 1 : -1) * 0.3));
  });
  const b = base('statue');
  const body = new THREE.Group();
  instance(c.parts, body);
  b.root.add(body);
  const scrapeMat = decalMaterial(
    ownTex('sp:scrape', 64, (cx, s) => {
      const r = rng(8);
      for (let i = 0; i < 9; i++) {
        const x = 4 + r() * (s - 8);
        cx.fillStyle = `rgba(200,190,170,${0.25 + r() * 0.35})`;
        cx.fillRect(x, 0, 1 + r() * 2, s);
      }
    }),
    '#ffffff',
    false,
    0,
  );
  b.owned.push(scrapeMat);
  const scrape = new THREE.Mesh(
    cachedGeo('sp:scrape_geo', () => new THREE.PlaneGeometry(0.76, 1).rotateX(-Math.PI / 2)),
    scrapeMat,
  );
  scrape.position.y = 0.005;
  scrape.visible = false;
  scrape.renderOrder = 1;
  b.root.add(scrape);
  const norm = poolOf(b, 160, 'normal');
  const dust = new Rate();
  return {
    root: b.root,
    slide(dx: number, dy: number) {
      if (b.tasks.busy) return Promise.resolve();
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uz = dy / len;
      const MOVE = 1.2;
      scrape.visible = true;
      scrape.rotation.y = Math.atan2(ux, uz);
      return b.tasks
        .play(1.9, (k, dt) => {
          const t = k * 1.9;
          const m = span(t, 0, MOVE);
          // grinding: progress in uneven shoves
          const jerk = modelsReducedMotion() ? smooth01(m) : smooth01(m) * 0.85 + 0.15 * (m - Math.sin(m * Math.PI * 6) / (Math.PI * 6));
          body.position.set(dx * jerk, 0, dy * jerk);
          const shake = modelsReducedMotion() || m >= 1 ? 0 : 0.012 * Math.sin(t * 47);
          body.rotation.set(uz * shake, 0, -ux * shake);
          scrape.position.set((dx * jerk) / 2, 0.005, (dy * jerk) / 2);
          scrape.scale.set(1, 1, Math.max(0.001, jerk * len));
          scrapeMat.opacity = 0.5 * Math.min(1, m * 3) * (1 - span(t, 1.5, 1.9));
          if (m > 0 && m < 1) {
            for (let n = dust.tick(dt, 45 * budget(quality)); n > 0; n--) {
              const side = rand(-0.4, 0.4);
              const front = Math.random() < 0.65 ? 0.42 : -0.42;
              fxDust(
                norm,
                body.position.x + ux * front + uz * side,
                0.03,
                body.position.z + uz * front + ux * side,
                ux * rand(0.1, 0.5) + uz * rand(-0.3, 0.3),
                uz * rand(0.1, 0.5) + ux * rand(-0.3, 0.3),
                1,
              );
            }
          }
        })
        .then(() => {
          // re-root: the statue now stands on its new tile
          const off = new THREE.Vector3(dx, 0, dy).multiply(b.root.scale).applyQuaternion(b.root.quaternion);
          b.root.position.add(off);
          body.position.set(0, 0, 0);
          body.rotation.set(0, 0, 0);
          scrape.visible = false;
          norm.clear();
        });
    },
    update(dt, t) {
      tickBase(b, dt, t);
    },
    dispose() {
      disposeBase(b);
    },
  };
}

// ================================================================ rope bridge

export interface BridgeProp extends SetPiece {
  /** ~1.6 s: the ropes snap at the posts, the planks fall away into the pit (middle first); the posts and rope ends remain. */
  cut(): Promise<void>;
  /** Whole again (previews). */
  reset(): void;
  readonly intact: boolean;
}

/**
 * A rope-and-plank bridge over a straight line of chasm tiles (grid frame), anchored to two
 * posts on the rim beyond each end. The deck sags slightly below the floor at mid-span.
 */
export function createBridge(tiles: Tile[], quality: Quality = 'medium'): BridgeProp {
  const sorted = [...tiles].sort((a, c) => a[0] - c[0] || a[1] - c[1]);
  const first = sorted[0] ?? [0, 0];
  const last = sorted[sorted.length - 1] ?? first;
  const alongX = sorted.length < 2 || first[1] === last[1];
  const n = Math.max(1, sorted.length);
  const L = n + 0.3; // between the posts
  const HW = 0.28;
  const dip = Math.min(0.13, 0.04 * n);
  const sag = (s: number) => 0.02 - dip * (1 - (2 * s - 1) ** 2);
  const handY = (s: number) => 0.36 - 0.1 * (1 - (2 * s - 1) ** 2) * Math.min(1, n * 0.4);
  const ropes = cached(`sp:bridge_ropes:${n}`, quality, (k) => {
    const N = k.seg(8, 14, 20) + n * 4;
    for (const z of [-HW, HW]) {
      const foot: Array<[number, number, number]> = [];
      const hand: Array<[number, number, number]> = [];
      for (let i = 0; i <= N; i++) {
        const s = i / N;
        foot.push([s * L, sag(s) - 0.012, z]);
        hand.push([s * L, handY(s), z * 1.05]);
      }
      // end runs up to the post heads
      k.add('rope', tube(foot, 0.012, N, 5));
      k.add('rope', tube(hand, 0.012, N, 5));
      const ties = Math.round(L / 0.3);
      for (let i = 1; i < ties; i++) {
        const s = i / ties;
        k.between('rope', { x: s * L, y: sag(s), z }, { x: s * L, y: handY(s), z: z * 1.05 }, (len) => cyl(0.005, 0.005, len, 4));
      }
    }
  });
  // one end's pair of posts at x = 0 (the stakes on the outer side, -X)
  const posts = cached('sp:bridge_posts', quality, (k) => {
    for (const z of [-HW, HW]) {
      const zz = z * 1.05;
      k.add('wood', T(cyl(0.034, 0.04, 0.46, k.seg(6, 8, 10)), 0, 0.23, zz), { swap: true });
      k.add('wood', T(cyl(0.0, 0.036, 0.05, k.seg(6, 8, 10)), 0, 0.485, zz));
      for (const y of [0.04, 0.36]) k.add('rope', T(torus(0.042, 0.01, 4, 10), 0, y, zz, Math.PI / 2, 0, 0));
      k.add('stoneDark', T(rock(z > 0 ? 3 : 1, 0.06, 0, 0.3), -0.08, 0.02, zz + 0.04, 0, 0, 0, 1, 0.5, 1));
    }
  });
  const plankGeo = cachedGeo('sp:plank', () => {
    const k = new Kit('medium');
    k.add('wood', rbox(k, 0.11, 0.024, 0.6, 0.006), { uv: 1.4, swap: true });
    return k.build()[0].geo;
  });
  const b = base('rope_bridge');
  // local frame: span along +X from the start post (x = 0) to the end post (x = L)
  const frame = new THREE.Group();
  const startPos = alongX ? new THREE.Vector3(first[0] - 0.65, 0, first[1]) : new THREE.Vector3(first[0], 0, first[1] - 0.65);
  frame.position.copy(startPos);
  frame.rotation.y = alongX ? 0 : -Math.PI / 2;
  b.root.add(frame);
  const ropeMesh = new THREE.Group();
  instance(ropes.parts, ropeMesh);
  frame.add(ropeMesh);
  for (const end of [0, 1]) {
    const g = new THREE.Group();
    g.position.x = end ? L : 0;
    g.rotation.y = end ? Math.PI : 0;
    instance(posts.parts, g);
    frame.add(g);
  }
  const NP = Math.round((L - 0.12) / 0.15);
  const planks = new THREE.InstancedMesh(plankGeo, mat('wood'), NP);
  planks.castShadow = true;
  planks.receiveShadow = true;
  planks.frustumCulled = false;
  frame.add(planks);
  b.owned.push({ dispose: () => planks.dispose() });
  const r = rng(n * 13 + first[0] * 3 + first[1]);
  interface Pl {
    p: THREE.Vector3;
    r: THREE.Euler;
    v: THREE.Vector3;
    w: THREE.Vector3;
    delay: number;
    show: boolean;
  }
  const pl: Pl[] = [];
  for (let i = 0; i < NP; i++) {
    const s = (i + 0.5) / NP;
    const x = 0.06 + s * (L - 0.12);
    const missing = n > 1 && r() < 0.06;
    pl.push({
      p: new THREE.Vector3(x, sag(x / L) + 0.012, (r() - 0.5) * 0.04),
      r: new THREE.Euler((r() - 0.5) * 0.05, (r() - 0.5) * 0.12, (r() - 0.5) * 0.06),
      v: new THREE.Vector3(),
      w: new THREE.Vector3(),
      delay: Math.abs(s - 0.5) * 0.5 + r() * 0.1,
      show: !missing,
    });
  }
  const home = pl.map((q) => ({ p: q.p.clone(), r: q.r.clone() }));
  const dummy = new THREE.Object3D();
  const writePlanks = () => {
    pl.forEach((q, i) => {
      dummy.position.copy(q.p);
      dummy.rotation.copy(q.r);
      dummy.scale.setScalar(q.show && q.p.y > -1.6 ? 1 : 0);
      dummy.updateMatrix();
      planks.setMatrixAt(i, dummy.matrix);
    });
    planks.instanceMatrix.needsUpdate = true;
  };
  writePlanks();
  // dangling rope ends (after the cut): pivots at the post heads/feet, hanging into the pit
  // from the post to the rim edge, then down the pit wall
  const tailGeo = (hand: boolean) =>
    cachedGeo(`sp:rope_tail:${hand}`, () =>
      tube(
        hand
          ? [
              [0, 0, 0],
              [0.08, -0.12, 0],
              [0.17, -0.34, 0.01],
              [0.2, -0.6, 0],
              [0.19, -0.95, 0.01],
            ]
          : [
              [0, 0, 0],
              [0.1, 0.0, 0],
              [0.17, -0.05, 0.01],
              [0.2, -0.3, 0],
              [0.19, -0.6, 0.01],
            ],
        0.011,
        12,
        5,
      ),
    );
  const tails: Array<{ g: THREE.Mesh }> = [];
  for (const end of [0, 1]) {
    for (const z of [-HW, HW]) {
      for (const hand of [false, true]) {
        const m = new THREE.Mesh(tailGeo(hand), mat('rope'));
        m.castShadow = true;
        m.position.set(end ? L : 0, hand ? handY(0) : 0.02, hand ? z * 1.05 : z);
        m.rotation.y = end ? Math.PI : 0;
        m.visible = false;
        frame.add(m);
        tails.push({ g: m });
      }
    }
  }
  const norm = poolOf(b, 80, 'normal', frame);
  let intact = true;
  const reset = () => {
    b.tasks.cancel();
    intact = true;
    ropeMesh.visible = true;
    tails.forEach((t) => (t.g.visible = false));
    pl.forEach((q, i) => {
      q.p.copy(home[i].p);
      q.r.copy(home[i].r);
    });
    writePlanks();
  };
  return {
    root: b.root,
    get intact() {
      return intact;
    },
    reset,
    cut() {
      if (!intact || b.tasks.busy) return Promise.resolve();
      intact = false;
      ropeMesh.visible = false;
      tails.forEach((t) => {
        t.g.visible = true;
        t.g.rotation.z = 1.35;
      });
      for (const x of [0.1, L - 0.1]) for (let i = 0; i < 6 * budget(quality); i++) fxDust(norm, x, 0.1, rand(-0.3, 0.3), 0, 0, 0.5);
      pl.forEach((q) => {
        q.v.set(rand(-0.2, 0.2), rand(0, 0.4), rand(-0.3, 0.3));
        q.w.set(rand(-4, 4), rand(-2, 2), rand(-5, 5));
      });
      return b.tasks.play(1.7, (k, dt) => {
        const t = k * 1.7;
        // rope ends whip down and swing against the rim
        tails.forEach((tl, i) => {
          const a = smooth01(span(t, 0, 0.45));
          const swing = modelsReducedMotion() ? 0 : Math.sin(t * 9 + i) * 0.15 * (1 - span(t, 0.4, 1.6));
          // starts stretched along the span, falls back against the rim
          tl.g.rotation.z = (1 - a) * 1.35 + swing * a;
        });
        pl.forEach((q) => {
          if (t < q.delay) {
            q.p.y = q.p.y + (modelsReducedMotion() ? 0 : Math.sin(t * 50) * 0.0008);
            return;
          }
          q.v.y -= 9.8 * dt;
          q.p.addScaledVector(q.v, dt);
          q.r.x += q.w.x * dt;
          q.r.y += q.w.y * dt;
          q.r.z += q.w.z * dt;
        });
        writePlanks();
      });
    },
    update(dt, t) {
      tickBase(b, dt, t);
    },
    dispose() {
      disposeBase(b);
    },
  };
}

// ================================================================ bone pile

export interface BonePileProp extends SetPiece {
  /** ~1.1 s: the bones lift, swirl and gather upward into a standing frame, then vanish in a pale flash (show the skeleton figure when it resolves). */
  reassemble(): Promise<void>;
  /** Scattered again (previews). */
  reset(): void;
}

export function createBonePile(quality: Quality = 'medium'): BonePileProp {
  const boneGeo = cached('sp:bone_unit', quality, (k) => addBone(k, [0, -0.5, 0], [0, 0.5, 0], 0.16)).parts[0].geo;
  const ribGeo = cachedGeo('sp:rib', () => new THREE.TorusGeometry(0.07, 0.008, 4, 10, Math.PI * 0.9));
  const skull = cached('sp:skull', quality, (k) => addSkull(k, mtx(0, 0, 0, 0, 0, 0, 1.15)));
  const pelvis = cached('sp:pelvis', quality, (k) => {
    k.add('bone', T(sphere(0.05, 10, 6), 0, 0, 0, 0, 0, 0, 1.4, 0.6, 0.8));
    for (const s of [-1, 1]) k.add('bone', T(sphere(0.035, 8, 6), s * 0.05, 0.01, -0.01, 0, 0, s * 0.4, 1.2, 0.5, 0.9));
  });
  const b = base('bone_pile');
  // long bones: length via scale y (unit geometry spans y -0.5..0.5, thickness 0.16·s)
  const longs: Array<{ len: number; th: number; to: THREE.Vector3; toR: THREE.Euler }> = [
    { len: 0.2, th: 0.11, to: new THREE.Vector3(-0.05, 0.3, 0), toR: new THREE.Euler(0, 0, 0.05) }, // femurs
    { len: 0.2, th: 0.11, to: new THREE.Vector3(0.05, 0.3, 0), toR: new THREE.Euler(0, 0, -0.05) },
    { len: 0.18, th: 0.09, to: new THREE.Vector3(-0.055, 0.1, 0), toR: new THREE.Euler(0, 0, 0) }, // shins
    { len: 0.18, th: 0.09, to: new THREE.Vector3(0.055, 0.1, 0), toR: new THREE.Euler(0, 0, 0) },
    { len: 0.15, th: 0.08, to: new THREE.Vector3(-0.12, 0.5, 0), toR: new THREE.Euler(0, 0, 0.2) }, // arms
    { len: 0.15, th: 0.08, to: new THREE.Vector3(0.12, 0.5, 0), toR: new THREE.Euler(0, 0, -0.2) },
    { len: 0.2, th: 0.09, to: new THREE.Vector3(0, 0.52, -0.02), toR: new THREE.Euler(0, 0, 0) }, // spine
  ];
  if (quality !== 'low') {
    longs.push({ len: 0.13, th: 0.07, to: new THREE.Vector3(-0.15, 0.36, 0.02), toR: new THREE.Euler(0.2, 0, 0.1) });
    longs.push({ len: 0.13, th: 0.07, to: new THREE.Vector3(0.15, 0.36, 0.02), toR: new THREE.Euler(0.2, 0, -0.1) });
  }
  const bones = new THREE.InstancedMesh(boneGeo, mat('bone'), longs.length);
  const ribs = new THREE.InstancedMesh(ribGeo, mat('bone'), 4);
  for (const m of [bones, ribs]) {
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    b.root.add(m);
    b.owned.push({ dispose: () => m.dispose() });
  }
  const skullG = new THREE.Group();
  instance(skull.parts, skullG);
  b.root.add(skullG);
  const pelvisG = new THREE.Group();
  instance(pelvis.parts, pelvisG);
  b.root.add(pelvisG);
  interface Piece {
    from: THREE.Vector3;
    fromQ: THREE.Quaternion;
    to: THREE.Vector3;
    toQ: THREE.Quaternion;
    scale: THREE.Vector3;
    delay: number;
    spin: number;
  }
  const r = rng(61);
  const lie = (x: number, z: number, h: number, yaw: number) => ({
    p: new THREE.Vector3(x, h, z),
    q: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, yaw, 0, 'YXZ')),
  });
  const pieces: Piece[] = [];
  longs.forEach((l, i) => {
    const a = r() * Math.PI * 2;
    const d = 0.08 + r() * 0.26;
    const f = lie(Math.cos(a) * d, Math.sin(a) * d, l.th * 0.08 + 0.008 + (i % 3) * 0.006, r() * Math.PI * 2);
    pieces.push({
      from: f.p,
      fromQ: f.q,
      to: l.to,
      toQ: new THREE.Quaternion().setFromEuler(l.toR),
      scale: new THREE.Vector3(l.th, l.len, l.th),
      delay: r() * 0.25,
      spin: r() * 4 - 2,
    });
  });
  for (let i = 0; i < 4; i++) {
    const a = r() * Math.PI * 2;
    const d = 0.1 + r() * 0.2;
    pieces.push({
      from: new THREE.Vector3(Math.cos(a) * d, 0.012, Math.sin(a) * d),
      fromQ: new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, r() * 6, 0, 'YXZ')),
      to: new THREE.Vector3(0, 0.44 + i * 0.035, 0.0),
      toQ: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, Math.PI * 0.05, 'YXZ')),
      scale: new THREE.Vector3(1, 1, 1).multiplyScalar(1 - i * 0.08),
      delay: 0.1 + r() * 0.2,
      spin: r() * 4 - 2,
    });
  }
  // skull and pelvis
  pieces.push({
    from: new THREE.Vector3(0.12, 0.0, -0.08),
    fromQ: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, 0.9, 0.5)),
    to: new THREE.Vector3(0, 0.62, 0.0),
    toQ: new THREE.Quaternion(),
    scale: new THREE.Vector3(1, 1, 1),
    delay: 0.3,
    spin: 1,
  });
  pieces.push({
    from: new THREE.Vector3(-0.1, 0.02, 0.1),
    fromQ: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, 1.2, 0)),
    to: new THREE.Vector3(0, 0.4, 0),
    toQ: new THREE.Quaternion(),
    scale: new THREE.Vector3(1, 1, 1),
    delay: 0.15,
    spin: -1,
  });
  const NL = longs.length;
  const dummy = new THREE.Object3D();
  const q = new THREE.Quaternion();
  const place = (k: number, t: number) => {
    pieces.forEach((pc, i) => {
      const e = smooth01(span(k, pc.delay / 1.0, Math.min(1, pc.delay + 0.65)));
      dummy.position.lerpVectors(pc.from, pc.to, e);
      // rise in an arc and swirl about the centre
      const lift = Math.sin(e * Math.PI) * 0.12;
      dummy.position.y += lift;
      if (!modelsReducedMotion() && e > 0 && e < 1) {
        const ang = (1 - e) * pc.spin * 1.4;
        const x = dummy.position.x;
        const z = dummy.position.z;
        dummy.position.x = x * Math.cos(ang) - z * Math.sin(ang);
        dummy.position.z = x * Math.sin(ang) + z * Math.cos(ang);
      }
      q.slerpQuaternions(pc.fromQ, pc.toQ, e);
      dummy.quaternion.copy(q);
      const jitter = e > 0 && e < 1 && !modelsReducedMotion() ? 1 + 0.03 * Math.sin(t * 30 + i) : 1;
      dummy.scale.copy(pc.scale).multiplyScalar(jitter);
      dummy.updateMatrix();
      if (i < NL) bones.setMatrixAt(i, dummy.matrix);
      else if (i < NL + 4) ribs.setMatrixAt(i - NL, dummy.matrix);
      else {
        const g = i === NL + 4 ? skullG : pelvisG;
        g.position.copy(dummy.position);
        g.quaternion.copy(dummy.quaternion);
      }
    });
    bones.instanceMatrix.needsUpdate = true;
    ribs.instanceMatrix.needsUpdate = true;
  };
  place(0, 0);
  const flash = glowSprite('#cfd8ff', 1.1, 0);
  flash.position.y = 0.4;
  b.root.add(flash);
  const add = poolOf(b, 160, 'add');
  const norm = poolOf(b, 60, 'normal');
  const swirl = new Rate();
  let gone = false;
  const show = (v: boolean) => {
    bones.visible = ribs.visible = skullG.visible = pelvisG.visible = v;
  };
  return {
    root: b.root,
    reset() {
      b.tasks.cancel();
      gone = false;
      show(true);
      flash.material.opacity = 0;
      place(0, 0);
    },
    reassemble() {
      if (gone || b.tasks.busy) return Promise.resolve();
      for (let i = 0; i < 10 * budget(quality); i++) fxDust(norm, rand(-0.3, 0.3), 0.02, rand(-0.3, 0.3), rand(-0.3, 0.3), rand(-0.3, 0.3), 0.7);
      let time = 0;
      return b.tasks.play(1.15, (k, dt) => {
        time += dt;
        const kk = Math.min(1, k / 0.92);
        place(kk, time);
        for (let n = swirl.tick(dt, 50 * budget(quality)); n > 0; n--) {
          const a = rand(0, Math.PI * 2);
          const rr = rand(0.15, 0.35);
          emit(add, {
            x: Math.cos(a) * rr,
            y: rand(0.02, 0.5),
            z: Math.sin(a) * rr,
            vy: rand(0.2, 0.6),
            ox: 0,
            oz: 0,
            spin: modelsReducedMotion() ? 0.5 : 3,
            radial: -0.2,
            life: rand(0.5, 0.9),
            size0: 0.03,
            size1: 0.01,
            r0: 0.9,
            g0: 1.0,
            b0: 1.5,
            r1: 0.4,
            g1: 0.4,
            b1: 0.7,
            fadeIn: 0.2,
            fadeOut: 0.5,
            flicker: 0.4,
          });
        }
        flash.material.opacity = k > 0.85 ? Math.sin(span(k, 0.85, 1) * Math.PI) * 0.8 : 0;
        if (k >= 0.97 && !gone) {
          gone = true;
          show(false);
        }
      });
    },
    update(dt, t) {
      tickBase(b, dt, t);
    },
    dispose() {
      disposeBase(b);
    },
  };
}

// ================================================================ ritual circle

export interface RitualCircleProp extends SetPiece {
  light: LightAnchor;
  /** 0 (faint, dormant) … 1 (blazing, about to complete): brightness, cinder rate and light smooth01 towards it. */
  progress(p: number): void;
  /** ~1.2 s: the circle cracks, flares, sputters and fades to a scorched ring. */
  break(): Promise<void>;
  /** Whole again at progress 0 (previews). */
  reset(): void;
}

function runeCircleTex(): THREE.Texture {
  // an original rune circle: double ring, seven angular marks, a seven-point star {7/3}, a core ring
  return ownTex('sp:runes', 512, (c, s) => {
    const r = rng(1337);
    const C = s / 2;
    c.translate(C, C);
    c.strokeStyle = '#fff';
    c.fillStyle = '#fff';
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.shadowColor = '#fff';
    c.shadowBlur = 8;
    const ring = (rad: number, w: number) => {
      c.lineWidth = w;
      c.beginPath();
      c.arc(0, 0, rad, 0, Math.PI * 2);
      c.stroke();
    };
    ring(C * 0.95, 6);
    ring(C * 0.78, 4);
    ring(C * 0.3, 4);
    // seven-point star polygon
    c.lineWidth = 4;
    c.beginPath();
    for (let i = 0; i <= 7; i++) {
      const a = ((i * 3) / 7) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(a) * C * 0.76;
      const y = Math.sin(a) * C * 0.76;
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
    // angular glyphs in the band between the rings
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 - Math.PI / 2 + Math.PI / 7;
      c.save();
      c.rotate(a + Math.PI / 2);
      c.translate(0, -C * 0.865);
      c.lineWidth = 3.5;
      c.beginPath();
      const strokes = 3 + Math.floor(r() * 3);
      c.moveTo(-10, 12);
      for (let k = 0; k < strokes; k++) c.lineTo((r() - 0.5) * 22, (r() - 0.5) * 22);
      c.stroke();
      c.beginPath();
      c.arc((r() - 0.5) * 10, (r() - 0.5) * 10, 3, 0, Math.PI * 2);
      c.fill();
      c.restore();
      // tick marks on the outer ring
      for (let j = 0; j < 4; j++) {
        const b = a + (j - 1.5) * 0.09;
        c.lineWidth = 2.5;
        c.beginPath();
        c.moveTo(Math.cos(b) * C * 0.95, Math.sin(b) * C * 0.95);
        c.lineTo(Math.cos(b) * C * 0.99, Math.sin(b) * C * 0.99);
        c.stroke();
      }
    }
    // dots at the star's points and a core mark
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 - Math.PI / 2;
      c.beginPath();
      c.arc(Math.cos(a) * C * 0.76, Math.sin(a) * C * 0.76, 7, 0, Math.PI * 2);
      c.fill();
    }
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(0, -C * 0.18);
    c.lineTo(C * 0.12, C * 0.1);
    c.lineTo(-C * 0.12, C * 0.1);
    c.closePath();
    c.stroke();
  });
}

export function createRitualCircle(quality: Quality = 'medium'): RitualCircleProp {
  const b = base('ritual_circle');
  const ashMat = decalMaterial(scorchTex(), '#ffffff', false, 0.55);
  const runeMat = decalMaterial(runeCircleTex(), '#c8361e', true, 1);
  const crackMat = decalMaterial(crackTex(23), '#ffb347', true, 0);
  const glowMat = decalMaterial(ringTex(), '#ff4a1a', true, 0.3);
  b.owned.push(ashMat, runeMat, crackMat, glowMat);
  b.root.add(decal(1.0, ashMat, 0.003, 1));
  const glow = decal(1.05, glowMat, 0.005, 2);
  b.root.add(glow);
  const runes = decal(0.9, runeMat, 0.007, 3);
  b.root.add(runes);
  const cracks = decal(0.95, crackMat, 0.009, 4);
  b.root.add(cracks);
  const add = poolOf(b, 220, 'add');
  const norm = poolOf(b, 60, 'normal');
  const light: LightAnchor = { position: new THREE.Vector3(0, 0.25, 0), color: 0xff4a2a, intensity: 0.2, flicker: 0.3 };
  const base0 = new THREE.Color('#c8361e');
  const hot = new THREE.Color('#ff8a3a');
  let target = 0;
  let p = 0;
  let fade = 1;
  let broken = false;
  let flick = 0;
  const cinders = new Rate();
  return {
    root: b.root,
    light,
    progress(v) {
      target = clamp01(v);
    },
    reset() {
      b.tasks.cancel();
      broken = false;
      fade = 1;
      target = p = 0;
      flick = 0;
      crackMat.opacity = 0;
      ashMat.opacity = 0.55;
    },
    break() {
      if (broken || b.tasks.busy) return Promise.resolve();
      broken = true;
      const q = budget(quality);
      for (let i = 0; i < 30 * q + 5; i++) {
        const a = rand(0, Math.PI * 2);
        fxSpark(add, Math.cos(a) * 0.4, 0.02, Math.sin(a) * 0.4, Math.cos(a) * rand(0.5, 2), rand(0.4, 1.6), Math.sin(a) * rand(0.5, 2), 0.5);
      }
      for (let i = 0; i < 14 * q + 3; i++) fxSmoke(norm, rand(-0.35, 0.35), 0.05, rand(-0.35, 0.35), 0.8, 0.06, 0.6);
      return b.tasks.play(1.25, (k) => {
        crackMat.opacity = k < 0.15 ? k / 0.15 : 1 - span(k, 0.4, 1);
        flick = modelsReducedMotion() ? 0 : (1 - k) * (Math.random() < 0.5 ? 1 : 0);
        fade = 1 - smooth01(span(k, 0.15, 0.9));
        ashMat.opacity = 0.55 + 0.25 * span(k, 0, 0.3);
      });
    },
    update(dt, t) {
      tickBase(b, dt, t);
      p += (target - p) * Math.min(1, dt * 3);
      const pulse = modelsReducedMotion() ? 1 : 0.85 + 0.15 * Math.sin(t * (2 + p * 4));
      const f = fade * (1 - flick * 0.7);
      runeMat.color
        .copy(base0)
        .lerp(hot, p * 0.6)
        .multiplyScalar((0.45 + 2.4 * p) * pulse * f);
      glowMat.opacity = (0.15 + 0.5 * p) * pulse * f;
      if (!modelsReducedMotion()) runes.rotation.y = t * 0.05 * (0.3 + p);
      glow.scale.setScalar(1 + p * 0.1);
      light.intensity = (0.2 + 1.6 * p) * pulse * f;
      if (fade > 0.05) {
        for (let n = cinders.tick(dt, (2 + p * 16) * budget(quality) * fade); n > 0; n--) {
          const a = rand(0, Math.PI * 2);
          const rr = rand(0.25, 0.44);
          fxEmber(add, Math.cos(a) * rr, 0.02, Math.sin(a) * rr, 0.35 + p * 0.5, 0.6 + p * 0.6);
        }
      }
    },
    dispose() {
      disposeBase(b);
    },
  };
}
