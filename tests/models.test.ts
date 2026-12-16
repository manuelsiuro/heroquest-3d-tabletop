// The figure models the game ships (public/models/*.glb) hold what the loader
// expects, and stay inside the download budget.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BONES, BUDGET, CLIPS, FIGURE_IDS, MODELLED } from '../src/render/models/figureList';
import { readGlb } from '../src/render/models/glbHeader';
import { QUESTS } from '../src/content/quests';
import { BIOMES } from '../src/engine/types';

const dir = join(__dirname, '../public/models');
const file = (id: string) => join(dir, `${id}.glb`);

describe('figure models', () => {
  it('lists only known figures', () => {
    for (const id of MODELLED) expect(FIGURE_IDS as readonly string[]).toContain(id);
  });

  for (const id of MODELLED) {
    it(`${id}.glb keeps the contract`, () => {
      expect(existsSync(file(id)), `${id}.glb is missing: run "npm run models -- ${id}"`).toBe(true);
      const buf = readFileSync(file(id));
      const { json } = readGlb(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength));
      const boss = id === 'hollow_king';

      const clips = (json.animations ?? []).map((a: { name: string }) => a.name);
      for (const c of CLIPS) expect(clips, `clip ${c}`).toContain(c);

      expect(json.skins?.length, 'one skeleton').toBe(1);
      const names = json.nodes.map((n: { name?: string }) => n.name);
      for (const b of [...BONES, 'focus']) expect(names, `bone ${b}`).toContain(b);

      let tris = 0;
      for (const m of json.meshes) for (const p of m.primitives) tris += json.accessors[p.indices].count / 3;
      expect(tris).toBeLessThanOrEqual(boss ? BUDGET.bossTris : BUDGET.tris);
      expect(json.meshes.reduce((n: number, m: { primitives: unknown[] }) => n + m.primitives.length, 0), 'one draw call').toBe(1);

      const extras = json.nodes.find((n: { extras?: { height?: number } }) => typeof n.extras?.height === 'number')?.extras;
      expect(extras, 'figure properties').toBeTruthy();
      expect(extras.height).toBeGreaterThan(0.3);
      expect(extras.baseR).toBeGreaterThan(0.2);
      expect(extras.flare).toMatch(/^#[0-9a-f]{6}$/i);

      expect(statSync(file(id)).size).toBeLessThanOrEqual(boss ? BUDGET.bossBytes : BUDGET.bytes);
    });
  }

  it('all models together fit the download budget', () => {
    const total = MODELLED.filter((id) => existsSync(file(id))).reduce((n, id) => n + statSync(file(id)).size, 0);
    expect(total).toBeLessThanOrEqual(BUDGET.totalBytes);
  });
});

describe('quest settings', () => {
  it('every quest names a known setting', () => {
    for (const q of QUESTS) expect(BIOMES).toContain(q.biome);
  });
});
