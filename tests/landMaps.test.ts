// Every land's map (src/render/vale/lands): its places and roads against its ground and waters, and the
// facts its things stand by against the ones its story can tell. Nothing here draws.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BoxGeometry, InstancedMesh, MeshBasicMaterial, OrthographicCamera, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { REGION_IDS, type RegionId } from '../src/content/world/region';
import { REGIONS } from '../src/content/world/regions';
import { surveyLand, UNIT, type Land } from '../src/render/vale/land';
import { LANDS } from '../src/render/vale/lands';
import { inside, toLine } from '../src/render/vale/lands/common';
import { FOOT } from '../src/render/vale/table';
import { createWoods } from '../src/render/vale/woods';

const lands = new Map<RegionId, Land>(REGION_IDS.map((id) => [id, surveyLand(LANDS[id])]));
const each = (check: (land: Land, id: RegionId) => void) => lands.forEach(check);
/** Places in the sea itself, at any tide: people come to them by boat. */
const AFLOAT: Partial<Record<RegionId, string[]>> = { coast: ['fathom', 'teeth'] };
const levels = (land: Land) => land.recipe.sea?.levels ?? ([-9, -9, -9, -9] as const);

describe('the ground of every land', () => {
  it('fills its sheet, above the table', () => {
    each((land, id) => {
      expect(land.sheet, id).toEqual(REGIONS[id].sheet);
      let low = Infinity;
      for (let y = 0; y <= land.sheet.h; y++) for (let x = 0; x <= land.sheet.w; x++) low = Math.min(low, land.height(x, y));
      expect(low, id).toBeGreaterThan(FOOT);
      expect(land.size[0], id).toBeCloseTo(land.sheet.w * UNIT);
    });
  });

  it('is dry under every place, but for the ones that are said to lie in the sea (some only at the ebb)', () => {
    each((land, id) => {
      const wet = Object.entries(land.recipe.places).filter(([, p]) => land.span(p.x, p.y) === undefined && land.height(p.x, p.y) < Math.min(...levels(land))).map(([p]) => p);
      expect(wet, id).toEqual(AFLOAT[id] ?? []);
    });
  });
});

describe('the roads of every land', () => {
  it('lead from place to place', () => {
    each((land, id) => {
      const { places, tracks } = land.recipe;
      expect(land.roads.size).toBe(REGIONS[id].tracks.length);
      for (const t of tracks) {
        const line = land.roads.get(t)!;
        for (const [p, at] of [[places[t.a], line[0]], [places[t.b], line[line.length - 1]]] as const) expect(Math.hypot(p.x - at[0], p.y - at[1]), `${id} ${t.a}-${t.b}`).toBeLessThan(0.6);
      }
    });
  });

  it('go dry-shod: over a bridge where there is water, or at the hours they are open', () => {
    const boats: string[] = [];
    const soaked: string[] = [];
    each((land, id) => {
      for (const [t, line] of land.roads) {
        // (a road that opens at some hours is judged at those)
        const sea = Math.max(...(t.open ?? [0, 1, 2, 3]).map((w) => levels(land)[w]));
        const bridged = (x: number, y: number) => land.span(x, y) !== undefined || land.bridges.some(({ at }) => Math.hypot(at[0] - x, at[1] - y) < 3.2);
        const under = line.filter(([x, y]) => !bridged(x, y) && sea - land.height(x, y) > 0.02).length;
        // the sea lanes of the skerries, and the punts of the mire
        const byBoat = !t.open && ((id === 'coast' && t.land === 'skerries') || (id === 'deep' && t.land === 'mire'));
        if (under > 2 && !byBoat) boats.push(`${id} ${t.a}-${t.b} ${under}`);
        // a stream or a pool, away from the bridges over it
        const [gw] = land.grid;
        const wet = line.filter(([x, y]) => land.depth[Math.round(y * 2) * gw + Math.round(x * 2)] > 0.03 && !bridged(x, y));
        if (wet.length) soaked.push(`${id} ${t.a}-${t.b} ${wet.length} ${wet[0].map(Math.round)}`);
      }
    });
    expect(soaked).toEqual([]);
    expect(boats).toEqual([]);
  });

  it('bridges hang over what they cross, and their ends lie on the ground', () => {
    each((land, id) => {
      for (const { line, kind } of land.spans) {
        const middle = line[Math.floor(line.length / 2)];
        const deck = land.span(...middle)!;
        expect(deck, `${id} ${kind} ${middle}`).toBeGreaterThan(Math.max(land.height(...middle), Math.max(...levels(land))));
        for (const end of [line[0], line[line.length - 1]]) expect(Math.abs(land.span(...end)! - land.height(...end)), `${id} ${kind} ${end}`).toBeLessThan(0.05);
      }
    });
    for (const id of ['dunes', 'rime', 'deep'] as const) expect(lands.get(id)!.spans.length, id).toBeGreaterThan(0);
  });
});

describe('what stands on every map', () => {
  it('goes by facts the story can tell, and lies on the sheet', () => {
    each((land, id) => {
      const { recipe } = land;
      const whens = new Set<string>();
      const off: string[] = [];
      const on = (x: number, y: number, when?: string) => {
        if (when) whens.add(when);
        if (!(x > -4 && y > -4 && x < land.sheet.w + 4 && y < land.sheet.h + 4)) off.push(`${x.toFixed(1)},${y.toFixed(1)}`);
      };
      const builtUp = recipe.furnish({ land, put: (_kind, x, y, o) => on(x, y, o?.when), fire: (x, y, o) => on(x, y, o.when), glow: (x, y, o) => on(x, y, o.when), add: (_mat, _g, when) => when && whens.add(when) });
      expect(off, id).toEqual([]);
      for (const { when } of recipe.grow(land, 'low', builtUp)) if (when) whens.add(when);
      const facts = [...new Set([...whens].flatMap((w) => w.split(/[\s|]+/)).filter(Boolean).map((f) => f.replace(/^[+-]/, '')))];
      const { places, works, ending } = REGIONS[id];
      const quests = new Set<string | undefined>(Object.values(places).flatMap((p) => [p.story, p.quest]));
      const dir = join(__dirname, '../src/content/world/regions', id);
      const story = readdirSync(dir).map((f) => readFileSync(join(dir, f), 'utf8')).join('\n');
      const known = (fact: string) => {
        const [kind, what] = fact.split(':');
        if (kind === 'won') return quests.has(what);
        if (kind === 'done') return Object.values(places).some((p) => p.deed?.id === what);
        if (kind === 'built') return works.some((w) => w.id === what);
        return story.includes(`'${fact}'`) || (kind === ending?.fact && ending.ways.some((w) => w.id === what)) || (kind === 'know' && what in places);
      };
      expect([...facts, ...recipe.told].filter((f) => !known(f)), id).toEqual([]);
      // the dev page's switches name them all
      expect(facts.filter((f) => !/^(won|built|know):/.test(f) && !recipe.told.includes(f)), id).toEqual([]);
    });
  });
});

describe('what every map is measured by', () => {
  it('finds the nearest piece of a line of any length, wherever it was asked before', () => {
    const line = Array.from({ length: 60 }, (_, i): [number, number] => [Math.cos(i * 0.4) * i * 0.3, Math.sin(i * 0.4) * i * 0.3]);
    // (each piece as a line of its own)
    const plain = (x: number, y: number) => Math.min(...line.slice(1).map((p, i) => toLine([line[i], p], x, y)));
    for (let k = 0; k < 400; k++) {
      const [x, y] = [((k * 7.31) % 44) - 22, ((k * 3.77) % 44) - 22];
      expect(toLine(line, x, y)).toBeCloseTo(plain(x, y), 9);
    }
  });

  it('knows in from out, and how far the edge is', () => {
    const square: Array<[number, number]> = [[0, 0], [10, 0], [10, 10], [0, 10]];
    expect([inside(square, 5, 5), inside(square, 1, 5), inside(square, 12, 5), inside(square, -3, -4)]).toEqual([5, 1, -2, -5]);
  });
});

describe('what grows on a map', () => {
  it('goes when the story takes it away, though the cloud lifts at the same time', () => {
    const scene = new Scene();
    const spots = [{ x: 60, y: 36, s: 1, turn: 0, tone: 1 }];
    const woods = createWoods(scene, lands.get('rime')!, new MeshBasicMaterial(), [{ near: new BoxGeometry(), spots, when: '-winter:opened' }], 'low', false, () => new Vector3(), (x) => x);
    const eye = new OrthographicCamera(-5, 5, 5, -5, -10, 10);
    const drawn = (stands: boolean) => {
      woods.cull(() => false);
      woods.stage(() => stands);
      woods.look(eye, eye);
      return (scene.children[0] as InstancedMesh).count;
    };
    expect([drawn(true), drawn(false), drawn(true)]).toEqual([1, 0, 1]);
  });
});
