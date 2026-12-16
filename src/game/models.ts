import * as THREE from 'three';
import { FurnitureType, HeroClass, MonsterType } from './types';

const BASE_HEIGHT = 0.08;

function makeBase(colorHex: number, radius = 0.36): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(radius * 0.92, radius, BASE_HEIGHT, 20);
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.65,
    metalness: 0.08,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = BASE_HEIGHT / 2;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function addContactShadow(group: THREE.Group, shadowTex: THREE.Texture, scale = 0.85) {
  const geo = new THREE.PlaneGeometry(scale, scale);
  const mat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  const plane = new THREE.Mesh(geo, mat);
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = 0.008;
  group.add(plane);
}

// Shared material helpers with distinct roughness/metalness contrast
const matMetal = (color: number, roughness = 0.24) =>
  new THREE.MeshStandardMaterial({ color, metalness: 0.88, roughness });
const matCloth = (color: number, roughness = 0.82) =>
  new THREE.MeshStandardMaterial({ color, metalness: 0.04, roughness });
const matSkin = (color: number) =>
  new THREE.MeshStandardMaterial({ color, metalness: 0.02, roughness: 0.58 });
const matWood = (color: number) =>
  new THREE.MeshStandardMaterial({ color, metalness: 0.04, roughness: 0.72 });

export function createHeroModel(
  heroClass: HeroClass,
  shadowTex: THREE.Texture
): THREE.Group {
  const group = new THREE.Group();
  const baseColors: Record<HeroClass, number> = {
    barbarian: 0x8f2424,
    dwarf: 0x99581b,
    elf: 0x266b43,
    wizard: 0x2b4a8c,
  };
  addContactShadow(group, shadowTex, 0.9);
  group.add(makeBase(baseColors[heroClass], 0.37));
  const y0 = BASE_HEIGHT;

  if (heroClass === 'barbarian') {
    // Boots & legs
    const legGeo = new THREE.CylinderGeometry(0.08, 0.09, 0.32, 10);
    const bootMat = matWood(0x4a2f1d);
    const lLeg = new THREE.Mesh(legGeo, bootMat);
    lLeg.position.set(-0.1, y0 + 0.16, 0);
    const rLeg = new THREE.Mesh(legGeo, bootMat);
    rLeg.position.set(0.1, y0 + 0.16, 0);

    // Muscular torso
    const torso = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.15, 0.42, 12),
      matSkin(0xd99b6c)
    );
    torso.position.y = y0 + 0.5;

    // Fur loincloth & shoulder pelt
    const pelt = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.14, 0.24),
      matCloth(0x6b472b, 0.9)
    );
    pelt.position.y = y0 + 0.66;

    // Head + Horned Helm
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 12), matSkin(0xd99b6c));
    head.position.y = y0 + 0.82;
    const helm = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      matMetal(0x9aa2ab)
    );
    helm.position.y = y0 + 0.84;

    const hornGeo = new THREE.ConeGeometry(0.04, 0.18, 8);
    const hornMat = matCloth(0xe8dec8, 0.5);
    const lHorn = new THREE.Mesh(hornGeo, hornMat);
    lHorn.position.set(-0.15, y0 + 0.92, 0);
    lHorn.rotation.z = 0.65;
    const rHorn = new THREE.Mesh(hornGeo, hornMat);
    rHorn.position.set(0.15, y0 + 0.92, 0);
    rHorn.rotation.z = -0.65;

    // Broadsword (blade + crossguard + hilt)
    const swordGroup = new THREE.Group();
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.62, 0.025), matMetal(0xdde4ed, 0.18));
    blade.position.y = 0.34;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.05), matMetal(0xc9a66b, 0.28));
    guard.position.y = 0.04;
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.14, 8), matWood(0x3e2412));
    hilt.position.y = -0.05;
    swordGroup.add(blade, guard, hilt);
    swordGroup.position.set(0.28, y0 + 0.55, 0.14);
    swordGroup.rotation.set(0.35, 0, -0.25);

    group.add(lLeg, rLeg, torso, pelt, head, helm, lHorn, rHorn, swordGroup);
  } else if (heroClass === 'dwarf') {
    // Stout armored body
    const boots = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.24), matWood(0x3a2618));
    boots.position.y = y0 + 0.11;

    const armor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.2, 0.38, 12),
      matMetal(0x7c848c, 0.32)
    );
    armor.position.y = y0 + 0.38;

    const beard = new THREE.Mesh(
      new THREE.ConeGeometry(0.15, 0.32, 8),
      matCloth(0xb45324, 0.85)
    );
    beard.rotation.x = Math.PI;
    beard.position.set(0, y0 + 0.45, 0.15);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), matSkin(0xdda47d));
    head.position.y = y0 + 0.65;

    const helm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.15, 0.16, 12),
      matMetal(0xc9a66b, 0.25)
    );
    helm.position.y = y0 + 0.72;

    // Winged crest
    const wingGeo = new THREE.BoxGeometry(0.14, 0.1, 0.03);
    const lWing = new THREE.Mesh(wingGeo, matMetal(0xe2e8f0, 0.2));
    lWing.position.set(-0.18, y0 + 0.76, 0);
    lWing.rotation.z = 0.4;
    const rWing = new THREE.Mesh(wingGeo, matMetal(0xe2e8f0, 0.2));
    rWing.position.set(0.18, y0 + 0.76, 0);
    rWing.rotation.z = -0.4;

    // Double-headed battle axe
    const axeShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.68, 8),
      matWood(0x5c381f)
    );
    axeShaft.position.set(0.28, y0 + 0.48, 0.12);
    axeShaft.rotation.x = 0.3;
    const axeHead = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.18, 0.04),
      matMetal(0xcfd6de, 0.22)
    );
    axeHead.position.set(0.28, y0 + 0.74, 0.22);
    axeHead.rotation.x = 0.3;

    group.add(boots, armor, beard, head, helm, lWing, rWing, axeShaft, axeHead);
  } else if (heroClass === 'elf') {
    const tunic = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.22, 0.56, 12),
      matCloth(0x2d6a4f, 0.78)
    );
    tunic.position.y = y0 + 0.28;

    const cloak = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.24, 0.5, 10, 1, false, Math.PI * 0.65, Math.PI * 0.7),
      matCloth(0x1b4332, 0.88)
    );
    cloak.position.y = y0 + 0.42;

    const chest = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.13, 0.28, 10),
      matWood(0x6c482c)
    );
    chest.position.y = y0 + 0.56;

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 12), matSkin(0xe8be9b));
    head.position.y = y0 + 0.8;

    const hood = new THREE.Mesh(
      new THREE.ConeGeometry(0.15, 0.24, 10),
      matCloth(0x2d6a4f, 0.82)
    );
    hood.position.set(0, y0 + 0.9, -0.02);
    hood.rotation.x = -0.25;

    // Elven blade + shield
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.55, 0.02),
      matMetal(0xe2e8f0, 0.18)
    );
    blade.position.set(0.22, y0 + 0.62, 0.14);
    blade.rotation.set(0.45, 0, -0.2);

    const shield = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 0.04, 12),
      matMetal(0xc9a66b, 0.28)
    );
    shield.rotation.z = Math.PI / 2;
    shield.rotation.y = 0.4;
    shield.position.set(-0.22, y0 + 0.52, 0.08);

    group.add(tunic, cloak, chest, head, hood, blade, shield);
  } else {
    // Wizard: layered robes, beard, tall pointed hat, glowing crystal staff
    const robe = new THREE.Mesh(
      new THREE.ConeGeometry(0.26, 0.72, 14),
      matCloth(0x233d7b, 0.84)
    );
    robe.position.y = y0 + 0.36;

    const sash = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.17, 0.12, 12),
      matCloth(0x9e2a2b, 0.75)
    );
    sash.position.y = y0 + 0.48;

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 12), matSkin(0xe3b996));
    head.position.y = y0 + 0.76;

    const beard = new THREE.Mesh(
      new THREE.ConeGeometry(0.1, 0.24, 8),
      matCloth(0xebedf0, 0.85)
    );
    beard.rotation.x = Math.PI;
    beard.position.set(0, y0 + 0.61, 0.11);

    const hatBrim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.03, 16),
      matCloth(0x1a2e5c, 0.85)
    );
    hatBrim.position.y = y0 + 0.84;

    const hatCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.14, 0.38, 12),
      matCloth(0x1a2e5c, 0.85)
    );
    hatCone.position.set(0, y0 + 1.02, -0.02);
    hatCone.rotation.x = -0.14;

    const staff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.028, 0.96, 8),
      matWood(0x4a2c16)
    );
    staff.position.set(0.26, y0 + 0.48, 0.1);
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.075, 0),
      new THREE.MeshStandardMaterial({
        color: 0x60a5fa,
        emissive: 0x2563eb,
        emissiveIntensity: 0.8,
        roughness: 0.15,
        metalness: 0.1,
      })
    );
    orb.position.set(0.26, y0 + 0.99, 0.1);

    group.add(robe, sash, head, beard, hatBrim, hatCone, staff, orb);
  }

  group.traverse((c) => {
    if ((c as THREE.Mesh).isMesh && c !== group.children[0]) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
  return group;
}

export function createMonsterModel(
  type: MonsterType,
  shadowTex: THREE.Texture
): THREE.Group {
  const group = new THREE.Group();
  const isLarge = type === 'gargoyle' || type === 'chaos_warrior' || type === 'fimir';
  addContactShadow(group, shadowTex, isLarge ? 1.05 : 0.82);
  group.add(makeBase(type === 'gargoyle' ? 0x3b1f1f : 0x262422, isLarge ? 0.41 : 0.34));
  const y0 = BASE_HEIGHT;

  if (type === 'goblin') {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.16, 0.32, 10),
      matCloth(0x5b4630, 0.82)
    );
    body.position.y = y0 + 0.2;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), matSkin(0x5a8a43));
    head.position.set(0, y0 + 0.44, 0.03);
    const earGeo = new THREE.ConeGeometry(0.04, 0.16, 6);
    const earMat = matSkin(0x5a8a43);
    const lEar = new THREE.Mesh(earGeo, earMat);
    lEar.position.set(-0.15, y0 + 0.46, 0);
    lEar.rotation.z = 1.2;
    const rEar = new THREE.Mesh(earGeo, earMat);
    rEar.position.set(0.15, y0 + 0.46, 0);
    rEar.rotation.z = -1.2;
    const dagger = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.3, 0.02),
      matMetal(0x94a3b8, 0.35)
    );
    dagger.position.set(0.19, y0 + 0.3, 0.12);
    dagger.rotation.x = 0.6;
    group.add(body, head, lEar, rEar, dagger);
  } else if (type === 'orc') {
    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.2), matWood(0x3a2a1d));
    legs.position.y = y0 + 0.11;
    const torso = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.16, 0.4, 10),
      matCloth(0x4b3322, 0.8)
    );
    torso.position.y = y0 + 0.42;
    const pauldron = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.12, 0.24),
      matMetal(0x525860, 0.38)
    );
    pauldron.position.y = y0 + 0.56;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), matSkin(0x4a7836));
    head.position.set(0, y0 + 0.72, 0.04);
    const cleaver = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.46, 0.03),
      matMetal(0xa3adb8, 0.3)
    );
    cleaver.position.set(0.28, y0 + 0.56, 0.14);
    cleaver.rotation.x = 0.4;
    const shield = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.04, 10),
      matWood(0x5a321a)
    );
    shield.rotation.z = Math.PI / 2;
    shield.position.set(-0.26, y0 + 0.44, 0.08);
    group.add(legs, torso, pauldron, head, cleaver, shield);
  } else if (type === 'skeleton') {
    const boneMat = matCloth(0xe5dec9, 0.65);
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.52, 8), boneMat);
    spine.position.y = y0 + 0.28;
    const ribs = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.11, 0.24, 8), boneMat);
    ribs.position.y = y0 + 0.46;
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), boneMat);
    skull.position.y = y0 + 0.7;
    const scytheShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 0.82, 6),
      matWood(0x4a3121)
    );
    scytheShaft.position.set(0.22, y0 + 0.44, 0.08);
    const scytheBlade = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.06, 0.02),
      matMetal(0x9ca3af, 0.35)
    );
    scytheBlade.position.set(0.1, y0 + 0.82, 0.14);
    scytheBlade.rotation.y = 0.4;
    group.add(spine, ribs, skull, scytheShaft, scytheBlade);
  } else if (type === 'zombie') {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.15, 0.52, 10),
      matCloth(0x4e5241, 0.88)
    );
    body.position.y = y0 + 0.28;
    body.rotation.x = 0.18;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), matSkin(0x7c8f73));
    head.position.set(0, y0 + 0.64, 0.08);
    const armGeo = new THREE.BoxGeometry(0.07, 0.07, 0.34);
    const armMat = matSkin(0x7c8f73);
    const lArm = new THREE.Mesh(armGeo, armMat);
    lArm.position.set(-0.17, y0 + 0.5, 0.2);
    const rArm = new THREE.Mesh(armGeo, armMat);
    rArm.position.set(0.17, y0 + 0.5, 0.2);
    group.add(body, head, lArm, rArm);
  } else if (type === 'mummy') {
    const wrapMat = matCloth(0xd2c6a6, 0.88);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.62, 12), wrapMat);
    body.position.y = y0 + 0.31;
    const band1 = new THREE.Mesh(
      new THREE.TorusGeometry(0.17, 0.025, 6, 16),
      matCloth(0xb5a682, 0.9)
    );
    band1.rotation.x = Math.PI / 2;
    band1.position.y = y0 + 0.42;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), wrapMat);
    head.position.y = y0 + 0.72;
    const mask = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.22, 0.12),
      matMetal(0xc9a66b, 0.28)
    );
    mask.position.set(0, y0 + 0.73, 0.06);
    group.add(body, band1, head, mask);
  } else if (type === 'fimir') {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.2, 0.55, 10),
      matSkin(0x546e48)
    );
    body.position.y = y0 + 0.3;
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.44, 8), matSkin(0x475e3d));
    tail.rotation.x = -Math.PI / 2.4;
    tail.position.set(0, y0 + 0.16, -0.25);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.26), matSkin(0x546e48));
    head.position.set(0, y0 + 0.66, 0.08);
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xca8a04, emissiveIntensity: 0.6 })
    );
    eye.position.set(0, y0 + 0.69, 0.21);
    const axe = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.75, 0.18),
      matMetal(0x9ca3af, 0.3)
    );
    axe.position.set(0.28, y0 + 0.52, 0.12);
    group.add(body, tail, head, eye, axe);
  } else if (type === 'chaos_warrior') {
    const armorMat = matMetal(0x2d3038, 0.34);
    const trimMat = matMetal(0xc9a66b, 0.26);
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.36, 12), armorMat);
    skirt.position.y = y0 + 0.18;
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.18, 0.38, 12), armorMat);
    chest.position.y = y0 + 0.5;
    const shoulders = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.28), trimMat);
    shoulders.position.y = y0 + 0.64;
    const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.22, 10), armorMat);
    helm.position.y = y0 + 0.82;
    const hornGeo = new THREE.ConeGeometry(0.045, 0.24, 8);
    const lHorn = new THREE.Mesh(hornGeo, trimMat);
    lHorn.position.set(-0.16, y0 + 0.94, 0);
    lHorn.rotation.z = 0.55;
    const rHorn = new THREE.Mesh(hornGeo, trimMat);
    rHorn.position.set(0.16, y0 + 0.94, 0);
    rHorn.rotation.z = -0.55;
    const sword = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.72, 0.03),
      matMetal(0xdbe2ea, 0.2)
    );
    sword.position.set(0.32, y0 + 0.64, 0.18);
    sword.rotation.x = 0.35;
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.28), armorMat);
    shield.position.set(-0.32, y0 + 0.46, 0.08);
    group.add(skirt, chest, shoulders, helm, lHorn, rHorn, sword, shield);
  } else {
    // Gargoyle (Stone/Bronze Boss Demon)
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x5c534c,
      roughness: 0.75,
      metalness: 0.22,
    });
    const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.34, 10), stoneMat);
    legs.position.y = y0 + 0.17;
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.44, 10), stoneMat);
    torso.position.y = y0 + 0.52;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), stoneMat);
    head.position.y = y0 + 0.84;

    const hornGeo = new THREE.ConeGeometry(0.05, 0.26, 8);
    const hornMat = matMetal(0x8c2d2d, 0.35);
    const lHorn = new THREE.Mesh(hornGeo, hornMat);
    lHorn.position.set(-0.15, y0 + 0.98, 0);
    lHorn.rotation.z = 0.45;
    const rHorn = new THREE.Mesh(hornGeo, hornMat);
    rHorn.position.set(0.15, y0 + 0.98, 0);
    rHorn.rotation.z = -0.45;

    // Sweeping stone wings
    const wingGeo = new THREE.BoxGeometry(0.46, 0.48, 0.05);
    const lWing = new THREE.Mesh(wingGeo, stoneMat);
    lWing.position.set(-0.34, y0 + 0.76, -0.14);
    lWing.rotation.set(-0.2, -0.35, 0.35);
    const rWing = new THREE.Mesh(wingGeo, stoneMat);
    rWing.position.set(0.34, y0 + 0.76, -0.14);
    rWing.rotation.set(-0.2, 0.35, -0.35);

    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.78, 0.03),
      matMetal(0xb91c1c, 0.25)
    );
    blade.position.set(0.34, y0 + 0.68, 0.18);
    blade.rotation.x = 0.35;

    group.add(legs, torso, head, lHorn, rHorn, lWing, rWing, blade);
  }

  group.traverse((c) => {
    if ((c as THREE.Mesh).isMesh && c !== group.children[0]) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
  return group;
}

export function createCompanionModel(shadowTex: THREE.Texture): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, shadowTex, 0.85);
  group.add(makeBase(0xc9a66b, 0.35));
  const y0 = BASE_HEIGHT;
  const tunic = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.21, 0.52, 12),
    matCloth(0x9e2a2b, 0.75)
  );
  tunic.position.y = y0 + 0.26;
  const armor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.19, 0.17, 0.24, 12),
    matMetal(0xcbd5e1, 0.28)
  );
  armor.position.y = y0 + 0.5;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 12), matSkin(0xe3b996));
  head.position.y = y0 + 0.74;
  const crown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.125, 0.125, 0.08, 12),
    matMetal(0xd4af37, 0.22)
  );
  crown.position.y = y0 + 0.84;
  group.add(tunic, armor, head, crown);
  group.traverse((c) => {
    if ((c as THREE.Mesh).isMesh && c !== group.children[0]) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
  return group;
}

export function createDoorModel(isSecret = false): {
  group: THREE.Group;
  leafPivot: THREE.Group;
} {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    color: isSecret ? 0x6b655c : 0x5d574f,
    roughness: 0.88,
    metalness: 0.05,
  });

  // Left and right carved stone pillars
  const pillarGeo = new THREE.BoxGeometry(0.16, 0.85, 0.22);
  const lPillar = new THREE.Mesh(pillarGeo, stoneMat);
  lPillar.position.set(-0.42, 0.425, 0);
  const rPillar = new THREE.Mesh(pillarGeo, stoneMat);
  rPillar.position.set(0.42, 0.425, 0);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.16, 0.24), stoneMat);
  lintel.position.set(0, 0.88, 0);

  // Hinged door leaf pivot at left pillar
  const leafPivot = new THREE.Group();
  leafPivot.position.set(-0.34, 0, 0);

  const woodMat = matWood(isSecret ? 0x524c44 : 0x6c4223);
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.78, 0.08), woodMat);
  leaf.position.set(0.34, 0.39, 0);

  const bandGeo = new THREE.BoxGeometry(0.68, 0.06, 0.1);
  const ironMat = matMetal(0x2f343a, 0.45);
  const bandTop = new THREE.Mesh(bandGeo, ironMat);
  bandTop.position.set(0.34, 0.62, 0);
  const bandBot = new THREE.Mesh(bandGeo, ironMat);
  bandBot.position.set(0.34, 0.2, 0);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.015, 6, 12), matMetal(0xc9a66b, 0.28));
  ring.position.set(0.56, 0.4, 0.05);

  leafPivot.add(leaf, bandTop, bandBot, ring);
  group.add(lPillar, rPillar, lintel, leafPivot);

  group.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
  return { group, leafPivot };
}

export function createChestModel(): {
  group: THREE.Group;
  lidPivot: THREE.Group;
} {
  const group = new THREE.Group();
  const woodMat = matWood(0x63391c);
  const goldMat = matMetal(0xc9a66b, 0.28);

  const box = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.32, 0.44), woodMat);
  box.position.y = 0.16;

  const strapGeo = new THREE.BoxGeometry(0.07, 0.34, 0.46);
  const s1 = new THREE.Mesh(strapGeo, goldMat);
  s1.position.set(-0.2, 0.17, 0);
  const s2 = new THREE.Mesh(strapGeo, goldMat);
  s2.position.set(0.2, 0.17, 0);

  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.32, -0.22);
  const lid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.66, 12, 1, false, 0, Math.PI),
    woodMat
  );
  lid.rotation.z = Math.PI / 2;
  lid.rotation.y = Math.PI / 2;
  lid.position.set(0, 0, 0.22);

  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.06), goldMat);
  lock.position.set(0, -0.02, 0.44);

  lidPivot.add(lid, lock);
  group.add(box, s1, s2, lidPivot);

  group.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
  return { group, lidPivot };
}

export function createFurnitureModel(
  type: FurnitureType,
  width: number,
  depth: number
): THREE.Group {
  const group = new THREE.Group();
  const w = width * 0.86;
  const d = depth * 0.86;
  const wood = matWood(0x5b371e);
  const darkWood = matWood(0x3a2212);
  const stone = new THREE.MeshStandardMaterial({ color: 0x6f6960, roughness: 0.88, metalness: 0.04 });

  if (type === 'table' || type === 'sorcerer_table') {
    const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), wood);
    top.position.y = 0.42;
    group.add(top);
    const legGeo = new THREE.BoxGeometry(0.09, 0.4, 0.09);
    for (const lx of [-w / 2 + 0.1, w / 2 - 0.1]) {
      for (const lz of [-d / 2 + 0.1, d / 2 - 0.1]) {
        const leg = new THREE.Mesh(legGeo, darkWood);
        leg.position.set(lx, 0.2, lz);
        group.add(leg);
      }
    }
    if (type === 'sorcerer_table') {
      const cloth = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.65, 0.02, d * 0.78),
        matCloth(0x7c1d24, 0.85)
      );
      cloth.position.y = 0.47;
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 12, 12),
        new THREE.MeshStandardMaterial({
          color: 0xa855f7,
          emissive: 0x6b21a8,
          emissiveIntensity: 0.6,
          roughness: 0.15,
        })
      );
      orb.position.set(-0.22, 0.58, 0);
      const candle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.035, 0.14, 8),
        matCloth(0xf5eedc, 0.6)
      );
      candle.position.set(0.25, 0.53, 0.05);
      group.add(cloth, orb, candle);
    }
  } else if (type === 'bookcase') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w, 0.92, d * 0.65), darkWood);
    frame.position.y = 0.46;
    group.add(frame);
    const bookColors = [0x8b2626, 0x264e70, 0x2d5a3b, 0x7c5826];
    for (let i = 0; i < 6; i++) {
      const book = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.22, d * 0.55),
        matCloth(bookColors[i % bookColors.length], 0.75)
      );
      book.position.set(-w / 2 + 0.22 + i * 0.22, i % 2 === 0 ? 0.68 : 0.34, 0.05);
      group.add(book);
    }
  } else if (type === 'alchemist_bench') {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(w, 0.45, d * 0.75), wood);
    bench.position.y = 0.225;
    const flask1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.08, 0.18, 10),
      new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.15, emissive: 0x065f46, emissiveIntensity: 0.4 })
    );
    flask1.position.set(-0.25, 0.54, 0);
    const flask2 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.07, 0.16, 10),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.15, emissive: 0x7f1d1d, emissiveIntensity: 0.4 })
    );
    flask2.position.set(0.18, 0.53, 0.04);
    group.add(bench, flask1, flask2);
  } else if (type === 'tomb') {
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w, 0.28, d), stone);
    plinth.position.y = 0.14;
    const lid = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.88, 0.12, d * 0.9),
      new THREE.MeshStandardMaterial({ color: 0x857f76, roughness: 0.82 })
    );
    lid.position.y = 0.34;
    const effigy = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, 0.08, d * 0.65), matMetal(0xc9a66b, 0.35));
    effigy.position.y = 0.43;
    group.add(plinth, lid, effigy);
  } else if (type === 'throne') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.28, 0.7), stone);
    base.position.y = 0.14;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.88, 0.16), stone);
    back.position.set(0, 0.56, -0.27);
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.46), matCloth(0x881b1b, 0.85));
    cushion.position.set(0, 0.31, 0.04);
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), matMetal(0xc9a66b, 0.24));
    crest.position.set(0, 1.04, -0.27);
    group.add(base, back, cushion, crest);
  } else if (type === 'weapon_rack') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w * 0.45, 0.72, d), darkWood);
    frame.position.y = 0.36;
    const spear = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.9, 6), matWood(0x7c4d2b));
    spear.position.set(0.1, 0.46, -0.2);
    const sword = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.65, 0.03), matMetal(0xcbd5e1, 0.22));
    sword.position.set(-0.1, 0.42, 0.2);
    group.add(frame, spear, sword);
  }

  group.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
  return group;
}

export function createPitTrapModel(): THREE.Group {
  const group = new THREE.Group();
  const rim = new THREE.Mesh(
    new THREE.BoxGeometry(0.84, 0.04, 0.84),
    new THREE.MeshStandardMaterial({ color: 0x3b352f, roughness: 0.9 })
  );
  rim.position.y = 0.02;
  const pit = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.045, 0.68),
    new THREE.MeshStandardMaterial({ color: 0x0a0908, roughness: 0.95 })
  );
  pit.position.y = 0.022;
  group.add(rim, pit);
  return group;
}
