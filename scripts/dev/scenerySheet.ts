// One picture of several scenery models, from their build's pictures: npx tsx scripts/dev/scenerySheet.ts <out.png> <id>…
import { join } from 'node:path';
import sharp from 'sharp';
import { root } from '../blender';

const [out, ...ids] = process.argv.slice(2);
const S = 430;
const COLUMNS = 4;
const pictures = await Promise.all(
  ids.map(async (id, i) => ({
    input: await sharp(join(root, 'blender/out/pictures/scenery', `${id}.webp`)).resize(S, S).toBuffer(),
    left: (i % COLUMNS) * S,
    top: Math.floor(i / COLUMNS) * S,
  }))
);
await sharp({ create: { width: S * COLUMNS, height: S * Math.ceil(ids.length / COLUMNS), channels: 3, background: '#4a4642' } })
  .composite(pictures)
  .png()
  .toFile(out);
