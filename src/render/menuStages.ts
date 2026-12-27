// The two stages the menu camera turns to, beside the gate of the title scene:
// the company (the four heroes as large miniatures on stone plinths, before two
// banners) off to the left, and the war table (a drawn map of
// the descent with a marker per quest, lit by candles) off to the right. Both
// sit outside the title's framing, so the title view is unchanged.

import * as THREE from 'three';
import { Biome, HERO_ORDER, HeroClass } from '../engine/types';
import { QUESTS } from '../content/quests';
import { clothMaterial, glowMaterial, metalMaterial, paintMaterial, stoneMaterial, woodMaterial } from './materials';
import { createHeroRig, loadFigures } from './models';
import type { Quality, Rig, RigAnim } from './types';
import { clamp01, rng } from '../lib/math';
import { mergePlain, plain } from './geometry';
import { makeCanvas } from './canvas';

export type MenuStage = 'gate' | 'company' | 'map';
export type QuestMark = 'locked' | 'open' | 'done';

/** What the menu screens ask the scene to show. */
export interface MenuState {
  stage: MenuStage;
  /** The hero the company shot is on (null: the whole company). */
  hero: HeroClass | null;
  /** The quest marker the war table shot leans to (index in campaign order). */
  quest: number | null;
  /** One mark per quest, in campaign order. */
  marks: QuestMark[];
  /** Where the subject sits on screen, as a fraction from the centre (x right, y down). */
  shift: [number, number];
}

export const INITIAL_MENU_STATE: MenuState = { stage: 'gate', hero: null, quest: null, marks: [], shift: [0, 0] };

/** Where each stage stands in the title scene's world. */
const COMPANY = new THREE.Vector3(-19, 0, 9.5);
const TABLE = new THREE.Vector3(20, 0, 9.5);
/** The miniatures are shown large, as on a collector's shelf. */
const FIG_SCALE = 2.7;
const PLINTH_H = 1.0;
const TABLE_H = 1.5;
const MAP_W = 4.2;
const MAP_D = 2.6;

/**
 * Map spots of the quests, in campaign order (u right, v down the sheet): a road winding down
 * the sheet, right along the top, back left through the middle, right again along the foot.
 * One per quest (a test checks).
 */
export const SITES: Array<[number, number]> = [
  [0.13, 0.24],
  [0.31, 0.31],
  [0.5, 0.22],
  [0.69, 0.3],
  [0.76, 0.56],
  [0.56, 0.48],
  [0.37, 0.58],
  [0.16, 0.62],
  [0.33, 0.84],
  [0.6, 0.8],
];
/** The setting of each site (its glyph on the map). */
const SITE_BIOMES: Biome[] = QUESTS.map((q) => q.biome);

export interface StageCtx {
  scene: THREE.Scene;
  quality: Quality;
  reducedMotion: boolean;
  own<T extends { dispose(): void }>(x: T): T;
  /** A small candle flame (billboard) at a world position. */
  addFlame(pos: THREE.Vector3, scale: number, seed: number): void;
}

export interface CameraShot {
  pos: THREE.Vector3;
  look: THREE.Vector3;
}

/** A stage beside the gate: where the camera goes for it, and how it follows the menu state. */
export interface Stage {
  shot(s: MenuState): CameraShot;
  /** The menu state changed (`prev`: the one before). */
  apply?(s: MenuState, prev: MenuState): void;
  update(dt: number, t: number): void;
  setReducedMotion?(v: boolean): void;
  dispose?(): void;
}

// ---------------------------------------------------------------- the company

export interface CompanyStage extends Stage {
  play(cls: HeroClass, anim: RigAnim): void;
}

export function buildCompany(ctx: StageCtx): CompanyStage {
  const { scene, own } = ctx;
  const group = new THREE.Group();
  group.name = 'company';
  scene.add(group);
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

  {
    const stone = stoneMaterial('#5e5850');
    const trim = stoneMaterial('#7d766a');
    const parts: THREE.BufferGeometry[] = [];
    const caps: THREE.BufferGeometry[] = [];
    for (const s of slots) {
      const drum = new THREE.CylinderGeometry(1.08, 1.18, PLINTH_H - 0.2, 8);
      // the stone's grain at its own size: once round is seven units, up is under one
      const uv = drum.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 0.35);
      drum.rotateY(Math.PI / 8);
      drum.translate(s.base.x, (PLINTH_H - 0.2) / 2 + 0.1, s.base.z);
      parts.push(drum);
      const step = new THREE.CylinderGeometry(1.42, 1.5, 0.12, 8);
      step.rotateY(Math.PI / 8);
      step.translate(s.base.x, 0.06, s.base.z);
      caps.push(step);
      const top = new THREE.CylinderGeometry(1.26, 1.2, 0.12, 8);
      top.rotateY(Math.PI / 8);
      top.translate(s.base.x, PLINTH_H - 0.06, s.base.z);
      caps.push(top);
    }
    const body = new THREE.Mesh(own(mergeAll(parts)), stone);
    const capMesh = new THREE.Mesh(own(mergeAll(caps)), trim);
    for (const m of [body, capMesh]) {
      m.castShadow = ctx.quality !== 'low';
      m.receiveShadow = true;
      group.add(m);
    }
  }

  // two banners on iron poles behind the company
  {
    const iron = metalMaterial('blackiron');
    // a copy: library materials are cached and shared, and the banner shows both faces
    const cloth = own(clothMaterial('#5a1410').clone());
    cloth.side = THREE.DoubleSide;
    cloth.emissive.set('#5a1410');
    cloth.emissiveIntensity = 0.22; // no light reaches them there: enough of their own to show the red
    const r = rng(17);
    for (const side of [-1, 1]) {
      const x = COMPANY.x + side * 6.8;
      const z = COMPANY.z - 2.6;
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
        m.castShadow = ctx.quality === 'high';
        group.add(m);
      }
      group.add(sigil);
    }
  }

  // a low warm glow behind the company rims the figures (its source stays out of sight;
  // visible fires this close to the camera blinded the shots)
  {
    const rim = new THREE.PointLight('#ff8a40', 24, 16, 1.8);
    rim.position.set(COMPANY.x, 2.6, COMPANY.z - 3.6);
    group.add(rim);
  }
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

// ---------------------------------------------------------------- the war table

export function buildMap(ctx: StageCtx): Stage {
  const { scene, own } = ctx;
  const group = new THREE.Group();
  group.name = 'war-table';
  scene.add(group);
  const top = TABLE_H;

  // the table: a heavy plank top on four turned legs
  {
    const wood = woodMaterial('dark');
    const parts: THREE.BufferGeometry[] = [];
    parts.push(new THREE.BoxGeometry(4.9, 0.18, 3.3).translate(TABLE.x, top - 0.09, TABLE.z));
    parts.push(new THREE.BoxGeometry(4.5, 0.26, 2.9).translate(TABLE.x, top - 0.3, TABLE.z));
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const leg = new THREE.LatheGeometry(
          [
            [0.0, 0],
            [0.2, 0],
            [0.2, 0.12],
            [0.13, 0.2],
            [0.15, 0.55],
            [0.1, 0.9],
            [0.16, 1.1],
            [0.16, top - 0.4],
            [0.0, top - 0.4],
          ].map(([a, b]) => new THREE.Vector2(a, b)),
          10
        );
        leg.translate(TABLE.x + sx * 2.05, 0, TABLE.z + sz * 1.25);
        parts.push(leg);
      }
    const m = new THREE.Mesh(own(mergeAll(parts)), wood);
    m.castShadow = ctx.quality !== 'low';
    m.receiveShadow = true;
    group.add(m);
  }

  // the map, drawn on a canvas
  {
    const tex = own(new THREE.CanvasTexture(drawMap()));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const sheet = new THREE.Mesh(own(new THREE.PlaneGeometry(MAP_W, MAP_D).rotateX(-Math.PI / 2)), own(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92 })));
    sheet.position.set(TABLE.x, top + 0.005, TABLE.z);
    sheet.receiveShadow = true;
    group.add(sheet);
    // rolled ends
    const roll = own(new THREE.CylinderGeometry(0.07, 0.07, MAP_D + 0.1, 12).rotateX(Math.PI / 2));
    const paper = paintMaterial('#cdb68a', 0.9);
    for (const sx of [-1, 1]) {
      const m = new THREE.Mesh(roll, paper);
      m.position.set(TABLE.x + sx * (MAP_W / 2 + 0.04), top + 0.07, TABLE.z);
      m.castShadow = true;
      group.add(m);
    }
  }

  // candles at three corners, and a dagger pinning the sheet
  {
    const wax = paintMaterial('#e9dcc0', 0.7);
    const iron = metalMaterial('iron');
    const spots: Array<[number, number, number]> = [
      [-2.15, -1.3, 0.55],
      [2.2, -1.25, 0.42],
      [-2.2, 1.3, 0.32],
    ];
    spots.forEach(([dx, dz, h], i) => {
      const x = TABLE.x + dx;
      const z = TABLE.z + dz;
      const c = new THREE.Mesh(own(new THREE.CylinderGeometry(0.075, 0.085, h, 10).translate(x, top + h / 2, z)), wax);
      const dish = new THREE.Mesh(own(new THREE.CylinderGeometry(0.16, 0.18, 0.03, 12).translate(x, top + 0.015, z)), iron);
      group.add(c, dish);
      ctx.addFlame(new THREE.Vector3(x, top + h - 0.01, z), 0.22, i * 1.7);
    });
    const blade = new THREE.Mesh(own(new THREE.BoxGeometry(0.06, 0.02, 0.9).translate(0, 0, -0.45)), iron);
    const grip = new THREE.Mesh(own(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8).rotateX(Math.PI / 2).translate(0, 0, 0.18)), woodMaterial('red'));
    const guard = new THREE.Mesh(own(new THREE.BoxGeometry(0.32, 0.04, 0.05)), iron);
    const dagger = new THREE.Group();
    dagger.add(blade, grip, guard);
    dagger.position.set(TABLE.x + 1.6, top + 0.04, TABLE.z + 1.15);
    dagger.rotation.set(0, 0.9, 0);
    dagger.scale.setScalar(0.6);
    group.add(dagger);
    const light = new THREE.PointLight('#ffb066', 14, 11, 1.8);
    light.position.set(TABLE.x - 0.4, top + 2.3, TABLE.z + 0.6);
    group.add(light);
  }

  // a marker per quest: dark iron token (locked), glowing ember stone (open), red wax seal (done)
  const siteWorld = SITES.map(([u, v]) => new THREE.Vector3(TABLE.x + (u - 0.5) * MAP_W, top, TABLE.z + (v - 0.5) * MAP_D));
  const tokenGeo = own(new THREE.CylinderGeometry(0.1, 0.11, 0.05, 14));
  const gemGeo = own(new THREE.OctahedronGeometry(0.1, 0));
  const sealGeo = own(new THREE.CylinderGeometry(0.14, 0.15, 0.035, 16));
  const ringGeo = own(new THREE.TorusGeometry(0.22, 0.014, 6, 32).rotateX(Math.PI / 2));
  const tokenMat = metalMaterial('blackiron');
  const gemMat = glowMaterial('#ff8a3a', 2.2);
  const sealMat = paintMaterial('#8e1c12', 0.45);
  const ringMat = glowMaterial('#ffc070', 2.6);
  const markers = siteWorld.map((p) => {
    const g = new THREE.Group();
    g.position.copy(p);
    const token = new THREE.Mesh(tokenGeo, tokenMat);
    token.position.y = 0.025;
    const gem = new THREE.Mesh(gemGeo, gemMat);
    gem.scale.set(1, 1.5, 1);
    gem.position.y = 0.2;
    const seal = new THREE.Mesh(sealGeo, sealMat);
    seal.position.y = 0.018;
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.02;
    for (const m of [token, gem, seal]) m.castShadow = true;
    g.add(token, gem, seal, ring);
    group.add(g);
    return { g, token, gem, seal, ring };
  });
  let focusIdx: number | null = null;
  const setMarks = (marks: QuestMark[], focus: number | null) => {
    focusIdx = focus;
    markers.forEach((m, i) => {
      const k = marks[i] ?? 'locked';
      m.token.visible = k === 'locked';
      m.gem.visible = k === 'open';
      m.seal.visible = k === 'done';
      m.ring.visible = i === focus;
    });
  };
  setMarks([], null);

  const view = new THREE.Vector3(TABLE.x, 6.6, TABLE.z + 4.9);
  return {
    shot({ quest: focus }) {
      const look = new THREE.Vector3(TABLE.x, top, TABLE.z + 0.15);
      const pos = view.clone();
      if (focus != null && siteWorld[focus]) {
        // lean toward the quest, without losing the rest of the map
        const d = siteWorld[focus].clone().sub(look).multiplyScalar(0.18);
        d.y = 0;
        look.add(d);
        pos.add(d);
      }
      return { pos, look };
    },
    apply: (s) => setMarks(s.marks, s.quest),
    update(_dt, t) {
      markers.forEach((m, i) => {
        if (m.gem.visible) {
          m.gem.rotation.y = t * 0.9 + i;
          m.gem.position.y = 0.2 + Math.sin(t * 1.8 + i) * 0.03;
        }
        if (m.ring.visible) m.ring.scale.setScalar(1 + Math.sin(t * 3) * 0.08);
      });
      if (focusIdx != null) markers[focusIdx]?.ring.rotation.set(0, t, 0);
    },
  };
}

// ---------------------------------------------------------------- helpers

/** One mesh geometry out of `list` (position, normal and uv kept); the inputs are disposed. */
const mergeAll = (list: THREE.BufferGeometry[]) => mergePlain(list.map((g) => plain(g)));

/** The descent, drawn in ink on old parchment: ten sites joined by a dotted road. No words. */
function drawMap(): HTMLCanvasElement {
  const W = 1024;
  const H = Math.round((W * MAP_D) / MAP_W);
  const [c, g] = makeCanvas(W, H);
  const r = rng(404);
  g.fillStyle = '#d3ba8a';
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 140; i++) {
    const x = r() * W;
    const y = r() * H;
    const rad = 20 + r() * 90;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, r() < 0.5 ? 'rgba(240,222,180,0.22)' : 'rgba(140,96,50,0.10)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // burnt, darker edges
  const edge = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.62);
  edge.addColorStop(0, 'rgba(0,0,0,0)');
  edge.addColorStop(1, 'rgba(90,50,20,0.7)');
  g.fillStyle = edge;
  g.fillRect(0, 0, W, H);

  const ink = 'rgba(52,32,14,0.88)';
  g.strokeStyle = ink;
  g.fillStyle = ink;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // double frame
  g.lineWidth = 3;
  g.strokeRect(22, 22, W - 44, H - 44);
  g.lineWidth = 1.2;
  g.strokeRect(32, 32, W - 64, H - 64);

  // mountains and rubble marks
  for (let i = 0; i < 38; i++) {
    const x = 60 + r() * (W - 120);
    const y = 60 + r() * (H - 120);
    if (SITES.some(([u, v]) => Math.hypot(u * W - x, v * H - y) < 70)) continue;
    const s = 10 + r() * 14;
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(x - s, y + s * 0.5);
    g.lineTo(x, y - s * 0.6);
    g.lineTo(x + s, y + s * 0.5);
    g.stroke();
    g.beginPath();
    g.moveTo(x - s * 0.2, y - s * 0.3);
    g.lineTo(x + s * 0.3, y + s * 0.4);
    g.stroke();
  }

  // the road down, dotted, with a slight wander
  g.lineWidth = 3;
  g.setLineDash([2, 12]);
  g.beginPath();
  SITES.forEach(([u, v], i) => {
    const x = u * W;
    const y = v * H;
    if (i === 0) g.moveTo(x, y);
    else {
      const [pu, pv] = SITES[i - 1];
      const mx = ((pu + u) / 2) * W + (r() - 0.5) * 50;
      const my = ((pv + v) / 2) * H + (r() - 0.5) * 40;
      g.quadraticCurveTo(mx, my, x, y);
    }
  });
  g.stroke();
  g.setLineDash([]);

  // the sites, by setting: gatehouse, catacomb, mine, forge, flooded archive, throne, and the
  // churchyard, the caves, the drowned quarter, the fallen hall
  const paper = 'rgba(211,186,138,1)';
  const glyphs: Record<Biome, (x: number, y: number) => void> = {
    gate: (x, y) => {
      g.fillRect(x - 18, y - 30, 36, 44);
      for (let k = -18; k < 18; k += 12) g.fillRect(x + k, y - 40, 7, 12);
      // cleared first: at fractional positions the paper alone would leave ink at the door's edges
      g.clearRect(x - 6, y - 4, 12, 18);
      g.fillStyle = paper;
      g.fillRect(x - 6, y - 4, 12, 18);
      g.fillStyle = ink;
    },
    catacomb: (x, y) => {
      g.beginPath();
      g.arc(x, y - 8, 20, Math.PI, 0);
      g.lineTo(x + 14, y + 16);
      g.lineTo(x - 14, y + 16);
      g.closePath();
      g.fill();
      g.fillStyle = paper;
      g.beginPath();
      g.arc(x - 8, y - 6, 5.5, 0, Math.PI * 2);
      g.arc(x + 8, y - 6, 5.5, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = ink;
    },
    mine: (x, y) => {
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(x - 20, y + 22);
      g.lineTo(x + 16, y - 18);
      g.stroke();
      g.beginPath();
      g.moveTo(x - 4, y - 30);
      g.quadraticCurveTo(x + 18, y - 26, x + 30, y - 6);
      g.stroke();
    },
    forge: (x, y) => {
      g.beginPath();
      g.moveTo(x - 30, y - 14);
      g.lineTo(x + 24, y - 14);
      g.lineTo(x + 34, y - 6);
      g.lineTo(x + 12, y - 4);
      g.lineTo(x + 8, y + 8);
      g.lineTo(x + 18, y + 18);
      g.lineTo(x - 18, y + 18);
      g.lineTo(x - 8, y + 8);
      g.lineTo(x - 12, y - 4);
      g.lineTo(x - 30, y - 6);
      g.closePath();
      g.fill();
    },
    flooded: (x, y) => {
      g.lineWidth = 3;
      for (let k = 0; k < 3; k++) {
        g.beginPath();
        for (let s = -30; s <= 30; s += 2) {
          const yy = y - 12 + k * 12 + Math.sin(s * 0.25) * 4;
          if (s === -30) g.moveTo(x + s, yy);
          else g.lineTo(x + s, yy);
        }
        g.stroke();
      }
    },
    throne: (x, y) => {
      g.beginPath();
      g.moveTo(x - 28, y + 16);
      g.lineTo(x - 30, y - 16);
      g.lineTo(x - 14, y - 2);
      g.lineTo(x, y - 26);
      g.lineTo(x + 14, y - 2);
      g.lineTo(x + 30, y - 16);
      g.lineTo(x + 28, y + 16);
      g.closePath();
      g.fill();
    },
    graveyard: (x, y) => {
      // a little bell gable and two grave slabs
      g.beginPath();
      g.moveTo(x - 14, y + 16);
      g.lineTo(x - 14, y - 12);
      g.lineTo(x, y - 30);
      g.lineTo(x + 14, y - 12);
      g.lineTo(x + 14, y + 16);
      g.closePath();
      g.fill();
      g.fillStyle = paper;
      g.beginPath();
      g.arc(x, y - 4, 7, Math.PI, 0);
      g.lineTo(x + 7, y + 6);
      g.lineTo(x - 7, y + 6);
      g.fill();
      g.fillStyle = ink;
      for (const ox of [-26, 22]) {
        g.beginPath();
        g.arc(x + ox, y + 6, 6, Math.PI, 0);
        g.lineTo(x + ox + 6, y + 16);
        g.lineTo(x + ox - 6, y + 16);
        g.fill();
      }
    },
    cavern: (x, y) => {
      // a cave mouth with teeth of rock, a rope hanging into it
      g.beginPath();
      g.moveTo(x - 32, y + 16);
      g.quadraticCurveTo(x - 30, y - 30, x, y - 28);
      g.quadraticCurveTo(x + 30, y - 30, x + 32, y + 16);
      g.closePath();
      g.fill();
      g.fillStyle = paper;
      g.beginPath();
      g.moveTo(x - 18, y + 16);
      g.quadraticCurveTo(x - 16, y - 14, x, y - 14);
      g.quadraticCurveTo(x + 16, y - 14, x + 18, y + 16);
      g.closePath();
      g.fill();
      g.fillStyle = ink;
      for (const ox of [-10, -2, 7]) {
        g.beginPath();
        g.moveTo(x + ox - 3, y - 14);
        g.lineTo(x + ox + 3, y - 14);
        g.lineTo(x + ox, y - 4 + (ox % 2) * 2);
        g.fill();
      }
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x + 12, y - 14);
      g.lineTo(x + 12, y + 12);
      g.stroke();
    },
    sunken: (x, y) => {
      // roofs half under the waves
      for (const [ox, w, h] of [
        [-14, 14, 22],
        [12, 12, 16],
      ]) {
        g.beginPath();
        g.moveTo(x + ox - w, y + 6);
        g.lineTo(x + ox - w, y - h + 10);
        g.lineTo(x + ox, y - h - 4);
        g.lineTo(x + ox + w, y - h + 10);
        g.lineTo(x + ox + w, y + 6);
        g.closePath();
        g.fill();
      }
      g.lineWidth = 3;
      for (let k = 0; k < 2; k++) {
        g.beginPath();
        for (let sx = -32; sx <= 32; sx += 2) {
          const yy = y + 6 + k * 9 + Math.sin(sx * 0.3) * 3;
          if (sx === -32) g.moveTo(x + sx, yy);
          else g.lineTo(x + sx, yy);
        }
        g.stroke();
      }
    },
    ruin: (x, y) => {
      // a broken colonnade: three columns, one snapped, a fallen drum
      g.fillRect(x - 32, y + 12, 64, 5);
      for (const [ox, h] of [
        [-22, 36],
        [0, 20],
        [22, 36],
      ]) {
        g.fillRect(x + ox - 4, y + 12 - h, 8, h);
        if (h > 30) g.fillRect(x + ox - 7, y + 12 - h - 4, 14, 4);
      }
      g.fillRect(x - 28, y - 28, 56, 5);
      g.beginPath();
      g.ellipse(x + 9, y + 9, 6, 3, 0.3, 0, Math.PI * 2);
      g.fill();
    },
    // the open air has a map of its own (render/vale): no site of the campaign's lies there
    village: () => {},
    forest: () => {},
    peaks: () => {},
    streets: () => {},
  };

  SITES.forEach(([u, v], i) => {
    const x = u * W;
    const y = v * H - 34;
    g.lineWidth = 2;
    g.fillStyle = ink;
    g.strokeStyle = ink;
    glyphs[SITE_BIOMES[i]](x, y);
  });

  // a compass rose in the lower right
  {
    const x = W - 110;
    const y = H - 100;
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(x, y, 38, 0, Math.PI * 2);
    g.stroke();
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      g.beginPath();
      g.moveTo(x + Math.cos(a) * 52, y + Math.sin(a) * 52);
      g.lineTo(x + Math.cos(a + 0.5) * 12, y + Math.sin(a + 0.5) * 12);
      g.lineTo(x + Math.cos(a - 0.5) * 12, y + Math.sin(a - 0.5) * 12);
      g.closePath();
      if (k === 3) g.fill();
      else g.stroke();
    }
  }
  return c;
}
