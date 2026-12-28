// Packs the figures Blender exported (blender/out/*.glb) into the game's files
// (public/models/*.glb): WebP textures, quantised attributes, meshopt compression.
//   npx tsx scripts/pack-models.ts [id…]
//   npx tsx scripts/pack-models.ts --catalogue [id…]   blender/out/catalogue → public/bestiary and public/relics
//   npx tsx scripts/pack-models.ts --scenery [id…]     blender/out/scenery → public/scenery
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { cloneDocument, dedup, meshopt, prune, resample, textureCompress } from '@gltf-transform/functions';
import sharp from 'sharp';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { LIGHT_FIGURES } from '../src/render/models/figureList';
import { CATALOGUE, CATALOGUE_BUDGET, modelPath } from '../src/content/catalogue';
import { SCENERY_BYTES } from '../src/content/scenery';

const args = process.argv.slice(2);
const catalogue = args[0] === '--catalogue';
const scenery = args[0] === '--scenery';
const root = join(import.meta.dirname, '..');
const src = join(root, scenery ? 'blender/out/scenery' : catalogue ? 'blender/out/catalogue' : 'blender/out');
const out = (id: string) => join(root, 'public', scenery ? `scenery/${id}` : catalogue ? modelPath(CATALOGUE.find((e) => e.id === id)!) : `models/${id}`);
for (const dir of scenery ? ['scenery'] : catalogue ? ['bestiary', 'relics'] : ['models']) mkdirSync(join(root, 'public', dir), { recursive: true });
await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

/** WebP quality per map. All figures must fit the total in figureList.ts (BUDGET.totalBytes). */
const QUALITY = { light: { color: 62, glow: 58, normal: 66, orm: 50 }, full: { color: 72, glow: 64, normal: 78, orm: 62 } };
/** Catalogue textures: hundreds of models, so smaller than the heroes'. [colour, the rest] */
const SIZE = { creature: [768, 384], boss: [1024, 512], item: [384, 256], scenery: [512, 256] } as const;

/** What a trader's portrait is set on: a warm dark ground. */
const GROUND = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><radialGradient id="g" cx=".5" cy=".4" r=".75"><stop offset="0" stop-color="#5a3a22"/><stop offset=".55" stop-color="#2a1a11"/><stop offset="1" stop-color="#120b08"/></radialGradient><rect width="512" height="512" fill="url(#g)"/></svg>`;

const ids = catalogue || scenery ? args.slice(1) : args;
const files = readdirSync(src)
  .filter((f) => f.endsWith('.glb'))
  .filter((f) => !ids.length || ids.includes(f.replace('.glb', '')))
  .filter((f) => !catalogue || CATALOGUE.some((e) => `${e.id}.glb` === f));
let total = 0;
for (const f of files) {
  const id = f.replace('.glb', '');
  const doc = await io.read(join(src, f));
  const entry = catalogue ? CATALOGUE.find((e) => e.id === id)! : null;
  // the traders are packed like the catalogue's creatures
  const light = catalogue || scenery || LIGHT_FIGURES.some((x) => x === id);
  const Q = QUALITY[light ? 'light' : 'full'];
  const size = entry ? SIZE[entry.boss ? 'boss' : entry.kind] : scenery ? SIZE.scenery : light ? SIZE.creature : null;
  const resize = (k: 0 | 1) => (size ? { resize: [size[k], size[k]] as [number, number] } : {});
  // no clip scales a bone and the game ignores scale keys: leave them out
  for (const anim of doc.getRoot().listAnimations()) {
    for (const ch of anim.listChannels()) {
      if (ch.getTargetPath() !== 'scale') continue;
      ch.getSampler()?.dispose();
      ch.dispose();
    }
  }
  if (light) {
    // a bone that keeps its rest pose through a clip needs no track: the rig plays clips as offsets from that pose
    for (const anim of doc.getRoot().listAnimations()) {
      for (const ch of anim.listChannels()) {
        const node = ch.getTargetNode()!;
        const rest = ch.getTargetPath() === 'rotation' ? node.getRotation() : node.getTranslation();
        const keys = ch.getSampler()!.getOutput()!.getArray()!;
        const same = (sign: number) => Array.from(keys as ArrayLike<number>).every((v, i) => Math.abs(v - sign * rest[i % rest.length]) < 2e-4);
        if (!same(1) && !(rest.length === 4 && same(-1))) continue;
        ch.getSampler()!.dispose();
        ch.dispose();
      }
    }
  }
  // keep bones the mesh does not deform (the casting socket) and the figure's custom properties
  // a catalogue model over its limit is encoded again with less picture quality, never past 60 %
  const limit = entry ? CATALOGUE_BUDGET[entry.boss ? 'boss' : entry.kind].bytes : scenery ? SCENERY_BYTES : Infinity;
  let packed: Uint8Array;
  let q = 1;
  do {
    const copy = cloneDocument(doc);
    const quality = (n: number) => Math.round(n * q);
    await copy.transform(
      dedup(),
      resample(),
      prune({ keepLeaves: true, keepExtras: true }),
      // one lossy encode per map: colour can take the most, the normal map the least
      textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^baseColor/, quality: quality(Q.color), effort: 100, ...resize(0) }),
      textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^emissive/, quality: quality(Q.glow), effort: 100, ...resize(1) }),
      textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^normal/, quality: quality(Q.normal), effort: 100, ...resize(1) }),
      textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^(occlusion|metallicRoughness)/, quality: quality(Q.orm), effort: 100, ...resize(1) }),
      meshopt(light ? { encoder: MeshoptEncoder, level: 'high', quantizePosition: 12, quantizeNormal: 8, quantizeTexcoord: 11, quantizeWeight: 8 } : { encoder: MeshoptEncoder, level: 'medium' })
    );
    packed = await io.writeBinary(copy);
    q -= 0.1;
  } while (packed.byteLength > limit && q > 0.55);
  writeFileSync(`${out(id)}.glb`, packed);
  const picture = join(root, 'blender/out/pictures', `${id}.webp`);
  if (entry?.kind === 'item' && existsSync(picture)) copyFileSync(picture, `${out(id)}.webp`);
  // a trader's portrait, for the shop: on a dark warm ground, brighter behind the head
  const bust = join(root, 'blender/out/portraits', `${id}.png`);
  if (existsSync(bust)) {
    mkdirSync(join(root, 'public/traders'), { recursive: true });
    await sharp(Buffer.from(GROUND)).composite([{ input: bust }]).webp({ quality: 80, effort: 6 }).toFile(join(root, `public/traders/${id}.webp`));
  }
  const a = statSync(join(src, f)).size;
  const b = statSync(`${out(id)}.glb`).size;
  total += b;
  console.log(`${f.padEnd(18)} ${(a / 1024).toFixed(0).padStart(5)} KB -> ${(b / 1024).toFixed(0).padStart(4)} KB`);
}
console.log(`${files.length} figures, ${(total / 1024).toFixed(0)} KB`);
