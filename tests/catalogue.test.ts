// The catalogue's models (public/bestiary, public/relics) hold what the loader expects and stay inside their
// budgets, and every entry answers one prompt of json/.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { ENTRY_OF, PROMPTS } from '../dev/catalogueSource';
import { CATALOGUE, CATALOGUE_BUDGET, modelPath } from '../src/content/catalogue';
import { MONSTER_TYPES } from '../src/engine/types';
import { ITEMS } from '../src/content/items';
import { BONES, CLIPS, FIGURE_IDS } from '../src/render/models/figureList';
import { readGlb } from '../src/render/models/glbHeader';

const pub = join(__dirname, '../public');

/** The share of its texture a model's painted part covers (its triangles' area in the picture, added up). */
async function textureUsed(buf: Uint8Array): Promise<number> {
  await MeshoptDecoder.ready;
  const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).readBinary(buf);
  let used = 0;
  for (const p of doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives())) {
    if (!p.getMaterial()?.getBaseColorTexture()) continue;
    const uv = p.getAttribute('TEXCOORD_0')!;
    const at = (i: number) => uv.getElement(p.getIndices()!.getScalar(i), [0, 0]);
    for (let i = 0; i < p.getIndices()!.getCount(); i += 3) {
      const [a, b, c] = [at(i), at(i + 1), at(i + 2)];
      used += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
    }
  }
  return used;
}

/** Those with a model of their own; the others borrow one of these (`as`). */
const OWN = CATALOGUE.filter((e) => !e.as);

describe('catalogue', () => {
  it('reads all 526 prompts, each once', () => {
    expect(PROMPTS).toHaveLength(526);
    expect(new Set(PROMPTS.map((p) => p.id)).size).toBe(526);
  });

  it('links every entry to one prompt of its kind', () => {
    const kinds = new Map(PROMPTS.map((p) => [p.id, p.kind]));
    expect(Object.values(ENTRY_OF).sort()).toEqual(OWN.map((e) => e.id).sort());
    for (const [prompt, id] of Object.entries(ENTRY_OF)) expect(kinds.get(prompt), prompt).toBe(CATALOGUE.find((e) => e.id === id)!.kind);
  });

  it('borrows models only from entries of the same kind that have one', () => {
    for (const e of CATALOGUE.filter((e) => e.as)) expect(OWN.find((o) => o.id === e.as)?.kind, e.id).toBe(e.kind);
  });

  it('has its own ids and names, in both languages', () => {
    const taken = new Set<string>([...FIGURE_IDS, ...MONSTER_TYPES, ...Object.keys(ITEMS)]);
    for (const e of CATALOGUE) expect(taken.has(e.id), e.id).toBe(false);
    for (const lang of ['en', 'fr'] as const) {
      const names = CATALOGUE.map((e) => e.name[lang]);
      expect(names.every((n) => n.trim().length > 2)).toBe(true);
      expect(new Set(names).size).toBe(names.length);
    }
    const sources = new Set(PROMPTS.map((p) => p.name.toLowerCase()));
    for (const e of CATALOGUE) expect(sources.has(e.name.en.toLowerCase()), `${e.name.en} is a source name`).toBe(false);
  });

  it('ships one file per entry, and nothing else', () => {
    const list = (dir: string, ext: string) => readdirSync(join(pub, dir)).filter((f) => f.endsWith(ext)).map((f) => f.slice(0, -ext.length)).sort();
    const ids = (kind: string) => OWN.filter((e) => e.kind === kind).map((e) => e.id).sort();
    expect(list('bestiary', '.glb')).toEqual(ids('creature'));
    expect(list('relics', '.glb')).toEqual(ids('item'));
    expect(list('relics', '.webp')).toEqual(ids('item'));
  });

  for (const e of CATALOGUE) {
    it(`${e.id} keeps the contract`, async () => {
      const path = join(pub, `${modelPath(e)}.glb`);
      expect(existsSync(path), `run "npm run catalogue -- ${e.id}"`).toBe(true);
      const buf = readFileSync(path);
      const { json, bin } = readGlb(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength));
      const budget = CATALOGUE_BUDGET[e.boss ? 'boss' : e.kind];
      expect(statSync(path).size, 'bytes').toBeLessThanOrEqual(budget.bytes);
      for (const ext of json.extensionsRequired ?? []) expect(['EXT_meshopt_compression', 'KHR_mesh_quantization', 'EXT_texture_webp']).toContain(ext);
      let tris = 0;
      let draws = 0;
      for (const m of json.meshes)
        for (const p of m.primitives) {
          tris += json.accessors[p.indices].count / 3;
          draws++;
        }
      expect(tris, 'triangles').toBeLessThanOrEqual(budget.tris);
      // the painted model, and at most one see-through layer
      expect(draws).toBeLessThanOrEqual(2);
      const clear = json.materials.filter((m: { alphaMode?: string }) => m.alphaMode === 'BLEND').length;
      expect(clear).toBe(draws - 1);
      for (const im of json.images ?? []) {
        const view = json.bufferViews[im.bufferView];
        const meta = await sharp(Buffer.from(bin!.buffer, bin!.byteOffset + (view.byteOffset ?? 0), view.byteLength)).metadata();
        expect(Math.max(meta.width ?? 0, meta.height ?? 0), im.name).toBeLessThanOrEqual(e.boss ? 1024 : e.kind === 'creature' ? 768 : 384);
      }
      if (e.kind === 'item') {
        expect(json.skins ?? []).toHaveLength(0);
        return;
      }
      // packing gives each mesh its own bind matrices, so a see-through layer adds a skin: both must follow the same bones
      expect(json.skins).toHaveLength(draws);
      for (const skin of json.skins) expect(skin.joints).toEqual(json.skins[0].joints);
      // a layout gone wrong squeezes the whole figure into a few texels: it comes out in one flat colour
      expect(await textureUsed(new Uint8Array(buf)), 'share of the texture used').toBeGreaterThan(0.08);
      const names = json.nodes.map((n: { name?: string }) => n.name);
      for (const b of [...BONES, 'focus']) expect(names, `bone ${b}`).toContain(b);
      const clips = (json.animations ?? []).map((a: { name: string }) => a.name);
      for (const c of CLIPS) expect(clips, `clip ${c}`).toContain(c);
      for (const a of json.animations) {
        for (const ch of a.channels) expect(['rotation', 'translation']).toContain(ch.target.path);
        for (const s of a.samplers) expect(s.interpolation ?? 'LINEAR').not.toBe('CUBICSPLINE');
      }
      const extras = json.nodes.find((n: { extras?: { height?: number } }) => typeof n.extras?.height === 'number')?.extras;
      expect(extras.height).toBeGreaterThan(0.3);
      expect(extras.height).toBeLessThanOrEqual(1.25);
      expect(extras.baseR, 'stays on its tile').toBeLessThanOrEqual(0.45);
    });
  }
});
