// The company: the four heroes as large miniatures on stone plinths, before two banners in the hall; out in
// another land (titleLands.ts) only they and the lights on them stay.
import * as THREE from 'three';
import { HERO_ORDER, type HeroClass } from '../engine/types';
import { clamp01, rng } from '../lib/math';
import { scaleUv } from './geometry';
import { clothMaterial, glowMaterial, metalMaterial, stoneMaterial } from './materials';
import { mergeAll, type Stage, type StageCtx } from './menuStages';
import { createHeroRig, loadFigures } from './models';
import type { Rig, RigAnim } from './types';

/** Where it stands in the title scene's world. */
export const COMPANY = new THREE.Vector3(-19, 0, 9.5);
/** The miniatures are shown large, as on a collector's shelf. */
const FIG_SCALE = 2.7;
const PLINTH_H = 1.0;

export interface CompanyStage extends Stage {
  play(cls: HeroClass, anim: RigAnim): void;
  /** In the hall, or out in a land. */
  setIndoors(v: boolean): void;
}

export function buildCompany(ctx: StageCtx): CompanyStage {
  const group = new THREE.Group();
  group.name = 'company';
  ctx.scene.add(group);
  const view = new THREE.Vector3(COMPANY.x, 3.6, COMPANY.z + 10.5);

  // plinths in a shallow arc, each turned to the viewer
  const slots = HERO_ORDER.map((cls, i) => {
    const k = i - 1.5;
    const base = new THREE.Vector3(COMPANY.x + k * 3.1, PLINTH_H, COMPANY.z - Math.abs(k) * 0.7);
    const holder = new THREE.Group();
    holder.position.copy(base);
    holder.scale.setScalar(FIG_SCALE);
    holder.rotation.y = Math.atan2(view.x - base.x, view.z - base.z);
    group.add(holder);
    return { cls, base, holder, rig: null as Rig | null };
  });
  addPlinths(ctx, group, slots.map((s) => s.base));
  const hall = new THREE.Group();
  group.add(hall);
  addBanners(ctx, hall);

  // a low warm glow behind the company rims the figures (its source stays out of sight;
  // visible fires this close to the camera blinded the shots)
  const rim = new THREE.PointLight('#ff8a40', 24, 16, 1.8);
  rim.position.set(COMPANY.x, 2.6, COMPANY.z - 3.6);
  group.add(rim);
  // two more wash the wall behind them, and the moon finds the left side of everyone
  for (const side of [-1, 1]) {
    const wash = new THREE.SpotLight('#ffa05c', 120, 16, 0.85, 1, 1.5);
    wash.position.set(COMPANY.x + side * 5, 0.4, COMPANY.z - 5.4);
    wash.target.position.set(COMPANY.x + side * 4, 5, 1.2);
    hall.add(wash, wash.target);
  }
  const cool = new THREE.DirectionalLight('#8fa9ff', 0.55);
  cool.position.set(COMPANY.x - 9, 7, COMPANY.z + 5);
  cool.target.position.set(COMPANY.x, 1.5, COMPANY.z);
  group.add(cool, cool.target);
  // and a warm light from above, as on a display shelf
  // that narrows onto the hero in focus
  const key = new THREE.SpotLight('#ffd2a0', 170, 32, 0.5, 0.65, 1.6);
  key.position.set(COMPANY.x + 1.5, 10, COMPANY.z + 7);
  key.target.position.set(COMPANY.x, 1.6, COMPANY.z - 0.6);
  group.add(key, key.target);
  const keyAim = key.target.position.clone();
  const keyFrom = key.position.clone();
  let keyAngle = 0.5;
  let focusCls: HeroClass | null = null;

  let disposed = false;
  let reduced = ctx.reducedMotion;
  loadFigures(HERO_ORDER)
    .then(() => {
      if (disposed) return;
      slots.forEach((s, i) => {
        s.rig = createHeroRig(s.cls, { seed: i + 1, quality: ctx.quality, reducedMotion: reduced });
        s.rig.setStageLight?.(0.3, '#ffb27a', 0.5);
        s.holder.add(s.rig.root);
        s.rig.update(0, 0);
      });
    })
    .catch(() => {
      // without the models the plinths stay empty; the menu still works
    });

  const play = (cls: HeroClass, anim: RigAnim) => slots.find((s) => s.cls === cls)?.rig?.play(anim);
  return {
    shot({ hero: focus }) {
      focusCls = focus;
      const s = slots.find((x) => x.cls === focus);
      if (!s) return { pos: view.clone(), look: new THREE.Vector3(COMPANY.x, 2.4, COMPANY.z - 0.6) };
      // a medium shot from straight in front: the others stand beside it, never before it
      return {
        pos: s.base.clone().add(new THREE.Vector3(0, 0, 7.4)).setY(2.9),
        look: s.base.clone().setY(PLINTH_H + 1.25),
      };
    },
    apply(s, prev) {
      // a newly chosen hero cheers
      if (s.stage === 'company' && s.hero && s.hero !== prev.hero && !reduced) play(s.hero, 'cheer');
    },
    play,
    setIndoors(v) {
      hall.visible = v;
    },
    setReducedMotion(v) {
      reduced = v;
      for (const s of slots) s.rig?.setReducedMotion(v);
    },
    update(dt, t) {
      for (const s of slots) s.rig?.update(dt, t);
      const s = slots.find((x) => x.cls === focusCls);
      if (s) {
        keyAim.set(s.base.x, PLINTH_H + 1, s.base.z);
        keyFrom.set(s.base.x + 1, 6.5, s.base.z + 7);
        keyAngle = 0.36;
      } else {
        keyAim.set(COMPANY.x, 1.6, COMPANY.z - 0.6);
        keyFrom.set(COMPANY.x + 1.5, 10, COMPANY.z + 7);
        keyAngle = 0.5;
      }
      const k = dt > 0 ? 1 - Math.exp(-dt * 3) : 1;
      key.target.position.lerp(keyAim, k);
      key.position.lerp(keyFrom, k);
      key.angle += (keyAngle - key.angle) * k;
      key.intensity = 200 - 105 * clamp01((0.5 - key.angle) / 0.14); // nearer to the one hero: weaker
      key.target.updateMatrixWorld();
    },
    dispose() {
      disposed = true;
      for (const s of slots) s.rig?.dispose();
    },
  };
}

/** An eight-sided plinth, stepped at the foot and capped, under each of `bases`. */
function addPlinths({ own, quality }: StageCtx, group: THREE.Group, bases: THREE.Vector3[]) {
  const stone = stoneMaterial('#5e5850');
  const trim = stoneMaterial('#7d766a');
  const parts: THREE.BufferGeometry[] = [];
  const caps: THREE.BufferGeometry[] = [];
  for (const { x, z } of bases) {
    const drum = new THREE.CylinderGeometry(1.08, 1.18, PLINTH_H - 0.2, 8);
    // the stone's grain at its own size: once round is seven units, up is under one
    const uv = drum.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 7, uv.getY(i) * 0.85);
    drum.rotateY(Math.PI / 8);
    drum.translate(x, (PLINTH_H - 0.2) / 2 + 0.1, z);
    parts.push(drum);
    const step = scaleUv(new THREE.CylinderGeometry(1.42, 1.5, 0.12, 8), 6, 1.6);
    step.rotateY(Math.PI / 8);
    step.translate(x, 0.06, z);
    caps.push(step);
    const top = scaleUv(new THREE.CylinderGeometry(1.26, 1.2, 0.12, 8), 6, 1.6);
    top.rotateY(Math.PI / 8);
    top.translate(x, PLINTH_H - 0.06, z);
    caps.push(top);
  }
  const body = new THREE.Mesh(own(mergeAll(parts)), stone);
  const capMesh = new THREE.Mesh(own(mergeAll(caps)), trim);
  for (const m of [body, capMesh]) {
    m.castShadow = quality !== 'low';
    m.receiveShadow = true;
    group.add(m);
  }
}

/** Two banners on iron poles behind the company. */
function addBanners({ own, quality }: StageCtx, group: THREE.Group) {
  const iron = metalMaterial('blackiron');
  // a copy: library materials are cached and shared, and the banner shows both faces
  const cloth = own(clothMaterial('#5a1410').clone());
  cloth.side = THREE.DoubleSide;
  cloth.emissive.set('#5a1410');
  cloth.emissiveIntensity = 0.12;
  const r = rng(17);
  for (const side of [-1, 1]) {
    const x = COMPANY.x + side * 3.1; // between two heroes, clear of the headings at the screen's left
    const z = COMPANY.z - 5.2;
    const pole = new THREE.Mesh(own(new THREE.CylinderGeometry(0.06, 0.08, 6.2, 8).translate(x, 3.1, z)), iron);
    const bar = new THREE.Mesh(own(new THREE.CylinderGeometry(0.04, 0.04, 1.9, 6).rotateZ(Math.PI / 2).translate(x, 5.9, z + 0.05)), iron);
    // a hanging cloth with a slight sway and a forked tail
    const g = new THREE.PlaneGeometry(1.7, 3.4, 6, 12);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / 1.7 + 0.5;
      const v = 0.5 - p.getY(i) / 3.4;
      p.setZ(i, Math.sin(v * 5 + side + r()) * 0.08 * v + Math.sin(u * 3) * 0.05);
      if (v > 0.85) p.setY(i, p.getY(i) + Math.abs(u - 0.5) * 0.5 * (v - 0.85) * 6);
    }
    g.computeVertexNormals();
    g.translate(x, 5.85 - 1.7, z + 0.1);
    const banner = new THREE.Mesh(own(g), cloth);
    // an ember sigil sewn on the cloth
    const sigil = new THREE.Mesh(own(new THREE.RingGeometry(0.2, 0.3, 6).translate(x, 4.6, z + 0.2)), glowMaterial('#c8561c', 0.5));
    for (const m of [pole, bar, banner]) {
      m.castShadow = quality === 'high';
      group.add(m);
    }
    group.add(sigil);
  }
}
