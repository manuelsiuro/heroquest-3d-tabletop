// The Deep Vaults' other grounds, in the same grid frame as terrainTiles.ts: sheets that lie on the
// paving (mud, ice, acid, oil), and things that grow or lie on it (brambles, webs, bones, tall grass).

import * as THREE from 'three';
import { rand, rng } from '../../lib/math';
import { mergePlain } from '../geometry';
import { Rate, Shape } from '../fx/particles';
import type { Quality } from '../types';
import { excludeFromOverride } from './flame';
import { byQuality } from './kit';
import { cachedGeo, ownTex } from './kitCache';
import { mat } from './kitMaterials';
import { modelsReducedMotion } from './motion';
import { emit, makePool, type Tile } from './pieceKit';
import { type Builder, disposer, fadedTiles, type TileSet, tileSeed } from './terrainKit';

type Draw = (c: CanvasRenderingContext2D, s: number, r: () => number) => void;

/** A blot of colour, soft at its edge. */
function blot(c: CanvasRenderingContext2D, x: number, y: number, rad: number, rgb: string, a: number) {
  const g = c.createRadialGradient(x, y, 0, x, y, rad);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g;
  c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
}

/** A sheet over the tiles, its edge fading into the paving; `mat` is what it is made of. */
function sheet(ts: TileSet, tiles: Tile[], q: Quality, name: string, height: number, params: THREE.MeshStandardMaterialParameters, paint: Draw) {
  const group = new THREE.Group();
  const map = ownTex(`ground:${name}`, 256, (c, s) => paint(c, s, rng(name.length * 977)));
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const geo = fadedTiles(ts, tiles, byQuality(q, 3, 5, 7), 0.2, height, (g, fade) => {
    const col = new Float32Array(fade.length * 4).fill(1);
    for (let i = 0; i < fade.length; i++) col[i * 4 + 3] = fade[i];
    g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  });
  const m = new THREE.MeshStandardMaterial({ map, transparent: true, vertexColors: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...params });
  if (geo) {
    geo.deleteAttribute('aFade');
    const mesh = new THREE.Mesh(geo, m);
    mesh.name = name;
    mesh.renderOrder = 1;
    mesh.receiveShadow = true;
    mesh.userData.noAO = true;
    excludeFromOverride(mesh);
    group.add(mesh);
  }
  return { group, m };
}

export const buildMud: Builder = (ts, tiles, q) => {
  const { group } = sheet(ts, tiles, q, 'mud', 0.022, { roughness: 0.42, metalness: 0.05 }, (c, s, r) => {
    c.fillStyle = '#3a281a';
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 60; i++) blot(c, r() * s, r() * s, 8 + r() * 30, r() < 0.5 ? '24,16,10' : '92,66,42', 0.5);
    // ruts and boot prints, their edge wet
    for (let i = 0; i < 9; i++) {
      const x = 20 + r() * (s - 40);
      const y = 20 + r() * (s - 40);
      const a = r() * Math.PI;
      c.fillStyle = 'rgba(16,10,6,0.75)';
      c.beginPath();
      c.ellipse(x, y, 13, 6, a, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = 'rgba(150,116,80,0.5)';
      c.lineWidth = 2;
      c.stroke();
    }
  });
  return { group, dispose: disposer(group) };
};

export const buildIce: Builder = (ts, tiles, q) => {
  const { group } = sheet(ts, tiles, q, 'ice', 0.03, { roughness: 0.1, metalness: 0.15, opacity: 0.86 }, (c, s, r) => {
    c.fillStyle = '#8fb9cf';
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 40; i++) blot(c, r() * s, r() * s, 14 + r() * 40, r() < 0.5 ? '60,104,132' : '214,236,246', 0.45);
    for (let i = 0; i < 9; i++) {
      let x = r() * s;
      let y = r() * s;
      let a = r() * 6.3;
      c.strokeStyle = `rgba(240,250,255,${0.35 + r() * 0.4})`;
      c.lineWidth = 0.8 + r() * 1.6;
      c.beginPath();
      c.moveTo(x, y);
      for (let k = 0; k < 6; k++) {
        a += (r() - 0.5) * 1.1;
        x += Math.cos(a) * 24;
        y += Math.sin(a) * 24;
        c.lineTo(x, y);
      }
      c.stroke();
    }
  });
  return { group, dispose: disposer(group) };
};

/** Ice over dark water, starred with cracks: a step on it is heard. */
export const buildThinIce: Builder = (ts, tiles, q) => {
  const { group } = sheet(ts, tiles, q, 'thinIce', 0.03, { roughness: 0.16, metalness: 0.1, opacity: 0.94 }, (c, s, r) => {
    c.fillStyle = '#2f5f78';
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 40; i++) blot(c, r() * s, r() * s, 14 + r() * 36, r() < 0.6 ? '16,44,62' : '120,170,192', 0.4);
    c.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const [x, y] = [30 + r() * (s - 60), 30 + r() * (s - 60)];
      const arms = 6 + Math.floor(r() * 4);
      const ends: number[] = [];
      for (let k = 0; k < arms; k++) {
        let a = ((k + r() * 0.6) / arms) * Math.PI * 2;
        let [px, py] = [x, y];
        c.strokeStyle = `rgba(236,248,255,${0.6 + r() * 0.35})`;
        for (let n = 0; n < 4; n++) {
          a += (r() - 0.5) * 0.7;
          c.lineWidth = 2.6 - n * 0.55;
          c.beginPath();
          c.moveTo(px, py);
          px += Math.cos(a) * 13;
          py += Math.sin(a) * 13;
          c.lineTo(px, py);
          c.stroke();
          if (n === 1) ends.push(px, py);
        }
      }
      // a ring round each star, where it sank under a foot
      c.lineWidth = 1.2;
      c.beginPath();
      for (let k = 0; k < ends.length; k += 2) c.lineTo(ends[k], ends[k + 1]);
      c.closePath();
      c.stroke();
    }
  });
  return { group, dispose: disposer(group) };
};

export const buildOil: Builder = (ts, tiles, q) => {
  const { group, m } = sheet(ts, tiles, q, 'oil', 0.024, { roughness: 0.12, metalness: 0.2, opacity: 0.94, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.16 }, (c, s, r) => {
    c.fillStyle = '#0b0908';
    c.fillRect(0, 0, s, s);
    const tints = ['120,62,160', '40,132,146', '176,128,44'];
    for (let i = 0; i < 24; i++) blot(c, r() * s, r() * s, 12 + r() * 34, tints[i % 3], 0.3);
    // the colours of a film on water, in rings
    for (let i = 0; i < 6; i++) {
      const w = 16 + r() * 34;
      const x = 66 + r() * (s - 132);
      const y = 50 + r() * (s - 100);
      const a = r() * Math.PI;
      tints.forEach((tint, k) => {
        c.strokeStyle = `rgba(${tint},0.2)`;
        c.lineWidth = 7;
        c.beginPath();
        c.ellipse(x, y, w + k * 5, w * 0.5 + k * 5, a, 0, Math.PI * 2);
        c.stroke();
      });
    }
  });
  m.emissiveMap = m.map;
  return { group, dispose: disposer(group) };
};

export const buildAcid: Builder = (ts, tiles, q, light) => {
  const { group, m } = sheet(ts, tiles, q, 'acid', 0.032, { roughness: 0.45, metalness: 0.05, opacity: 0.9, emissive: new THREE.Color('#5cff2a'), emissiveIntensity: 0.22 }, (c, s, r) => {
    c.fillStyle = '#3f8f1e';
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 46; i++) blot(c, r() * s, r() * s, 8 + r() * 30, r() < 0.55 ? '24,66,12' : '176,255,92', 0.5);
    for (let i = 0; i < 26; i++) {
      c.strokeStyle = 'rgba(214,255,150,0.6)';
      c.lineWidth = 1.4;
      c.beginPath();
      c.arc(r() * s, r() * s, 2 + r() * 6, 0, Math.PI * 2);
      c.stroke();
    }
  });
  m.emissiveMap = m.map;
  const pool = makePool(group, 60, 'add');
  const rate = new Rate();
  if (light && tiles.length) light.position.set(tiles.reduce((n, [x]) => n + x, 0) / tiles.length, 0.75, tiles.reduce((n, [, y]) => n + y, 0) / tiles.length);
  return {
    group,
    update(dt, t) {
      const calm = modelsReducedMotion();
      const beat = calm ? 1 : 0.85 + 0.15 * Math.sin(t * 1.4);
      m.emissiveIntensity = 0.22 * beat;
      if (light) light.intensity = tiles.length ? Math.min(0.8, 0.3 + tiles.length * 0.06) * beat : 0;
      if (tiles.length)
        for (let n = rate.tick(dt, tiles.length * (calm ? 0.3 : 0.9)); n > 0; n--) {
          const [tx, ty] = tiles[Math.floor(Math.random() * tiles.length)];
          emit(pool, { x: tx + rand(-0.4, 0.4), y: 0.04, z: ty + rand(-0.4, 0.4), vy: rand(0.08, 0.2), life: rand(0.8, 1.5), size0: 0.03, size1: 0.012, r0: 0.5, g0: 1.6, b0: 0.25, r1: 0.1, g1: 0.5, b1: 0.05, alpha: 0.7, fadeIn: 0.2, fadeOut: 0.4, shape: Shape.Soft });
        }
      pool.update(dt);
    },
    dispose: disposer(group, [pool]),
  };
};

const UP = new THREE.Vector3(0, 1, 0);

/** Thorned stems, arching from the paving to the paving. */
export const buildBrambles: Builder = (_ts, tiles, q) => {
  const group = new THREE.Group();
  const stems: THREE.BufferGeometry[] = [];
  const thorns: THREE.BufferGeometry[] = [];
  const n = byQuality(q, 5, 7, 9);
  for (const [tx, ty] of tiles) {
    const r = rng(tileSeed(tx, ty) + 11);
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const len = 0.3 + r() * 0.35;
      const x = (r() - 0.5) * 0.85;
      const z = (r() - 0.5) * 0.85;
      const high = 0.08 + r() * 0.22;
      const end = (k: number) => new THREE.Vector3(tx + THREE.MathUtils.clamp(x + Math.cos(a) * len * k, -0.47, 0.47), -0.01, ty + THREE.MathUtils.clamp(z + Math.sin(a) * len * k, -0.47, 0.47));
      const from = end(-1);
      const to = end(1);
      const bend = (k: number) => from.clone().lerp(to, k).add(new THREE.Vector3((r() - 0.5) * 0.2, high, (r() - 0.5) * 0.2));
      const curve = new THREE.CatmullRomCurve3([from, bend(0.3), bend(0.7), to]);
      const thick = 0.012 + r() * 0.012;
      stems.push(new THREE.TubeGeometry(curve, byQuality(q, 6, 9, 12), thick, 5));
      for (let t = 0.08; t < 0.95; t += byQuality(q, 0.2, 0.13, 0.1)) {
        const out = new THREE.Vector3(r() - 0.5, r() - 0.2, r() - 0.5).normalize();
        const at = curve.getPoint(t).addScaledVector(out, thick + 0.012);
        thorns.push(new THREE.ConeGeometry(0.008, 0.04, 3, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, out)).translate(at.x, at.y, at.z));
      }
    }
  }
  const add = (geos: THREE.BufferGeometry[], color: string) => {
    if (!geos.length) return;
    const mesh = new THREE.Mesh(mergePlain(geos), new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
    mesh.castShadow = q !== 'low';
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  add(stems, '#6b4c30');
  add(thorns, '#9a7a52');
  return { group, dispose: disposer(group) };
};

/** Webs: one spread on the paving, two hung slantwise over it. */
export const buildWeb: Builder = (_ts, tiles) => {
  const group = new THREE.Group();
  const map = ownTex('ground:web', 256, (c, s) => {
    const r = rng(404);
    const mid = s / 2;
    const spokes = Array.from({ length: 13 }, (_, i) => ((i + (r() - 0.5) * 0.5) / 13) * Math.PI * 2);
    c.strokeStyle = 'rgba(236,238,232,0.95)';
    c.lineWidth = 1.8;
    for (const a of spokes) {
      c.beginPath();
      c.moveTo(mid, mid);
      c.lineTo(mid + Math.cos(a) * mid, mid + Math.sin(a) * mid);
      c.stroke();
    }
    c.lineWidth = 1.2;
    for (let k = 1; k < 9; k++) {
      c.beginPath();
      for (let i = 0; i <= spokes.length; i++) {
        const a = spokes[i % spokes.length];
        const rad = mid * (k / 9) * (0.94 + r() * 0.1);
        const p: [number, number] = [mid + Math.cos(a) * rad, mid + Math.sin(a) * rad];
        if (i) {
          const b = (a + spokes[i - 1]) / 2 + (i === spokes.length ? Math.PI : 0);
          c.quadraticCurveTo(mid + Math.cos(b) * rad * 0.86, mid + Math.sin(b) * rad * 0.86, ...p);
        } else c.moveTo(...p);
      }
      c.stroke();
    }
  });
  const geos: THREE.BufferGeometry[] = [];
  for (const [tx, ty] of tiles) {
    const r = rng(tileSeed(tx, ty) + 23);
    geos.push(new THREE.PlaneGeometry(1.05, 1.05).rotateX(-Math.PI / 2).rotateY(r() * 6).translate(tx, 0.02, ty));
    for (const side of [0, 1]) geos.push(new THREE.PlaneGeometry(0.95, 0.75).rotateX(-0.9 - r() * 0.3).rotateY(r() * 1.2 + side * Math.PI * 0.8).translate(tx, 0.24, ty));
  }
  if (geos.length) {
    const mesh = new THREE.Mesh(mergePlain(geos), new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.9, emissive: new THREE.Color('#8a8f94'), emissiveIntensity: 0.12, emissiveMap: map }));
    mesh.renderOrder = 2;
    mesh.userData.noAO = true;
    excludeFromOverride(mesh);
    group.add(mesh);
  }
  return { group, dispose: disposer(group) };
};

/** A long bone, a rib and a skull, one unit long. */
const bone = () => {
  const g = mergePlain([new THREE.CylinderGeometry(0.07, 0.07, 0.8, 5).rotateZ(Math.PI / 2), ...[-1, 1].flatMap((x) => [-1, 1].map((z) => new THREE.SphereGeometry(0.11, 5, 4).translate(x * 0.42, 0, z * 0.07)))]);
  return g;
};
const rib = () => new THREE.TorusGeometry(0.5, 0.05, 4, 8, Math.PI * 0.9);
const skull = () => mergePlain([new THREE.SphereGeometry(0.5, 8, 6).scale(0.85, 0.9, 1), new THREE.BoxGeometry(0.5, 0.35, 0.4).translate(0, -0.35, 0.3)]);

export const buildBones: Builder = (_ts, tiles, q) => {
  const group = new THREE.Group();
  const m = (mat('bone') as THREE.MeshStandardMaterial).clone();
  const kinds: Array<[string, () => THREE.BufferGeometry, number, number]> = [
    ['bone', bone, byQuality(q, 9, 14, 18), 0.2],
    ['rib', rib, byQuality(q, 2, 4, 5), 0.17],
    ['skull', skull, 2, 0.13],
  ];
  const pose = new THREE.Object3D();
  const tone = new THREE.Color();
  kinds.forEach(([name, make, per, size], kind) => {
    if (!tiles.length) return;
    const geo = cachedGeo(`ground:${name}`, make);
    geo.userData.shared = true;
    const mesh = new THREE.InstancedMesh(geo, m, tiles.length * per);
    tiles.forEach(([tx, ty], t) => {
      const r = rng(tileSeed(tx, ty) + 31 + kind);
      for (let i = 0; i < per; i++) {
        const s = size * (0.75 + r() * 0.5);
        pose.position.set(tx + (r() - 0.5) * 0.88, name === 'skull' ? s * 0.42 : 0.012 + r() * 0.03, ty + (r() - 0.5) * 0.88);
        pose.rotation.set((r() - 0.5) * 0.4, r() * 6.3, (r() - 0.5) * 0.4);
        pose.scale.setScalar(s);
        pose.updateMatrix();
        mesh.setMatrixAt(t * per + i, pose.matrix);
        mesh.setColorAt(t * per + i, tone.setScalar(0.7 + r() * 0.35));
      }
    });
    mesh.castShadow = q !== 'low';
    mesh.receiveShadow = true;
    group.add(mesh);
  });
  return { group, dispose: disposer(group) };
};

/** Tall dry grass, as high as a figure's waist. */
export const buildGrass: Builder = (_ts, tiles, q) => {
  const group = new THREE.Group();
  const per = byQuality(q, 34, 60, 90);
  const at: number[] = [];
  const colors: number[] = [];
  const root = new THREE.Color('#2f3a1c');
  const tip = new THREE.Color();
  for (const [tx, ty] of tiles) {
    const r = rng(tileSeed(tx, ty) + 47);
    for (let i = 0; i < per; i++) {
      const x = tx + (r() - 0.5) * 0.96;
      const z = ty + (r() - 0.5) * 0.96;
      const a = r() * Math.PI * 2;
      const high = 0.26 + r() * 0.3;
      const lean = 0.05 + r() * 0.12;
      const w = 0.011 + r() * 0.009;
      const [dx, dz] = [Math.cos(a), Math.sin(a)];
      const mid = [x + dz * lean * 0.3, high * 0.6, z + dx * lean * 0.3];
      const top = [x + dz * lean, high, z + dx * lean];
      tip.setHSL(0.17 + r() * 0.07, 0.35 + r() * 0.15, 0.3 + r() * 0.16);
      const half = root.clone().lerp(tip, 0.6);
      const tri = (...ps: Array<[number[], THREE.Color]>) => ps.forEach(([p, c]) => (at.push(...p), colors.push(c.r, c.g, c.b)));
      const l0 = [x - dx * w, 0, z - dz * w];
      const r0 = [x + dx * w, 0, z + dz * w];
      const l1 = [mid[0] - dx * w * 0.8, mid[1], mid[2] - dz * w * 0.8];
      const r1 = [mid[0] + dx * w * 0.8, mid[1], mid[2] + dz * w * 0.8];
      tri([l0, root], [r0, root], [r1, half]);
      tri([l0, root], [r1, half], [l1, half]);
      tri([l1, half], [r1, half], [top, tip]);
    }
  }
  if (at.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    // lit as the ground is, whichever way a blade turns
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(at.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 }));
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return { group, dispose: disposer(group) };
};
