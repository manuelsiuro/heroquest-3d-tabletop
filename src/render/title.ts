// Animated title-screen backdrop: the Sealed Gate of Varnhold. A colossal
// ruined vault gate with ember runes, two stone kings, braziers,
// broken pillars, a stair descending into the dark and, far below, the ash
// throne in a sullen ember glow. God-rays fall from cracks above; embers and
// ash drift; low fog crawls over the flagstones. No text is drawn here: the
// logo and menu are HTML on top. The brightest elements sit centre/right so
// the left ~40% stays calm for the menu.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { radialCanvas } from './canvas';
import { OUTPUT_GLSL } from './glsl';
import { mergePlain, plain, scaleUv, xform } from './geometry';
import { floorMaterial, metalMaterial, stoneMaterial, wallMaterial, glowMaterial } from './materials';
import { buildCompany, buildMap, INITIAL_MENU_STATE, MenuStage, MenuState, QuestMark, Stage } from './menuStages';
import type { HeroClass } from '../engine/types';
import type { Quality, RigAnim } from './types';
import { clamp01, rng } from '../lib/math';
import { byTier } from './fx/tiers';
import { createPost, type PostProfile } from './post';
import { addAtmosphere } from './titleAtmosphere';
import { ARCH_R, ARCH_SPRING, brokenColumn, carvedHead, CEILING, gauntlet, type Geo, GX, NOISE, rock, runeAtlas, THRONE_X, WALL_DEPTH } from './titleKit';

/** Bloom only (no grade or antialiasing pass), with its own pixel-ratio caps. */
const POST: PostProfile = {
  dpr: { low: 1, medium: 1.5, high: 2 },
  pipeline: {
    low: null,
    medium: { bloom: { strength: 0.48, radius: 0.5, threshold: 0.88 } },
    high: { bloom: { strength: 0.55, radius: 0.5, threshold: 0.88 }, aa: 'smaa' },
  },
};

export { INITIAL_MENU_STATE };
export type { MenuStage, MenuState, QuestMark };

export interface TitleSceneOptions {
  reducedMotion: boolean;
  quality: Quality;
}

export interface TitleScene {
  dispose(): void;
  resize(): void;
  setReducedMotion(v: boolean): void;
  apply(state: MenuState): void;
  play(cls: HeroClass, anim: RigAnim): void;
}

const LOOP = 40; // seconds for one dolly ping-pong
const STILL_TIME = 9; // shader time used for the reduced-motion still

// ---------------------------------------------------------------- the scene

export function createTitleScene(canvas: HTMLCanvasElement, opts: TitleSceneOptions): TitleScene {
  const q = opts.quality;
  const hi = q === 'high';
  const lo = q === 'low';
  const segs = byTier(q, { low: 12, medium: 20, high: 28 });

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !hi, powerPreference: lo ? 'low-power' : 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.setClearColor('#060508', 1);
  renderer.shadowMap.enabled = !lo;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#08070a', 0.022);
  const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 140);

  const owned: Array<{ dispose(): void }> = [];
  const own = <T extends { dispose(): void }>(x: T): T => {
    owned.push(x);
    return x;
  };
  const tex = (c: HTMLCanvasElement, srgb = true) => {
    const t = own(new THREE.CanvasTexture(c));
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return t;
  };

  const timeU = { value: 0 };
  const scaleU = { value: 400 }; // point size scale, set on resize

  // ------------------------------------------------------------ materials
  const stoneArch = stoneMaterial('#7d766a');
  // a smoother, worn finish for the kings: a clone of the shared stone (textures stay shared)
  const stoneStatue = own(stoneMaterial('#6f6a61').clone());
  stoneStatue.normalScale.set(0.35, 0.35);
  stoneStatue.roughness = 0.82;
  const stoneDark = stoneMaterial('#3a3532');
  const stoneThrone = stoneMaterial('#2c2826');
  const wall = wallMaterial();
  const floor = floorMaterial('crypt');
  const iron = metalMaterial('blackiron');

  // ------------------------------------------------------------ floor
  {
    const g = scaleUv(new THREE.PlaneGeometry(80, 40), 80 / 1.6, 40 / 1.6);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, floor);
    m.position.set(GX, 0, 1.2 + 20);
    m.receiveShadow = true;
    scene.add(m);
  }

  // the cavern roof: unlit from below, so it reads as a dark lid; a few hanging teeth of rock
  {
    const g = scaleUv(new THREE.PlaneGeometry(90, 70), 12);
    g.rotateX(Math.PI / 2);
    g.translate(GX, CEILING, 0);
    const parts: Geo[] = [plain(g)];
    const rand = rng(91);
    for (let i = 0; i < (lo ? 8 : 18); i++) {
      const h = 1.5 + rand() * 4;
      const c = new THREE.ConeGeometry(0.4 + rand() * 0.9, h, 6);
      c.rotateX(Math.PI);
      parts.push(plain(c, xform([(rand() > 0.5 ? GX + 9 : GX - 30) + rand() * 21, CEILING - h / 2 + 0.1, -6 + rand() * 22], [rand() * 0.2, rand() * 3, rand() * 0.2])));
    }
    scene.add(new THREE.Mesh(mergePlain(parts), stoneDark));
  }

  // ------------------------------------------------------------ the gate wall
  {
    const rand = rng(31);
    const shape = new THREE.Shape();
    const W = 28;
    const LEFT = 50; // on past the company, whose wide shot would see round its end
    shape.moveTo(-LEFT, -0.5);
    shape.lineTo(W, -0.5);
    shape.lineTo(W, 9);
    for (let x = W; x >= -LEFT; x -= 1.1 + rand() * 0.9) {
      let h = 12.5 + (rand() - 0.5) * 1.6;
      if (x > 8 && x < 12.5) h = 8.2 + rand() * 1.4; // a collapsed breach on the right
      if (x < -11 && x > -14) h = 9.4 + rand();
      if (Math.abs(x) < 4.2) h = Math.max(h, 12);
      shape.lineTo(x, h);
    }
    shape.lineTo(-LEFT, 10);
    const hole = new THREE.Path();
    hole.moveTo(ARCH_R, -0.45);
    hole.lineTo(ARCH_R, ARCH_SPRING);
    hole.absarc(0, ARCH_SPRING, ARCH_R, 0, Math.PI, false);
    hole.lineTo(-ARCH_R, -0.45);
    hole.closePath();
    shape.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(shape, { depth: WALL_DEPTH, bevelEnabled: false, curveSegments: lo ? 16 : 32 });
    scaleUv(g, 0.32);
    g.translate(GX, 0, -WALL_DEPTH / 2);
    const m = new THREE.Mesh(g, wall);
    m.castShadow = !lo;
    m.receiveShadow = true;
    scene.add(m);
  }

  // voussoirs, keystone, quoined jambs, threshold: one merged mesh
  const runePlanes: Geo[] = [];
  const runeCell = (k: number) => [(k % 4) / 4, Math.floor(k / 4) / 2] as const;
  /** Queue a rune decal (atlas cell k) with a transform. */
  const addRune = (k: number, w: number, h: number, m: THREE.Matrix4, phase: number) => {
    const g = new THREE.PlaneGeometry(w, h);
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    const [u0, v0] = runeCell(k);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) / 4, 1 - (v0 + (1 - uv.getY(i)) / 2));
    g.applyMatrix4(m);
    g.setAttribute('aPhase', new THREE.Float32BufferAttribute(new Float32Array(uv.count).fill(phase), 1));
    runePlanes.push(g);
  };

  {
    const parts: Geo[] = [];
    const ringR = ARCH_R + 0.5;
    const N = lo ? 11 : 15;
    const front = WALL_DEPTH / 2 + 0.2;
    for (let i = 0; i < N; i++) {
      const a = Math.PI - ((i + 0.5) / N) * Math.PI;
      const key = i === (N - 1) / 2;
      const tang = (Math.PI * ringR) / N - 0.07;
      const radial = key ? 1.5 : 1.0;
      const rc = ARCH_R + radial / 2;
      const g = new RoundedBoxGeometry(tang, radial, WALL_DEPTH + 0.4, 1, 0.05);
      parts.push(plain(g, xform([GX + Math.cos(a) * rc, ARCH_SPRING + Math.sin(a) * rc, 0], [0, 0, a - Math.PI / 2])));
      const rm = xform([GX + Math.cos(a) * rc, ARCH_SPRING + Math.sin(a) * rc, front + 0.012], [0, 0, a - Math.PI / 2]);
      addRune(key ? 6 : i % 6, key ? 0.9 : 0.5, key ? 0.9 : 0.5, rm, i / N);
    }
    // jambs with alternating quoins
    for (let side = -1; side <= 1; side += 2) {
      for (let j = 0; j < 6; j++) {
        const w = j % 2 ? 1.0 : 1.35;
        const g = new RoundedBoxGeometry(w, 0.96, WALL_DEPTH + 0.4, 1, 0.05);
        const x = GX + side * (ARCH_R + w / 2);
        parts.push(plain(g, xform([x, j + 0.5, 0])));
        if (j % 2 === 1) addRune((j + (side > 0 ? 3 : 0)) % 6, 0.42, 0.42, xform([x, j + 0.5, front + 0.012]), 0.2 + j * 0.1 + side * 0.05);
      }
      // impost blocks where the arch springs
      parts.push(plain(new RoundedBoxGeometry(1.9, 0.4, WALL_DEPTH + 0.7, 1, 0.06), xform([GX + side * (ARCH_R + 0.75), ARCH_SPRING + 0.05, 0])));
    }
    // threshold slab
    parts.push(plain(new RoundedBoxGeometry(ARCH_R * 2 + 0.6, 0.16, WALL_DEPTH + 0.6, 1, 0.05), xform([GX, 0.04, 0])));
    const m = new THREE.Mesh(mergePlain(parts), stoneArch);
    m.castShadow = !lo;
    m.receiveShadow = true;
    scene.add(m);
    own(m.geometry);
  }

  // broken door leaf hanging open inwards, the other fallen onto the stair
  {
    const leaf = (len: number): Geo[] => {
      const parts: Geo[] = [];
      parts.push(plain(new THREE.BoxGeometry(2.5, len, 0.3), xform([1.25, len / 2, 0])));
      return parts;
    };
    const bands = (len: number): Geo[] => {
      const parts: Geo[] = [];
      for (let y = 0.6; y < len; y += 1.5) parts.push(plain(new THREE.BoxGeometry(2.56, 0.16, 0.36), xform([1.25, y, 0])));
      for (const y of [1.2, len - 1.2]) parts.push(plain(new THREE.CylinderGeometry(0.09, 0.09, 0.4, 8).rotateX(Math.PI / 2), xform([0.15, y, 0])));
      return parts;
    };
    const wood = stoneDark;
    const hinge = xform([GX - ARCH_R + 0.05, 0.02, -WALL_DEPTH / 2 + 0.1], [0, 1.15, 0]);
    const g1 = mergePlain(leaf(7.4)).applyMatrix4(hinge);
    const b1 = mergePlain(bands(7.4)).applyMatrix4(hinge);
    const fallen = xform([GX + 0.15, -0.28, -2.9], [-1.82, 0.0, 0.1]);
    const g2 = mergePlain(leaf(5.2)).applyMatrix4(fallen);
    const b2 = mergePlain(bands(5.2)).applyMatrix4(fallen);
    for (const [g, mtl] of [
      [mergePlain([g1, g2]), wood],
      [mergePlain([b1, b2]), iron],
    ] as const) {
      const m = new THREE.Mesh(g, mtl);
      m.castShadow = !lo;
      m.receiveShadow = true;
      scene.add(m);
    }
  }

  // ------------------------------------------------------------ stair into the dark + the deep hall
  const STEPS = 22;
  const RISE = 0.19;
  const RUN = 0.78;
  const hallY = -STEPS * RISE;
  const stairEnd = -WALL_DEPTH / 2 - STEPS * RUN;
  {
    const parts: Geo[] = [];
    for (let i = 1; i <= STEPS; i++) {
      const top = -i * RISE;
      const h = top - hallY + 0.6; // solid flight down to the hall floor
      const g = new RoundedBoxGeometry(ARCH_R * 2 + 0.2, h, RUN + 0.04, 1, 0.03);
      scaleUv(g, 3, 0.6);
      parts.push(plain(g, xform([GX, top - h / 2, -WALL_DEPTH / 2 - (i - 0.5) * RUN])));
    }
    const m = new THREE.Mesh(mergePlain(parts), stoneDark);
    m.receiveShadow = true;
    scene.add(m);
    // the hall floor far below
    const hg = scaleUv(new THREE.PlaneGeometry(50, 34), 50 / 1.6, 34 / 1.6);
    hg.rotateX(-Math.PI / 2);
    const hall = new THREE.Mesh(hg, floorMaterial('throne'));
    hall.position.set(THRONE_X - 3, hallY, stairEnd - 17 + 0.5);
    hall.receiveShadow = true;
    scene.add(hall);
  }

  // ------------------------------------------------------------ the ash throne
  const throneZ = stairEnd - 10;
  {
    const parts: Geo[] = [];
    // dais
    for (let i = 0; i < 3; i++) {
      parts.push(plain(new THREE.BoxGeometry(7 - i * 1.6, 0.45, 5.5 - i * 1.3), xform([0, 0.225 + i * 0.45, 0])));
    }
    const base = 1.35;
    // spired back
    const half: Array<[number, number]> = [
      [1.5, 0],
      [1.5, 3.4],
      [1.95, 4.6],
      [1.3, 4.2],
      [1.15, 6.2],
      [0.75, 5.1],
      [0.5, 7.4],
      [0.22, 6.3],
      [0, 8.6],
    ];
    const s = new THREE.Shape();
    s.moveTo(-half[0][0], half[0][1]);
    for (const [x, y] of half) s.lineTo(x, y);
    for (let i = half.length - 2; i >= 0; i--) s.lineTo(-half[i][0], half[i][1]);
    const back = new THREE.ExtrudeGeometry(s, { depth: 0.6, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1 });
    scaleUv(back, 0.4);
    parts.push(plain(back, xform([0, base, -0.9])));
    parts.push(plain(new THREE.BoxGeometry(2.8, 1.0, 1.9), xform([0, base + 0.5, 0.3])));
    for (const sx of [-1, 1]) {
      parts.push(plain(new THREE.BoxGeometry(0.45, 1.9, 1.9), xform([sx * 1.4, base + 0.95, 0.3])));
      parts.push(plain(new THREE.ConeGeometry(0.22, 1.1, 5), xform([sx * 1.4, base + 2.4, 1.0])));
    }
    const m = new THREE.Mesh(mergePlain(parts), stoneThrone);
    m.position.set(THRONE_X, hallY, throneZ);
    m.rotation.y = -0.3;
    scene.add(m);
    // embers smouldering in the throne's cracks
    const cracks = new THREE.Mesh(
      plain(new THREE.PlaneGeometry(0.08, 5.5), xform([0, base + 3.4, -0.25])),
      glowMaterial('#ff5a1e', 2.2)
    );
    cracks.position.copy(m.position);
    cracks.rotation.copy(m.rotation);
    scene.add(cracks);
    own(cracks.geometry);
  }

  // deep hall columns, silhouetted against the glow
  {
    const parts: Geo[] = [];
    for (const [dx, dz] of [
      [-5.5, -3],
      [5.5, -3],
      [-6.5, -9],
      [6.5, -9],
      [-7.5, -15],
      [7.5, -15],
    ]) {
      parts.push(plain(brokenColumn(0.75, 14, 50 + dx * 3 + dz, lo ? 10 : 16), xform([THRONE_X + dx, hallY, throneZ + 8 + dz])));
    }
    scene.add(new THREE.Mesh(mergePlain(parts), stoneDark));
  }

  // ------------------------------------------------------------ the two stone kings
  const statueGeo = (() => {
    const parts: Geo[] = [];
    parts.push(plain(new RoundedBoxGeometry(2.9, 1.5, 2.7, 2, 0.08), xform([0, 0.75, 0])));
    parts.push(plain(new RoundedBoxGeometry(2.5, 0.3, 2.3, 1, 0.06), xform([0, 1.65, 0])));
    const B = 1.8;
    // robe with heavy folds
    const prof: Array<[number, number]> = [
      [1.08, 0],
      [1.12, 0.18],
      [0.98, 1.0],
      [0.84, 2.4],
      [0.74, 3.4],
      [0.82, 4.2],
      [0.98, 4.9],
      [0.92, 5.3],
      [0.5, 5.62],
      [0.26, 5.8],
    ];
    const robe = new THREE.LatheGeometry(
      prof.map(([r, y]) => new THREE.Vector2(r, y)),
      segs + 8
    );
    const rp = robe.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < rp.count; i++) {
      const x = rp.getX(i);
      const y = rp.getY(i);
      const z = rp.getZ(i);
      const a = Math.atan2(z, x);
      const fold = y < 3.6 ? 1 + 0.06 * Math.sin(a * 9) * (1 - y / 3.6) : 1;
      rp.setXYZ(i, x * fold * 1.18, y, z * fold * 0.86);
    }
    robe.computeVertexNormals();
    scaleUv(robe, 3, 2);
    parts.push(plain(robe, xform([0, B, 0])));
    /** A tapered cylinder from a to b (radius ra at a, rb at b). */
    const limb = (a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number) => {
      const d = new THREE.Vector3().subVectors(a, b);
      const g = new THREE.CylinderGeometry(ra, rb, d.length(), lo ? 8 : 14, 1, false);
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5),
        new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()),
        new THREE.Vector3(1, 1, 1)
      );
      return plain(g, m);
    };
    // layered pauldrons and a high collar
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        parts.push(
          plain(
            new THREE.SphereGeometry(0.66 - k * 0.05, segs, segs / 2),
            xform([sx * (0.88 + k * 0.07), B + 5.18 - k * 0.2, 0.02], [0, 0, -sx * (0.34 + k * 0.16)], [1.02, 0.5, 1.05])
          )
        );
      }
    }
    parts.push(plain(new THREE.CylinderGeometry(0.46, 0.62, 0.42, segs), xform([0, B + 5.62, 0])));
    // the hood, open at the front, and the bearded face inside it
    parts.push(
      plain(
        new THREE.SphereGeometry(0.62, segs, segs, Math.PI / 2 + 0.75, Math.PI * 2 - 1.5, 0, Math.PI * 0.78),
        xform([0, B + 6.32, -0.02], [0, 0, 0], [1, 1.15, 1.05])
      )
    );
    parts.push(plain(carvedHead(lo ? 40 : 72, lo ? 36 : 64), xform([0, B + 6.32, 0.14], [0.1, 0, 0], [0.42, 0.52, 0.46])));
    // crown of nine tines resting on the hood
    parts.push(plain(new THREE.CylinderGeometry(0.56, 0.53, 0.3, segs), xform([0, B + 6.98, -0.02])));
    parts.push(plain(new THREE.TorusGeometry(0.55, 0.045, 6, segs), xform([0, B + 6.85, -0.02], [Math.PI / 2, 0, 0])));
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + Math.PI / 2;
      const tall = k === 0 ? 0.72 : k % 2 ? 0.36 : 0.5;
      parts.push(plain(new THREE.ConeGeometry(0.075, tall, 5), xform([Math.cos(a) * 0.53, B + 7.13 + tall / 2, Math.sin(a) * 0.51 - 0.02])));
    }
    // the sword, point down, both gauntlets closed on the grip
    const blade = new THREE.Shape();
    blade.moveTo(0, 0);
    blade.lineTo(0.22, 0.55);
    blade.lineTo(0.18, 3.05);
    blade.lineTo(-0.18, 3.05);
    blade.lineTo(-0.22, 0.55);
    blade.closePath();
    const bg = new THREE.ExtrudeGeometry(blade, { depth: 0.08, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 });
    parts.push(plain(bg, xform([0, B, 1.02])));
    parts.push(plain(new RoundedBoxGeometry(1.55, 0.18, 0.24, 1, 0.05), xform([0, B + 3.12, 1.06])));
    for (const sx of [-1, 1]) parts.push(plain(new THREE.ConeGeometry(0.1, 0.3, 6), xform([sx * 0.84, B + 3.12, 1.06], [0, 0, -sx * Math.PI / 2])));
    parts.push(plain(new THREE.CylinderGeometry(0.08, 0.09, 1.0, 8), xform([0, B + 3.7, 1.06])));
    parts.push(plain(new THREE.SphereGeometry(0.17, 10, 8), xform([0, B + 4.3, 1.06], [0, 0, 0], [1, 1.2, 1])));
    for (const sx of [-1, 1]) {
      const shoulder = new THREE.Vector3(sx * 0.95, B + 5.0, 0.05);
      const elbow = new THREE.Vector3(sx * 1.22, B + 4.15, 0.38);
      const wrist = new THREE.Vector3(sx * 0.3, B + (sx > 0 ? 3.95 : 3.6), 0.98);
      parts.push(limb(shoulder, elbow, 0.27, 0.3));
      parts.push(plain(new THREE.SphereGeometry(0.3, segs / 2, segs / 4), xform([elbow.x, elbow.y, elbow.z])));
      // a wide sleeve, its hem rolled, and out of it the gauntlet's flared cuff
      const hem = elbow.clone().lerp(wrist, 0.62);
      const cuff = elbow.clone().lerp(wrist, 0.86);
      parts.push(limb(elbow, hem, 0.3, 0.37));
      const along = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), wrist.clone().sub(elbow).normalize());
      parts.push(plain(new THREE.TorusGeometry(0.34, 0.06, 6, segs), new THREE.Matrix4().compose(hem, along, new THREE.Vector3(1, 1, 1))));
      parts.push(limb(hem, cuff, 0.27, 0.23));
      parts.push(limb(cuff, wrist, 0.25, 0.15));
      parts.push(...gauntlet(sx, wrist.y, lo));
    }
    // belt and a long mantle falling from the shoulders
    parts.push(plain(new THREE.TorusGeometry(0.76, 0.08, 6, segs), xform([0, B + 3.3, 0], [Math.PI / 2, 0, 0], [1.16, 0.86, 1])));
    const mantle = new THREE.CylinderGeometry(0.95, 1.3, 5.3, segs, 1, true, Math.PI * 0.62, Math.PI * 0.76);
    parts.push(plain(mantle, xform([0, B + 2.65, -0.05], [0, 0, 0], [1.1, 1, 0.82])));
    return scaleUv(mergePlain(parts), 3.5);
  })();
  own(statueGeo);
  for (const side of [-1, 1]) {
    const m = new THREE.Mesh(statueGeo, stoneStatue);
    m.position.set(GX + side * 6.2, 0, 2.6);
    m.rotation.y = -side * 0.16;
    m.scale.setScalar(1.25);
    m.castShadow = !lo;
    m.receiveShadow = true;
    scene.add(m);
    m.updateMatrix();
    // runes on the plinth and inscription down the blade
    addRune(side > 0 ? 6 : 2, 0.8, 0.8, m.matrix.clone().multiply(xform([0, 0.8, 1.36])), 0.5 + side * 0.2);
    addRune(7, 0.12, 2.3, m.matrix.clone().multiply(xform([0, 1.8 + 1.65, 1.02 + 0.12])), 0.6 + side * 0.1);
  }

  // ------------------------------------------------------------ ruins in the foreground
  {
    const parts: Geo[] = [];
    const caps: Geo[] = [];
    const cols: Array<[number, number, number, number]> = [
      [-8.6, 6.8, 7.2, 0.8],
      [13.2, 5.8, 4.2, 0.72],
      [8.8, 9.6, 1.3, 0.66],
      [-13.5, 3.2, 9.5, 0.8],
      [16.5, 3.4, 10.5, 0.8],
    ];
    cols.forEach(([x, z, h, r], i) => {
      parts.push(plain(brokenColumn(r, h, 9 + i * 13, segs), xform([x, 0.35, z])));
      caps.push(plain(new RoundedBoxGeometry(r * 2.6, 0.35, r * 2.6, 1, 0.05), xform([x, 0.175, z])));
    });
    // a fallen drum section lying across the floor
    parts.push(plain(brokenColumn(0.62, 4.6, 77, segs), xform([-3.6, 0.6, 9.8], [0, 0.5, Math.PI / 2])));
    parts.push(plain(new THREE.CylinderGeometry(0.62, 0.62, 1.1, segs), xform([-0.8, 0.6, 11.2], [0.2, 1.1, Math.PI / 2])));
    const m = new THREE.Mesh(mergePlain(parts), stoneMaterial('#5d5850'));
    m.castShadow = !lo;
    m.receiveShadow = true;
    scene.add(m);
    const c = new THREE.Mesh(mergePlain(caps), stoneArch);
    c.receiveShadow = true;
    scene.add(c);
  }

  // rubble: three rock shapes, instanced
  {
    const rand = rng(2024);
    const count = byTier(q, { low: 26, medium: 48, high: 70 });
    const spots: Array<[number, number, number]> = [];
    const heap = (cx: number, cz: number, spread: number, n: number, size: number) => {
      for (let i = 0; i < n; i++) spots.push([cx + (rand() - 0.5) * spread, cz + (rand() - 0.5) * spread * 0.7, size * (0.4 + rand())]);
    };
    heap(GX + 10.5, 2.4, 4.5, Math.round(count * 0.3), 0.9); // under the breach
    heap(-8.4, 7.8, 3.2, Math.round(count * 0.15), 0.6);
    heap(GX - 3.4, 1.9, 2.2, Math.round(count * 0.12), 0.45);
    heap(GX + 3.4, 1.9, 2.2, Math.round(count * 0.12), 0.45);
    heap(-11, 3, 4, Math.round(count * 0.16), 0.8);
    heap(4, 9, 10, Math.round(count * 0.15), 0.35);
    const shapes = [rock(1), rock(2), rock(3)];
    const dummy = new THREE.Object3D();
    shapes.forEach((g, k) => {
      own(g);
      const mine = spots.filter((_, i) => i % 3 === k);
      const im = new THREE.InstancedMesh(g, k === 2 ? stoneArch : stoneMaterial('#5d5850'), mine.length);
      mine.forEach(([x, z, s], i) => {
        dummy.position.set(x, s * 0.18, z);
        dummy.rotation.set(rand() * 0.6, rand() * Math.PI * 2, rand() * 0.6);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
      });
      im.castShadow = hi;
      im.receiveShadow = true;
      scene.add(im);
    });
  }

  // ------------------------------------------------------------ braziers
  const flameMat = own(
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
  const glowTex = tex(
    radialCanvas([
      [0, 'rgba(255,190,110,0.9)'],
      [0.25, 'rgba(255,120,40,0.35)'],
      [1, 'rgba(255,80,20,0)'],
    ], 128)
  );
  const fires: Array<{ light: THREE.PointLight; base: number; phase: number; glow: THREE.Sprite }> = [];
  let addBrazier: (x: number, z: number, phase: number, base: number, shadow?: boolean) => void = () => {};
  let addFlame: (pos: THREE.Vector3, scale: number, seed: number) => void = () => {};
  {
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
    const standGeo = own(mergePlain(parts));
    const coalGeo = own(plain(new THREE.CylinderGeometry(0.6, 0.6, 0.06, segs), xform([0, 1.74, 0])));
    const flameGeo = own(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0));
    const seeds = new Float32Array(4);

    addBrazier = (x: number, z: number, phase: number, base: number, shadow = hi) => {
      const root = new THREE.Group();
      root.position.set(x, 0, z);
      const stand = new THREE.Mesh(standGeo, iron);
      stand.castShadow = !lo;
      root.add(stand, new THREE.Mesh(coalGeo, glowMaterial('#ff5a1a', 2.4)));
      for (let f = 0; f < 3; f++) {
        const g = flameGeo.clone();
        seeds.fill(f * 0.37 + phase * 0.21);
        g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds.slice(), 1));
        const fl = new THREE.Mesh(own(g), flameMat);
        fl.position.set((f - 1) * 0.18, 1.7, (f % 2) * 0.05);
        fl.scale.set(f === 1 ? 1.1 : 0.8, f === 1 ? 1.9 : 1.4, 1);
        fl.renderOrder = 5;
        fl.frustumCulled = false;
        root.add(fl);
      }
      const glow = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, opacity: 0.55 })));
      glow.position.set(0, 2.2, 0);
      glow.scale.setScalar(3.6);
      root.add(glow);
      const light = new THREE.PointLight('#ff9040', 0, 22, 2);
      light.position.set(0, 2.3, 0.2);
      if (shadow) {
        light.castShadow = true;
        light.shadow.mapSize.set(512, 512);
        light.shadow.bias = -0.004;
        light.shadow.radius = 3;
      }
      root.add(light);
      scene.add(root);
      fires.push({ light, base, phase, glow });
    };
    addFlame = (pos: THREE.Vector3, scale: number, seed: number) => {
      const g = flameGeo.clone();
      seeds.fill(seed);
      g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds.slice(), 1));
      const fl = new THREE.Mesh(own(g), flameMat);
      fl.position.copy(pos);
      fl.scale.set(scale * 0.55, scale, 1);
      fl.renderOrder = 5;
      fl.frustumCulled = false;
      scene.add(fl);
    };
    for (const side of [-1, 1]) addBrazier(GX + side * 3.75, 3.3, side * 2.7, 34);
  }

  // ------------------------------------------------------------ lights
  scene.add(new THREE.HemisphereLight('#2c2a44', '#120c08', 0.32));
  const rayDir = new THREE.Vector3(0.32, -1, 0.42).normalize();
  const moon = new THREE.DirectionalLight('#9db4ff', 0.28);
  moon.position.set(GX, 0, 3).addScaledVector(rayDir, -30);
  moon.target.position.set(GX, 0, 3);
  scene.add(moon, moon.target);
  if (!lo) {
    moon.castShadow = true;
    moon.shadow.mapSize.set(hi ? 2048 : 1024, hi ? 2048 : 1024);
    const sc = moon.shadow.camera;
    sc.left = -18;
    sc.right = 18;
    sc.top = 16;
    sc.bottom = -16;
    sc.near = 5;
    sc.far = 60;
    moon.shadow.bias = -0.0008;
    moon.shadow.normalBias = 0.03;
  }
  // a cool rim on the gate from inside, and the sullen throne glow far below
  const throneLight = new THREE.PointLight('#ff4a16', 90, 30, 1.6);
  throneLight.position.set(THRONE_X + 1, hallY + 4, throneZ - 3.5);
  scene.add(throneLight);
  const stairLight = new THREE.PointLight('#ff6a2a', 14, 16, 2);
  stairLight.position.set(GX, hallY * 0.5, stairEnd * 0.55);
  scene.add(stairLight);
  // cold light from the cracks picking out each king's crown and shoulders
  {
    for (const side of [-1, 1]) {
      const spot = new THREE.SpotLight('#b4c4ff', side < 0 ? 90 : 170, 30, 0.32, 0.7, 1.6);
      spot.position.set(GX + side * 6.2 - 2.5, CEILING - 1, 9);
      spot.target.position.set(GX + side * 6.2, 8.5, 2.6);
      scene.add(spot, spot.target);
    }
  }
  const fill = new THREE.SpotLight('#ffb070', 30, 40, 0.5, 0.8, 1.6);
  fill.position.set(GX + 8, 9, 16);
  fill.target.position.set(GX, 4, 0);
  scene.add(fill, fill.target);

  // throne glow halo (behind it) and a warm haze filling the gate opening
  {
    const halo = new THREE.Sprite(
      own(new THREE.SpriteMaterial({ map: glowTex, color: '#ff5a24', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, opacity: 0.85 }))
    );
    halo.position.set(THRONE_X + 1, hallY + 4.5, throneZ - 3);
    halo.scale.set(16, 13, 1);
    scene.add(halo);
    const hazeTex = tex(
      radialCanvas([
        [0, 'rgba(255,120,50,0.55)'],
        [0.5, 'rgba(200,70,30,0.2)'],
        [1, 'rgba(120,30,10,0)'],
      ], 128)
    );
    const haze = new THREE.Mesh(
      own(new THREE.PlaneGeometry(ARCH_R * 2.2, ARCH_SPRING + ARCH_R)),
      own(new THREE.MeshBasicMaterial({ map: hazeTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0.45 }))
    );
    haze.position.set(GX, (ARCH_SPRING + ARCH_R) / 2 - 1.2, -WALL_DEPTH / 2 - 2);
    scene.add(haze);
  }

  // ------------------------------------------------------------ the menu stages: company and war table
  const stageCtx = { scene, quality: q, reducedMotion: opts.reducedMotion, own, addFlame };
  const company = buildCompany(stageCtx);
  /** The stages beside the gate (the gate's own shot is the dolly below). */
  const stages: Record<Exclude<MenuStage, 'gate'>, Stage> = { company, map: buildMap(stageCtx) };
  const eachStage = (f: (s: Stage) => void) => Object.values(stages).forEach(f);

  // ------------------------------------------------------------ ember runes (one merged mesh)
  const runeTex = tex(runeAtlas(), false);
  {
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
    const g = own(mergeGeometries(runePlanes, false)!);
    runePlanes.forEach((p) => p.dispose());
    const runes = new THREE.Mesh(g, runeMat);
    runes.renderOrder = 3;
    scene.add(runes);
  }

  addAtmosphere({ scene, own, tex, timeU, q }, { hallY, throneZ, rayDir, scaleU });

  // ------------------------------------------------------------ post-processing
  const post = createPost(renderer, scene, camera, q, POST);

  // ------------------------------------------------------------ camera
  // The gate shot drifts on a slow dolly; the company and the war table have fixed shots.
  // The camera glides to the wanted shot, and a view offset keeps the subject clear of the
  // screen's panels (`shift`: where the subject sits, as a fraction of the screen from its centre).
  const camA = new THREE.Vector3(-6.8, 4.6, 25);
  const camB = new THREE.Vector3(-5.0, 4.1, 19.5);
  const lookA = new THREE.Vector3(-3.0, 5.0, -2);
  const lookB = new THREE.Vector3(-2.3, 4.7, -2);
  const wantPos = new THREE.Vector3();
  const wantLook = new THREE.Vector3();
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  const shift = new THREE.Vector2();
  let wantShift = new THREE.Vector2();
  let portraitShift = 0;
  let state: MenuState = INITIAL_MENU_STATE;
  let viewW = 1;
  let viewH = 1;
  let snapped = false;
  const gateShot = (t: number, still: boolean) => {
    const k = still ? 0.45 : 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / LOOP);
    wantPos.lerpVectors(camA, camB, k);
    wantLook.lerpVectors(lookA, lookB, k);
    if (!still) {
      wantPos.x += Math.sin((2 * Math.PI * t) / (LOOP / 2)) * 0.28;
      wantPos.y += Math.sin((2 * Math.PI * t) / (LOOP / 3)) * 0.1;
      wantLook.x += Math.sin((2 * Math.PI * t) / (LOOP / 2) + 0.8) * 0.12;
    }
    // on portrait screens the menu sits centre-bottom: bring the gate to the middle
    wantPos.x += portraitShift;
    wantLook.x += portraitShift * 1.05;
  };
  const wanted = (t: number, still: boolean) => {
    if (state.stage === 'gate') return gateShot(t, still);
    const shot = stages[state.stage].shot(state);
    wantPos.copy(shot.pos);
    wantLook.copy(shot.look);
    // narrow screens see less across: step back so the subject still fits
    const back = Math.min(1.45, Math.max(1, 0.75 / camera.aspect));
    if (back > 1) wantPos.sub(wantLook).multiplyScalar(back).add(wantLook);
    if (!still) {
      // a breath of handheld drift
      wantPos.x += Math.sin(t * 0.21) * 0.06;
      wantPos.y += Math.sin(t * 0.17) * 0.04;
    }
  };
  const applyOffset = () => {
    if (Math.abs(shift.x) < 1e-4 && Math.abs(shift.y) < 1e-4) camera.clearViewOffset();
    else camera.setViewOffset(viewW, viewH, -shift.x * viewW, -shift.y * viewH, viewW, viewH);
  };
  const placeCamera = (t: number, dt: number, still: boolean) => {
    wanted(t, still);
    // first frame, reduced motion and stills: jump; otherwise glide
    const k = !snapped || still ? 1 : 1 - Math.exp(-dt * 2.2);
    snapped = true;
    camPos.lerp(wantPos, k);
    camLook.lerp(wantLook, k);
    shift.lerp(wantShift, k);
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    applyOffset();
  };

  const flicker = (t: number) => {
    for (const f of fires) {
      const p = f.phase;
      const k = 0.82 + 0.1 * Math.sin(t * 11.3 + p) + 0.06 * Math.sin(t * 23.7 + p * 2.1) + 0.05 * Math.sin(t * 5.3 + p * 0.7);
      f.light.intensity = f.base * k;
      f.glow.material.opacity = 0.42 + 0.18 * k;
    }
    throneLight.intensity = 80 + 18 * Math.sin(t * 0.7) + 6 * Math.sin(t * 2.3);
  };

  // ------------------------------------------------------------ loop
  let reduced = opts.reducedMotion;
  let raf = 0;
  let disposed = false;
  const t0 = performance.now();

  const draw = () => post.render(0);

  const renderStill = () => {
    timeU.value = STILL_TIME;
    flicker(STILL_TIME);
    placeCamera(0, 0, true);
    eachStage((s) => s.update(0, STILL_TIME));
    draw();
  };

  let last = performance.now();
  const frame = () => {
    raf = 0;
    if (disposed) return;
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const t = (now - t0) / 1000;
    timeU.value = t;
    flicker(t);
    placeCamera(t, dt, false);
    eachStage((s) => s.update(dt, t));
    draw();
    if (!reduced) raf = requestAnimationFrame(frame);
  };

  const resize = () => {
    if (disposed) return;
    const w = Math.max(1, canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, canvas.clientHeight || window.innerHeight);
    post.setSize(w, h);
    const pr = renderer.getPixelRatio();
    camera.aspect = w / h;
    viewW = w;
    viewH = h;
    // keep the gate framed on tall/narrow screens: widen the vertical FOV
    const aspect = w / h;
    camera.fov = aspect < 1.2 ? 48 + Math.min(1, (1.2 - aspect) / 0.6) * 14 : 48;
    portraitShift = clamp01((1.45 - aspect) / 0.75) * 5.2;
    applyOffset();
    camera.updateProjectionMatrix();
    scaleU.value = (h * pr) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    if (reduced) renderStill();
  };

  resize();
  if (reduced) renderStill();
  else raf = requestAnimationFrame(frame);

  return {
    resize,
    apply(next: MenuState) {
      if (disposed) return;
      const prev = state;
      state = next;
      wantShift = new THREE.Vector2(next.shift[0], next.shift[1]);
      eachStage((s) => s.apply?.(next, prev));
      if (reduced) renderStill();
    },
    play(cls: HeroClass, anim: RigAnim) {
      if (!disposed && !reduced) company.play(cls, anim);
    },
    setReducedMotion(v: boolean) {
      if (disposed || v === reduced) return;
      reduced = v;
      eachStage((s) => s.setReducedMotion?.(v));
      if (v) {
        cancelAnimationFrame(raf);
        raf = 0;
        renderStill();
      } else if (!raf) raf = requestAnimationFrame(frame);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      raf = 0;
      eachStage((s) => s.dispose?.());
      // geometries are all ours; materials only the ones we created (shared library materials stay)
      const geos = new Set<THREE.BufferGeometry>();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.InstancedMesh) geos.add(o.geometry);
        if (o instanceof THREE.Light) o.dispose();
        if (o instanceof THREE.InstancedMesh) o.dispose();
      });
      geos.forEach((g) => g.dispose());
      owned.forEach((x) => x.dispose());
      post.dispose();
      scene.clear();
      // leave the context clean in case a new renderer reuses this canvas
      const gl = renderer.getContext();
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      renderer.dispose();
      // only once the canvas has left the page; a canvas that stays is reused
      if (!canvas.isConnected) renderer.forceContextLoss();
    },
  };
}
