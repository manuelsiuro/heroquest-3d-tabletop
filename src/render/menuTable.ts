// The war table: a drawn map of the campaign's land with a marker per chapter, lit by candles.
import * as THREE from 'three';
import { makeCanvas } from './canvas';
import { glowMaterial, metalMaterial, paintMaterial, woodMaterial } from './materials';
import { drawMap, MAP_D, MAP_W } from './menuMapSheet';
import type { QuestMark } from './menuState';
import { mergeAll, SITES, sitesOf, type Stage, type StageCtx } from './menuStages';
import type { RegionId } from '../content/world/region';

/** Where it stands in the title scene's world. */
const TABLE = new THREE.Vector3(20, 0, 9.5);
const TABLE_H = 1.5;

export function buildMap(ctx: StageCtx): Stage {
  const { own } = ctx;
  const group = new THREE.Group();
  group.name = 'war-table';
  ctx.scene.add(group);
  addTable(ctx, group);
  const drawSheet = addSheet(ctx, group);
  addCandles(ctx, group);

  // a marker per quest: dark iron token (locked), glowing ember stone (open), red wax seal (done)
  const siteWorld = SITES.map(() => new THREE.Vector3());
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
    g.visible = false;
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
  /** The land on the table (null: none yet). No land has more chapters than there are markers. */
  let land: RegionId | null = null;
  const lay = (next: RegionId) => {
    if (land === next) return;
    land = next;
    drawSheet(next);
    const sites = sitesOf(next);
    markers.forEach((m, i) => {
      m.g.visible = i < sites.length;
      if (!sites[i]) return;
      const [u, v] = sites[i];
      m.g.position.copy(siteWorld[i].set(TABLE.x + (u - 0.5) * MAP_W, TABLE_H, TABLE.z + (v - 0.5) * MAP_D));
    });
  };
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
      const look = new THREE.Vector3(TABLE.x, TABLE_H, TABLE.z + 0.15);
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
    apply(s) {
      lay(s.land);
      setMarks(s.marks, s.quest);
    },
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

/** A heavy plank top on four turned legs. */
function addTable({ own, quality }: StageCtx, group: THREE.Group) {
  const wood = woodMaterial('dark');
  const parts: THREE.BufferGeometry[] = [];
  parts.push(new THREE.BoxGeometry(4.9, 0.18, 3.3).translate(TABLE.x, TABLE_H - 0.09, TABLE.z));
  parts.push(new THREE.BoxGeometry(4.5, 0.26, 2.9).translate(TABLE.x, TABLE_H - 0.3, TABLE.z));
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
          [0.16, TABLE_H - 0.4],
          [0.0, TABLE_H - 0.4],
        ].map(([a, b]) => new THREE.Vector2(a, b)),
        10
      );
      leg.translate(TABLE.x + sx * 2.05, 0, TABLE.z + sz * 1.25);
      parts.push(leg);
    }
  const m = new THREE.Mesh(own(mergeAll(parts)), wood);
  m.castShadow = quality !== 'low';
  m.receiveShadow = true;
  group.add(m);
}

/** The map on the table, its ends rolled; gives what draws a land on it. */
function addSheet({ own }: StageCtx, group: THREE.Group): (land: RegionId) => void {
  const tex = own(new THREE.CanvasTexture(makeCanvas(2, 2)[0]));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const sheet = new THREE.Mesh(own(new THREE.PlaneGeometry(MAP_W, MAP_D).rotateX(-Math.PI / 2)), own(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92 })));
  sheet.position.set(TABLE.x, TABLE_H + 0.005, TABLE.z);
  sheet.receiveShadow = true;
  group.add(sheet);
  // rolled ends
  const roll = own(new THREE.CylinderGeometry(0.07, 0.07, MAP_D + 0.1, 12).rotateX(Math.PI / 2));
  const paper = paintMaterial('#cdb68a', 0.9);
  for (const sx of [-1, 1]) {
    const m = new THREE.Mesh(roll, paper);
    m.position.set(TABLE.x + sx * (MAP_W / 2 + 0.04), TABLE_H + 0.07, TABLE.z);
    m.castShadow = true;
    group.add(m);
  }
  return (land) => {
    // (the first sheet is another size than the empty one: made anew on the card)
    tex.dispose();
    tex.image = drawMap(land);
    tex.needsUpdate = true;
  };
}

/** Candles at three corners, a dagger pinning the sheet, and the light they give. */
function addCandles({ own, addFlame }: StageCtx, group: THREE.Group) {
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
    const c = new THREE.Mesh(own(new THREE.CylinderGeometry(0.075, 0.085, h, 10).translate(x, TABLE_H + h / 2, z)), wax);
    const dish = new THREE.Mesh(own(new THREE.CylinderGeometry(0.16, 0.18, 0.03, 12).translate(x, TABLE_H + 0.015, z)), iron);
    group.add(c, dish);
    addFlame(new THREE.Vector3(x, TABLE_H + h - 0.01, z), 0.22, i * 1.7);
  });
  const blade = new THREE.Mesh(own(new THREE.BoxGeometry(0.06, 0.02, 0.9).translate(0, 0, -0.45)), iron);
  const grip = new THREE.Mesh(own(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8).rotateX(Math.PI / 2).translate(0, 0, 0.18)), woodMaterial('red'));
  const guard = new THREE.Mesh(own(new THREE.BoxGeometry(0.32, 0.04, 0.05)), iron);
  const dagger = new THREE.Group();
  dagger.add(blade, grip, guard);
  dagger.position.set(TABLE.x + 1.6, TABLE_H + 0.04, TABLE.z + 1.15);
  dagger.rotation.set(0, 0.9, 0);
  dagger.scale.setScalar(0.6);
  group.add(dagger);
  const light = new THREE.PointLight('#ffb066', 14, 11, 1.8);
  light.position.set(TABLE.x - 0.4, TABLE_H + 2.3, TABLE.z + 0.6);
  group.add(light);
}
