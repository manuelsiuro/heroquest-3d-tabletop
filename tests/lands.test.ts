// The settings of the lands beyond the vale: their weather, their hours, what is built there and their open ground.

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { COUNTRIES, HABITATS } from '../src/content/bestiary/habitats';
import { VALE_LANDS } from '../src/content/world/regions/vale/ids';
import { WILDS } from '../src/content/world/ids';
import { weatherOf, weatherOn } from '../src/content/world/weather';
import { layGround } from '../src/content/world/wildGround';
import { OPEN_AIR } from '../src/engine/types';
import { rng } from '../src/lib/math';
import { atHour, BIOME_DEFS, floorKindOf, underWeather } from '../src/render/biomes';
import { LAND_DEFS } from '../src/render/lands';
import { building } from '../src/render/models/buildings';
import { LAND_BUILD } from '../src/render/models/landHouses';
import { FLOORS } from '../src/render/scene/environFloors';

const LANDS = Object.keys(LAND_DEFS) as Array<keyof typeof LAND_DEFS>;
const met = (land: (typeof OPEN_AIR)[number]) => new Set(Array.from({ length: 200 }, (_, d) => weatherOn(d, land)));

describe('the settings of the lands', () => {
  it('have each a weather of their own, and the vale keeps its own', () => {
    for (const land of ['dunes', 'canyon'] as const) expect(met(land)).toEqual(new Set(['clear', 'sand']));
    for (const land of ['tundra', 'glacier'] as const) expect(met(land)).toEqual(new Set(['clear', 'mist', 'snow']));
    for (const land of ['greendeep', 'mire'] as const) expect(met(land)).toEqual(new Set(['clear', 'mist', 'drizzle']));
    for (const land of ['shore', 'skerries'] as const) expect(met(land)).toEqual(new Set(['clear', 'mist', 'rain']));
    for (let d = 0; d < 200; d++) {
      const w = weatherOf(d);
      expect(weatherOn(d, 'peaks')).toBe(w === 'rain' ? 'snow' : w);
      for (const land of ['forest', 'streets', 'village'] as const) expect(weatherOn(d, land)).toBe(w === 'snow' ? 'mist' : w);
    }
  });

  it('look different at every hour, are dark enough for lamps at night, and are open under any sky', () => {
    for (const land of LANDS) {
      const hours = [0, 1, 2, 3].map((h) => atHour(BIOME_DEFS[land], h));
      expect(new Set(hours.map((b) => `${b.background},${b.key}`)).size, land).toBe(4);
      expect(hours[3].lamp, land).toBeGreaterThan(hours[1].lamp);
      for (const w of met(land)) expect(underWeather(hours[1], w).fogDensity, `${land} ${w}`).toBeLessThan(0.09);
      for (const theme of ['corridor', 'hall'] as const) expect(FLOORS[floorKindOf(theme, land)], `${land} ${theme}`).toBeDefined();
    }
  });
});

describe('what stands on the lands\' rock', () => {
  it('is built for every kind, whole and turned, on its own tiles and light enough', () => {
    for (const kind of Object.keys(LAND_BUILD) as Array<keyof typeof LAND_BUILD>)
      for (const [w, h] of [[2, 2], [4, 3]]) {
        const { parts } = building({ kind, w, h }, 5);
        expect(parts.size, kind).toBeGreaterThan(0);
        const box = new THREE.Box3();
        let tris = 0;
        for (const geo of parts.values()) {
          geo.computeBoundingBox();
          box.union(geo.boundingBox!);
          tris += (geo.index?.count ?? geo.attributes.position.count) / 3;
          expect(Array.from(geo.attributes.position.array).every(Number.isFinite), kind).toBe(true);
        }
        const size = box.getSize(new THREE.Vector3());
        // eaves, sails and roots lean out over the next tile, no further
        expect(size.x, `${kind} ${w}x${h}`).toBeLessThan(w + 1.6);
        expect(size.z, `${kind} ${w}x${h}`).toBeLessThan(h + 1.6);
        expect(tris, `${kind} ${w}x${h}`).toBeLessThan(12000);
      }
  });
});

describe('the lands\' open ground', () => {
  it('comes in several shapes on each, and whatever is great stands on rock of its own', () => {
    for (const land of WILDS.filter((w) => !(VALE_LANDS as readonly string[]).includes(w))) {
      const marks = new Set<string>();
      for (let seed = 1; seed <= 90; seed++) {
        const r = rng(seed);
        const on = layGround(land, (a, b) => a + Math.floor(r() * (b - a + 1)));
        marks.add([...new Set([...on.ground.values(), ...on.scenery.map((s) => s.kind), on.pieces.length ? 'bridge' : ''])].sort().join());
        for (const { kind, x, y, w = 1, h = 1 } of on.scenery) for (let k = 0; k < w * h; k++) expect(on.g[y + Math.floor(k / w)][x + (k % w)], `${land} ${seed} ${kind}`).toBe('#');
        for (const [x, y] of on.road) expect(on.g[y][x], `${land} ${seed} road ${x},${y}`).not.toBe('#');
      }
      // (two of the shore's are both sand and water)
      expect(marks.size, land).toBeGreaterThanOrEqual(2);
    }
  });

  it('is haunted by creatures that already live somewhere', () => {
    const all = new Set<string>(Object.values(HABITATS).flatMap((h) => h.kinds as readonly string[]));
    for (const [country, kinds] of Object.entries(COUNTRIES)) for (const k of kinds) expect(all.has(k), `${country} ${k}`).toBe(true);
  });
});
