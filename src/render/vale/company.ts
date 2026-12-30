// The company on a land's map: the heroes' own figures, large pieces on a small world, who walk its
// roads; and whoever stands before them there.

import * as THREE from 'three';
import { HERO_ORDER, type HeroClass } from '../../engine/types';
import { paintedMaterial } from '../models/nature';
import { createHeroRig, loadFigures } from '../models';
import { createGltfRig } from '../models/gltfRig';
import type { Quality, Rig } from '../types';
import { UNIT, type Land, type Pt } from './land';
import { createGoose, ferry, GOOSE } from './creatures';
import { afloat } from './stage';

/** The company are large pieces on a small world (its houses: SMALL, build.ts). */
const PIECE = 0.44;
/** Tiles a second. */
const PACE = 7;
/** Where each stands round the company's middle. */
const SPOTS: Pt[] = [[0, 0.75], [-0.95, -0.1], [0.95, -0.1], [0, -0.95]];

export interface CompanyOptions {
  quality: Quality;
  reducedMotion: boolean;
  /** Figures came: the map must go on drawing for some seconds. */
  onArrive(seconds: number): void;
  /** Somebody came or went on the road: the shadows are out of date. */
  onShadows(): void;
}

export interface Company {
  /** Its middle, on the sheet. */
  readonly at: Pt;
  /** How many of its figures stand there (they are loaded). */
  readonly size: number;
  readonly walking: boolean;
  /** Stands at a point, looking towards another if one is given. */
  stand(at: Pt, towards?: Pt): void;
  /** Stands where it stood, at the height the ground (or the water) has now. */
  settle(): void;
  /** Walks a road: all of it, or half way to where somebody waits. Without motion it is there at once. */
  walk(line: Pt[], part: 'all' | 'half' | 'rest'): Promise<void>;
  /** The next steps of a walk. */
  stride(dt: number): void;
  /** Somebody stands at a point (their model may still be on its way); nobody, without a name. */
  meet(who: string | undefined, at: Pt, size?: number): void;
  greet(well: boolean): void;
  update(dt: number, time: number): void;
  setReducedMotion(v: boolean): void;
  dispose(): void;
}

export function createCompany(scene: THREE.Scene, land: Land, o: CompanyOptions): Company {
  const pieces: Array<{ rig: Rig; dx: number; dy: number }> = [];
  const group = new THREE.Group();
  scene.add(group);
  let reduced = o.reducedMotion;
  let live = true;
  let spot: Pt = [land.sheet.w / 2, land.sheet.h / 2];
  let heading = 0;
  let step: { line: Pt[]; t: number; end: number; done(): void } | null = null;
  let guest: Rig | null = null;
  /** Whom the map was last told to show (its model may still be on its way). */
  let asked: string | null = null;

  // where their road is water they go in a boat
  const boat = new THREE.Mesh(ferry(), paintedMaterial());
  boat.scale.setScalar(UNIT);
  boat.castShadow = boat.receiveShadow = true;
  boat.visible = false;
  scene.add(boat);
  /** How high they stand in it. */
  const DECK = 0.055;

  const place = () => {
    boat.visible = land.height(...spot) < land.tide.level - 0.02;
    boat.position.copy(afloat(land, ...spot));
    boat.rotation.y = heading;
    for (const { rig, dx, dy } of pieces) {
      if (boat.visible) rig.root.position.copy(boat.position).add(new THREE.Vector3(dx * 0.8 * UNIT, DECK, dy * 0.8 * UNIT));
      else rig.root.position.copy(afloat(land, spot[0] + dx, spot[1] + dy));
      rig.root.rotation.y = heading;
    }
  };
  const dismiss = () => {
    if (!guest) return;
    scene.remove(guest.root);
    guest.dispose();
    guest = null;
    o.onShadows();
  };

  void loadFigures(HERO_ORDER)
    .then(() => {
      if (!live) return;
      HERO_ORDER.forEach((cls: HeroClass, i) => {
        const rig = createHeroRig(cls, { seed: i + 1, quality: o.quality, reducedMotion: reduced });
        rig.root.scale.setScalar(PIECE);
        // (loaded with the company already on its way)
        if (step) rig.setMoving(true);
        group.add(rig.root);
        pieces.push({ rig, dx: SPOTS[i][0], dy: SPOTS[i][1] });
      });
      place();
      o.onArrive(3);
    })
    // the map can do without its figures: the names over it still say where the company is
    .catch((e: unknown) => console.warn('vale map: no figures', e));

  return {
    get at() {
      return spot;
    },
    get size() {
      return pieces.length;
    },
    get walking() {
      return step !== null;
    },
    stand(at, towards) {
      spot = at;
      if (towards) heading = Math.atan2(towards[0] - at[0], towards[1] - at[1]);
      place();
    },
    settle: place,
    walk(line, part) {
      if (reduced) {
        // no journey to watch: there at once
        spot = line[part === 'half' ? Math.floor(line.length / 2) : line.length - 1];
        place();
        return Promise.resolve();
      }
      return new Promise((done) => {
        pieces.forEach((p) => p.rig.setMoving(true));
        step = { line, t: part === 'rest' ? 0.5 : 0, end: part === 'half' ? 0.5 : 1, done };
      });
    },
    stride(dt) {
      if (!step) return;
      const n = step.line.length - 1;
      step.t = Math.min(step.end, step.t + (dt * PACE * 3) / n);
      const f = step.t * n;
      const i = Math.min(n - 1, Math.floor(f));
      const [a, b] = [step.line[i], step.line[i + 1]];
      spot = [a[0] + (b[0] - a[0]) * (f - i), a[1] + (b[1] - a[1]) * (f - i)];
      const turn = Math.atan2(b[0] - a[0], b[1] - a[1]);
      heading += Math.atan2(Math.sin(turn - heading), Math.cos(turn - heading)) * Math.min(1, dt * 9);
      place();
      if (step.t < step.end) return;
      pieces.forEach((p) => p.rig.setMoving(false));
      const { done } = step;
      step = null;
      done();
    },
    meet(who, at, size = 1) {
      if (asked === (who ?? '')) return;
      dismiss();
      asked = who ?? '';
      if (!who) return;
      void (who === GOOSE ? Promise.resolve() : loadFigures([who]))
        .then(() => {
          if (!live || asked !== who) return;
          const rig = who === GOOSE ? createGoose() : createGltfRig(who, { seed: 5, quality: o.quality, reducedMotion: reduced }, 'companion');
          rig.root.scale.setScalar(PIECE * size);
          rig.root.position.copy(afloat(land, ...at));
          rig.root.rotation.y = Math.atan2(spot[0] - at[0], spot[1] - at[1]);
          scene.add(rig.root);
          guest = rig;
          o.onArrive(4);
          o.onShadows();
        })
        .catch((e: unknown) => console.warn('vale map: nobody to show', e));
    },
    greet: (well) => void guest?.play(well ? 'cheer' : 'attack'),
    update(dt, time) {
      for (const p of pieces) p.rig.update(dt, time);
      guest?.update(dt, time);
    },
    setReducedMotion(v) {
      reduced = v;
      if (v && step) step.t = step.end;
      pieces.forEach((p) => p.rig.setReducedMotion(v));
      guest?.setReducedMotion(v);
    },
    dispose() {
      live = false;
      step?.done();
      dismiss();
      pieces.forEach((p) => p.rig.dispose());
      boat.geometry.dispose();
      boat.material.dispose();
    },
  };
}
