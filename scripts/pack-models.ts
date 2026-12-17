// Packs the figures Blender exported (blender/out/*.glb) into the game's files
// (public/models/*.glb): WebP textures, quantised attributes, meshopt compression.
//   npx tsx scripts/pack-models.ts [id…]
import { mkdirSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, resample, textureCompress } from '@gltf-transform/functions';
import sharp from 'sharp';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const src = join(import.meta.dirname, '../blender/out');
const out = join(import.meta.dirname, '../public/models');
mkdirSync(out, { recursive: true });
await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

/** WebP quality per map. Fourteen figures must fit the total in figureList.ts (BUDGET.totalBytes). */
const Q = { color: 72, glow: 64, normal: 78, orm: 62 };

const ids = process.argv.slice(2);
const files = readdirSync(src)
  .filter((f) => f.endsWith('.glb'))
  .filter((f) => !ids.length || ids.includes(f.replace('.glb', '')));
let total = 0;
for (const f of files) {
  const doc = await io.read(join(src, f));
  // no clip scales a bone and the game ignores scale keys: leave them out
  for (const anim of doc.getRoot().listAnimations()) {
    for (const ch of anim.listChannels()) {
      if (ch.getTargetPath() !== 'scale') continue;
      ch.getSampler()?.dispose();
      ch.dispose();
    }
  }
  // keep bones the mesh does not deform (the casting socket) and the figure's custom properties
  await doc.transform(
    dedup(),
    resample(),
    prune({ keepLeaves: true, keepExtras: true }),
    // one lossy encode per map: colour can take the most, the normal map the least
    textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^baseColor/, quality: Q.color, effort: 100 }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^emissive/, quality: Q.glow, effort: 100 }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^normal/, quality: Q.normal, effort: 100 }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^(occlusion|metallicRoughness)/, quality: Q.orm, effort: 100 }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' })
  );
  await io.write(join(out, f), doc);
  const a = statSync(join(src, f)).size;
  const b = statSync(join(out, f)).size;
  total += b;
  console.log(`${f.padEnd(18)} ${(a / 1024).toFixed(0).padStart(5)} KB -> ${(b / 1024).toFixed(0).padStart(4)} KB`);
}
console.log(`${files.length} figures, ${(total / 1024).toFixed(0)} KB`);
