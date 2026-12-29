// The rope bridge over a chasm, and its cutting.

import * as THREE from 'three';
import type { Quality } from '../types';
import { cached, cyl, instance, Kit, rbox, rock, T, torus, tube } from './kit';
import { mat } from './kitMaterials';
import { rand, rng, smooth01, span } from '../../lib/math';
import { modelsReducedMotion } from './motion';
import { cachedGeo } from './kitCache';
import { base, budget, disposeBase, fxDust, poolOf, tickBase, type Base, type SetPiece, type Tile } from './pieceKit';

export interface BridgeProp extends SetPiece {
  /** ~1.6 s: the ropes snap at the posts, the planks fall away into the pit (middle first); the posts and rope ends remain. */
  cut(): Promise<void>;
  /** Whole again (previews). */
  reset(): void;
  readonly intact: boolean;
}

/** Half the deck's width. */
const HW = 0.28;

/** A bridge over `n` tiles: its length between the posts, and the height of its foot and hand ropes at s (0..1 along it). */
const bridgeCurve = (n: number) => {
  const dip = Math.min(0.13, 0.04 * n);
  return {
    length: n + 0.3,
    sag: (s: number) => 0.02 - dip * (1 - (2 * s - 1) ** 2),
    handY: (s: number) => 0.36 - 0.1 * (1 - (2 * s - 1) ** 2) * Math.min(1, n * 0.4),
  };
};
type BridgeCurve = ReturnType<typeof bridgeCurve>;

/** The foot and hand ropes and the ties between them. */
const ropeParts = (n: number, quality: Quality) =>
  cached(`sp:bridge_ropes:${n}`, quality, (k) => {
    const { length: L, sag, handY } = bridgeCurve(n);
    const N = k.seg(8, 14, 20) + n * 4;
    for (const z of [-HW, HW]) {
      const foot: Array<[number, number, number]> = [];
      const hand: Array<[number, number, number]> = [];
      for (let i = 0; i <= N; i++) {
        const s = i / N;
        foot.push([s * L, sag(s) - 0.012, z]);
        hand.push([s * L, handY(s), z * 1.05]);
      }
      k.add('rope', tube(foot, 0.012, N, 5));
      k.add('rope', tube(hand, 0.012, N, 5));
      const ties = Math.round(L / 0.3);
      for (let i = 1; i < ties; i++) {
        const s = i / ties;
        k.between('rope', { x: s * L, y: sag(s), z }, { x: s * L, y: handY(s), z: z * 1.05 }, (len) => cyl(0.005, 0.005, len, 4));
      }
    }
  });

/** One end's pair of posts at x = 0 (the stakes on the outer side, -X). */
const postParts = (quality: Quality) =>
  cached('sp:bridge_posts', quality, (k) => {
    for (const z of [-HW, HW]) {
      const zz = z * 1.05;
      k.add('wood', T(cyl(0.034, 0.04, 0.46, k.seg(6, 8, 10)), 0, 0.23, zz), { swap: true });
      k.add('wood', T(cyl(0.0, 0.036, 0.05, k.seg(6, 8, 10)), 0, 0.485, zz));
      for (const y of [0.04, 0.36]) k.add('rope', T(torus(0.042, 0.01, 4, 10), 0, y, zz, Math.PI / 2, 0, 0));
      k.add('stoneDark', T(rock(z > 0 ? 3 : 1, 0.06, 0, 0.3), -0.08, 0.02, zz + 0.04, 0, 0, 0, 1, 0.5, 1));
    }
  });

/** One plank of the deck. */
const plankGeo = () =>
  cachedGeo('sp:plank', () => {
    const k = new Kit('medium');
    k.add('wood', rbox(k, 0.11, 0.024, 0.6, 0.006), { uv: 1.4, swap: true });
    return k.build()[0].geo;
  });

/**
 * A dangling rope end, once cut: it hangs from its post (`hand`: from the head) to the rim edge,
 * then down the pit wall.
 */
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

/** A plank: where it lies in the deck, and how it falls. */
interface Plank {
  p: THREE.Vector3;
  r: THREE.Euler;
  v: THREE.Vector3;
  w: THREE.Vector3;
  /** Seconds before it lets go (the middle ones first). */
  delay: number;
  show: boolean;
}

/** The deck's planks, laid a little askew (`seed`), with the odd one missing. */
function layPlanks(count: number, n: number, curve: BridgeCurve, seed: number): Plank[] {
  const r = rng(seed);
  const L = curve.length;
  const planks: Plank[] = [];
  for (let i = 0; i < count; i++) {
    const s = (i + 0.5) / count;
    const x = 0.06 + s * (L - 0.12);
    const missing = n > 1 && r() < 0.06;
    planks.push({
      p: new THREE.Vector3(x, curve.sag(x / L) + 0.012, (r() - 0.5) * 0.04),
      r: new THREE.Euler((r() - 0.5) * 0.05, (r() - 0.5) * 0.12, (r() - 0.5) * 0.06),
      v: new THREE.Vector3(),
      w: new THREE.Vector3(),
      delay: Math.abs(s - 0.5) * 0.5 + r() * 0.1,
      show: !missing,
    });
  }
  return planks;
}

/** The deck: its planks as one instanced mesh, and their fall. */
function createDeck(b: Base, frame: THREE.Object3D, n: number, curve: BridgeCurve, seed: number) {
  const count = Math.round((curve.length - 0.12) / 0.15);
  const mesh = new THREE.InstancedMesh(plankGeo(), mat('wood'), count);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  frame.add(mesh);
  b.owned.push({ dispose: () => mesh.dispose() });
  const planks = layPlanks(count, n, curve, seed);
  const home = planks.map((q) => ({ p: q.p.clone(), r: q.r.clone() }));
  const dummy = new THREE.Object3D();
  const write = () => {
    planks.forEach((q, i) => {
      dummy.position.copy(q.p);
      dummy.rotation.copy(q.r);
      dummy.scale.setScalar(q.show && q.p.y > -1.6 ? 1 : 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  write();
  return {
    reset() {
      planks.forEach((q, i) => {
        q.p.copy(home[i].p);
        q.r.copy(home[i].r);
      });
      write();
    },
    /** The ropes are gone: each plank gets its own tumble. */
    letGo() {
      for (const q of planks) {
        q.v.set(rand(-0.2, 0.2), rand(0, 0.4), rand(-0.3, 0.3));
        q.w.set(rand(-4, 4), rand(-2, 2), rand(-5, 5));
      }
    },
    /** `t`: seconds since the cut. */
    fall(t: number, dt: number) {
      for (const q of planks) {
        if (t < q.delay) {
          if (!modelsReducedMotion()) q.p.y += Math.sin(t * 50) * 0.0008;
          continue;
        }
        q.v.y -= 9.8 * dt;
        q.p.addScaledVector(q.v, dt);
        q.r.x += q.w.x * dt;
        q.r.y += q.w.y * dt;
        q.r.z += q.w.z * dt;
      }
      write();
    },
  };
}

/** The eight rope ends left on the posts (hidden until the cut). */
function ropeTails(frame: THREE.Object3D, curve: BridgeCurve): THREE.Mesh[] {
  const tails: THREE.Mesh[] = [];
  for (const end of [0, 1]) {
    for (const z of [-HW, HW]) {
      for (const hand of [false, true]) {
        const m = new THREE.Mesh(tailGeo(hand), mat('rope'));
        m.castShadow = true;
        m.position.set(end ? curve.length : 0, hand ? curve.handY(0) : 0.02, hand ? z * 1.05 : z);
        m.rotation.y = end ? Math.PI : 0;
        m.visible = false;
        frame.add(m);
        tails.push(m);
      }
    }
  }
  return tails;
}

/** The way a bridge goes over its chasm: along the board's x or its y. */
export type Crossing = 'x' | 'y';

/**
 * A rope-and-plank bridge over chasm tiles (grid frame): one span for each row of them across
 * (`crossing`; unless told, a line of tiles is crossed along its length), all cut together.
 */
export function createBridge(tiles: Tile[], quality: Quality = 'medium', crossing?: Crossing): BridgeProp {
  const alongX = (crossing ?? (tiles.every(([, y]) => y === tiles[0][1]) ? 'x' : 'y')) === 'x';
  const rows = new Map<number, Tile[]>();
  for (const t of tiles) {
    const row = alongX ? t[1] : t[0];
    rows.set(row, [...(rows.get(row) ?? []), t]);
  }
  const spans = [...rows.values()].map((row) => createSpan(row, alongX, quality));
  if (spans.length === 1) return spans[0];
  const root = new THREE.Group();
  root.name = 'rope_bridge';
  for (const s of spans) root.add(s.root);
  return {
    root,
    get intact() {
      return spans.every((s) => s.intact);
    },
    reset: () => spans.forEach((s) => s.reset()),
    cut: async () => void (await Promise.all(spans.map((s) => s.cut()))),
    update: (dt, t) => spans.forEach((s) => s.update(dt, t)),
    dispose: () => spans.forEach((s) => s.dispose()),
  };
}

/** One span over a straight line of tiles, anchored to two posts on the rim beyond each end. The deck sags slightly below the floor at mid-span. */
function createSpan(tiles: Tile[], alongX: boolean, quality: Quality): BridgeProp {
  const sorted = [...tiles].sort((a, c) => a[0] - c[0] || a[1] - c[1]);
  const first = sorted[0];
  const n = sorted.length;
  const curve = bridgeCurve(n);
  const L = curve.length;
  const b = base('rope_bridge');
  // local frame: span along +X from the start post (x = 0) to the end post (x = L)
  const frame = new THREE.Group();
  if (alongX) frame.position.set(first[0] - 0.65, 0, first[1]);
  else frame.position.set(first[0], 0, first[1] - 0.65);
  frame.rotation.y = alongX ? 0 : -Math.PI / 2;
  b.root.add(frame);
  const ropes = new THREE.Group();
  instance(ropeParts(n, quality).parts, ropes);
  frame.add(ropes);
  const posts = postParts(quality).parts;
  for (const end of [0, 1]) {
    const g = new THREE.Group();
    g.position.x = end ? L : 0;
    g.rotation.y = end ? Math.PI : 0;
    instance(posts, g);
    frame.add(g);
  }
  const deck = createDeck(b, frame, n, curve, n * 13 + first[0] * 3 + first[1]);
  const tails = ropeTails(frame, curve);
  const norm = poolOf(b, 80, 'normal', frame);
  let intact = true;
  return {
    root: b.root,
    get intact() {
      return intact;
    },
    reset() {
      b.tasks.cancel();
      intact = true;
      ropes.visible = true;
      tails.forEach((m) => (m.visible = false));
      deck.reset();
    },
    cut() {
      if (!intact || b.tasks.busy) return Promise.resolve();
      intact = false;
      ropes.visible = false;
      tails.forEach((m) => {
        m.visible = true;
        m.rotation.z = 1.35;
      });
      for (const x of [0.1, L - 0.1]) for (let i = 0; i < 6 * budget(quality); i++) fxDust(norm, x, 0.1, rand(-0.3, 0.3), 0, 0, 0.5);
      deck.letGo();
      return b.tasks.play(1.7, (k, dt) => {
        const t = k * 1.7;
        // rope ends whip down and swing against the rim: stretched along the span, then hanging
        const a = smooth01(span(t, 0, 0.45));
        tails.forEach((m, i) => {
          const swing = modelsReducedMotion() ? 0 : Math.sin(t * 9 + i) * 0.15 * (1 - span(t, 0.4, 1.6));
          m.rotation.z = (1 - a) * 1.35 + swing * a;
        });
        deck.fall(t, dt);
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
