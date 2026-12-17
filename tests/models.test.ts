// The figure models the game ships (public/models/*.glb) hold what the loader
// expects, and stay inside the download budget.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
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

  it('ships no model the game does not list', () => {
    // every file in the folder is downloaded for offline play
    const files = readdirSync(dir).filter((f) => f.endsWith('.glb'));
    expect(files.sort()).toEqual(MODELLED.map((id) => `${id}.glb`).sort());
  });

  for (const id of MODELLED) {
    it(`${id}.glb keeps the contract`, async () => {
      expect(existsSync(file(id)), `${id}.glb is missing: run "npm run models -- ${id}"`).toBe(true);
      const buf = readFileSync(file(id));
      const { json, bin } = readGlb(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength));
      const boss = id === 'hollow_king';

      // only what the loader is set up to decode
      for (const ext of json.extensionsRequired ?? []) expect(['EXT_meshopt_compression', 'KHR_mesh_quantization', 'EXT_texture_webp']).toContain(ext);

      // the loader plays clips as offsets from the rest pose: that only holds for stepped or
      // linear turns and moves, never for scale or spline keys
      for (const a of json.animations ?? []) {
        for (const ch of a.channels) expect(['rotation', 'translation'], `${a.name}: animated ${ch.target.path}`).toContain(ch.target.path);
        for (const sm of a.samplers) expect(sm.interpolation ?? 'LINEAR', `${a.name}: interpolation`).not.toBe('CUBICSPLINE');
      }

      // texture memory: one 1024 colour map, the rest 512 at most
      for (const im of json.images ?? []) {
        const view = json.bufferViews[im.bufferView];
        const meta = await sharp(Buffer.from(bin!.buffer, bin!.byteOffset + (view.byteOffset ?? 0), view.byteLength)).metadata();
        const cap = /albedo/.test(im.name ?? '') ? 1024 : 512;
        expect(Math.max(meta.width ?? 0, meta.height ?? 0), `${im.name} size`).toBeLessThanOrEqual(cap);
      }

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
