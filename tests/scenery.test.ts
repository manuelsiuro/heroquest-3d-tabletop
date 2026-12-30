// The scenery (docs/scenery.md, public/scenery): the list is whole, and every model made is on it, inside its
// budget and standing on its own tiles.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { SCENERY_ROWS } from '../dev/scenerySource';
import { SCENERY_BYTES, SCENERY_MODELS } from '../src/content/scenery';
import { readGlb } from '../src/render/models/glbHeader';
import { LIVELY } from '../src/render/models/sceneryLife';

const dir = join(__dirname, '../public/scenery');

describe('scenery', () => {
  it('reads the whole list, each id and name once', () => {
    expect(SCENERY_ROWS).toHaveLength(388);
    expect(new Set(SCENERY_ROWS.map((r) => r.id)).size).toBe(388);
    expect(new Set(SCENERY_ROWS.map((r) => r.name)).size).toBe(388);
    for (const r of SCENERY_ROWS) expect(r.part && r.size && r.where.length && r.text, r.id).toBeTruthy();
  });

  it('ships one file per model made, and nothing else', () => {
    const listed = new Set(SCENERY_ROWS.map((r) => r.id));
    for (const m of SCENERY_MODELS) expect(listed.has(m.id), m.id).toBe(true);
    expect(readdirSync(dir).filter((f) => f.endsWith('.glb')).sort()).toEqual(SCENERY_MODELS.map((m) => `${m.id}.glb`).sort());
  });

  it('moves every part a model was given to move, and no other', () => {
    for (const m of SCENERY_MODELS) {
      const { json } = readGlb(new Uint8Array(readFileSync(join(dir, `${m.id}.glb`))));
      const parts: string[] = json.nodes.flatMap((n: { name?: string }) => (n.name?.startsWith('move_') ? [n.name.slice(5)] : []));
      // (a door's key, locks and boards only fall: models/sceneryDoors.ts)
      const moved = m.place === 'door' ? parts.filter((p) => !/^(key|lock|extra)/.test(p)) : parts;
      expect(Object.keys(LIVELY[m.id]?.moves ?? {}).sort(), m.id).toEqual(moved.sort());
    }
  });

  for (const m of SCENERY_MODELS) {
    it(`${m.id} keeps the contract`, async () => {
      const path = join(dir, `${m.id}.glb`);
      const buf = readFileSync(path);
      const { json, bin } = readGlb(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength));
      expect(statSync(path).size, 'bytes').toBeLessThanOrEqual(SCENERY_BYTES);
      let tris = 0;
      let draws = 0;
      for (const mesh of json.meshes)
        for (const p of mesh.primitives) {
          tris += json.accessors[p.indices].count / 3;
          draws++;
        }
      expect(tris, 'triangles').toBeLessThanOrEqual(7000);
      // the still part, a see-through layer and up to four moving parts
      expect(draws, 'draw calls').toBeLessThanOrEqual(6);
      for (const im of json.images ?? []) {
        const view = json.bufferViews[im.bufferView];
        const meta = await sharp(Buffer.from(bin!.buffer, bin!.byteOffset + (view.byteOffset ?? 0), view.byteLength)).metadata();
        expect(Math.max(meta.width ?? 0, meta.height ?? 0), im.name).toBeLessThanOrEqual(512);
      }
    });
  }
});
