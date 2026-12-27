// What the render layer picks: a biome's surroundings, a path's arrows, the sound of a step and of a blow.
import { describe, expect, it } from 'vitest';
import { BIOMES } from '../src/engine/types';
import { BIOME_DEFS } from '../src/render/biomes';
import { OUTSIDES } from '../src/render/scene/dressing';
import { computePathDirs } from '../src/render/scene/overlay';
import { stepSoundFor } from '../src/render/anim/explore';
import { weaponFoleyClass } from '../src/render/anim/combat';
import { newCampaign } from '../src/engine/campaign';
import { createGame } from '../src/engine/state';
import { boardOf } from '../src/engine/board';
import { questById } from '../src/content/quests';
import './fixtures/quests';
import { terrainOf } from '../src/engine/queries';

describe('the ground around a biome', () => {
  it('maps every biome to a registered OUTSIDES builder', () => {
    for (const biome of BIOMES) {
      const def = BIOME_DEFS[biome];
      const outside = def.outside ?? 'rock';
      expect(typeof OUTSIDES[outside], `${biome} -> ${outside}`).toBe('function');
    }
  });

  it('assigns bespoke exteriors and moonlit breach shafts to the target biomes', () => {
    expect(BIOME_DEFS.forge.outside).toBe('forge');
    expect(BIOME_DEFS.mine.outside).toBe('mine');
    expect(BIOME_DEFS.flooded.outside).toBe('flooded');
    expect(BIOME_DEFS.throne.outside).toBe('throne');
    expect(BIOME_DEFS.gate.outside).toBe('breach');
    expect(BIOME_DEFS.gate.shafts).toBeDefined();
    expect(BIOME_DEFS.cavern.outside).toBe('cave');
    expect(BIOME_DEFS.cavern.shafts).toBeDefined();
  });
});

describe('the arrows of a path', () => {
  it('computes orthogonal step directions and a destination marker', () => {
    const w = 10;
    // (1,1) -> (2,1) -> (2,2) -> (3,2)
    const path = [11, 12, 22, 23];
    const dirs = computePathDirs(w, path);
    expect(dirs.size).toBe(4);
    expect(dirs.get(11)).toEqual({ dx: 1, dz: 0, kind: 1, step: 0 });
    expect(dirs.get(12)).toEqual({ dx: 0, dz: 1, kind: 1, step: 1 });
    expect(dirs.get(22)).toEqual({ dx: 1, dz: 0, kind: 1, step: 2 });
    expect(dirs.get(23)).toEqual({ dx: 1, dz: 0, kind: 2, step: 3 });
  });

  it('returns an empty map for empty, single-tile, or non-adjacent lists', () => {
    expect(computePathDirs(10).size).toBe(0);
    expect(computePathDirs(10, [11]).size).toBe(0);
    expect(computePathDirs(10, [11, 13]).size).toBe(0);
    expect(computePathDirs(10, [11, 22]).size).toBe(0); // diagonal jump
  });
});

describe('footsteps', () => {
  it('detects water, bridge, rubble, stone, gravel/grass, wood, and monster variants', () => {
    const party = newCampaign().party;
    const gate = questById('ashgate');
    const b = boardOf(gate);
    const s = createGame(gate, party, 7);

    // Find a corridor tile (plain stone) and a floor tile
    let corridorX = 0;
    let corridorY = 0;
    for (let y = 0; y < b.h; y++) {
      for (let x = 0; x < b.w; x++) {
        if (b.region[y * b.w + x] === 0) {
          corridorX = x;
          corridorY = y;
          break;
        }
      }
      if (corridorX || corridorY) break;
    }
    const idx = corridorY * b.w + corridorX;
    s.terrain[idx] = 0;
    expect(stepSoundFor(s, corridorX, corridorY, false)).toBe('step');
    expect(stepSoundFor(s, corridorX, corridorY, true)).toBe('stepMonster');

    // Terrain overrides: water (1), rubble (2), bridge (6)
    s.terrain[idx] = 1;
    expect(terrainOf(s, idx)).toBe('water');
    expect(stepSoundFor(s, corridorX, corridorY, false)).toBe('step_water');
    expect(stepSoundFor(s, corridorX, corridorY, true)).toBe('stepMonster_water');

    s.terrain[idx] = 2;
    expect(terrainOf(s, idx)).toBe('rubble');
    expect(stepSoundFor(s, corridorX, corridorY, false)).toBe('step_rubble');
    expect(stepSoundFor(s, corridorX, corridorY, true)).toBe('stepMonster_rubble');

    s.terrain[idx] = 6;
    expect(terrainOf(s, idx)).toBe('bridge');
    expect(stepSoundFor(s, corridorX, corridorY, false)).toBe('step_wood');
    expect(stepSoundFor(s, corridorX, corridorY, true)).toBe('stepMonster_wood');

    // Biome / theme surfaces: graveyard (gravel/grass)
    const gy = questById('bellfield');
    const gyB = boardOf(gy);
    const gyS = createGame(gy, party, 7);
    let gx = 0;
    let gyY = 0;
    for (let y = 0; y < gyB.h; y++) {
      for (let x = 0; x < gyB.w; x++) {
        if (gyB.region[y * gyB.w + x] === 0) {
          gx = x;
          gyY = y;
          break;
        }
      }
      if (gx || gyY) break;
    }
    gyS.terrain[gyY * gyB.w + gx] = 0;
    expect(stepSoundFor(gyS, gx, gyY, false)).toBe('step_gravel');
    expect(stepSoundFor(gyS, gx, gyY, true)).toBe('stepMonster_gravel');
  });
});

describe('the sound of a blow', () => {
  it('classifies hero weapons, class defaults, ranged attacks, and monster archetypes', () => {
    const party = newCampaign().party;
    const s = createGame(questById('ashgate'), party, 7);

    const sellsword = s.heroes.find((h) => h.id === 'sellsword')!;
    const runesmith = s.heroes.find((h) => h.id === 'runesmith')!;
    const arcanist = s.heroes.find((h) => h.id === 'arcanist')!;
    const ranger = s.heroes.find((h) => h.id === 'ranger')!;

    // Ranged always pierce
    expect(weaponFoleyClass(s, { kind: 'hero', id: 'ranger' }, true)).toBe('pierce');
    ranger.equipment.weapon = 'crossbow';
    expect(weaponFoleyClass(s, { kind: 'hero', id: 'ranger' }, true)).toBe('pierce');

    // Weapon overrides
    sellsword.equipment.weapon = 'war_axe';
    expect(weaponFoleyClass(s, { kind: 'hero', id: 'sellsword' }, false)).toBe('heavy');
    sellsword.equipment.weapon = 'broadsword';
    expect(weaponFoleyClass(s, { kind: 'hero', id: 'sellsword' }, false)).toBe('blade');
    sellsword.equipment.weapon = 'short_sword';
    expect(weaponFoleyClass(s, { kind: 'hero', id: 'sellsword' }, false)).toBe('blade');
    arcanist.equipment.weapon = 'staff';
    expect(weaponFoleyClass(s, { kind: 'hero', id: 'arcanist' }, false)).toBe('blunt');

    // Unarmed class defaults
    delete sellsword.equipment.weapon;
    delete runesmith.equipment.weapon;
    delete arcanist.equipment.weapon;
    expect(weaponFoleyClass(s, { kind: 'hero', id: 'sellsword' }, false)).toBe('blade');
    expect(weaponFoleyClass(s, { kind: 'hero', id: 'runesmith' }, false)).toBe('heavy');
    expect(weaponFoleyClass(s, { kind: 'hero', id: 'arcanist' }, false)).toBe('blunt');

    // Monster classes
    const m = s.monsters[0];
    m.boss = false;
    m.type = 'skeleton';
    expect(weaponFoleyClass(s, { kind: 'monster', id: m.id }, false)).toBe('blunt');
    m.type = 'goblin';
    expect(weaponFoleyClass(s, { kind: 'monster', id: m.id }, false)).toBe('blade');
    m.type = 'orc_crusher';
    expect(weaponFoleyClass(s, { kind: 'monster', id: m.id }, false)).toBe('heavy');
    m.type = 'goblin';
    m.boss = true;
    expect(weaponFoleyClass(s, { kind: 'monster', id: m.id }, false)).toBe('heavy');
  });
});
