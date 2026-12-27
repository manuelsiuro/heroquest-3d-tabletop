// The warden statue: a hero pushes it a tile along.

import * as THREE from 'three';
import { Rate } from '../fx/particles';
import type { Quality } from '../types';
import { box, cached, chipBlock, cyl, instance, lathe, sphere, T } from './kit';
import { rand, rng, smooth01, span } from '../../lib/math';
import { modelsReducedMotion } from './motion';
import { cachedGeo, ownTex } from './kitCache';
import { base, budget, decalMaterial, disposeBase, fxDust, poolOf, tickBase, type SetPiece } from './pieceKit';

export interface StatueProp extends SetPiece {
  /**
   * ~1.2 s of grinding, juddering motion one tile along (dx, dy) (local x, z; |dx| + |dy| = 1),
   * dust boiling from the base and scrape marks behind; resolves once the dust has settled
   * (~1.9 s), and at that moment `root.position` has moved by (dx, 0, dy).
   */
  slide(dx: number, dy: number): Promise<void>;
}

/** The hooded warden, his hands on a planted greatsword, on a stepped plinth. */
const statueParts = (quality: Quality) =>
  cached('sp:statue', quality, (k) => {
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

/** The scrape marks it leaves behind. */
const scrapeTex = () =>
  ownTex('sp:scrape', 64, (cx, s) => {
    const r = rng(8);
    for (let i = 0; i < 9; i++) {
      const x = 4 + r() * (s - 8);
      cx.fillStyle = `rgba(200,190,170,${0.25 + r() * 0.35})`;
      cx.fillRect(x, 0, 1 + r() * 2, s);
    }
  });

export function createStatue(quality: Quality = 'medium'): StatueProp {
  const b = base('statue');
  const body = new THREE.Group();
  instance(statueParts(quality).parts, body);
  b.root.add(body);
  const scrapeMat = decalMaterial(scrapeTex(), '#ffffff', false, 0);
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
