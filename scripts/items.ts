// Renders the Armory items' pictures with Blender (blender/items.py) to public/items/<id>.webp.
//   npm run items            every item
//   npm run items -- helm    only these
// Blender is found through $BLENDER (default: the macOS app).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const blender = process.env.BLENDER ?? '/Applications/Blender.app/Contents/MacOS/Blender';
if (!existsSync(blender)) {
  console.error(`Blender not found at ${blender}. Set BLENDER to its path.`);
  process.exit(1);
}
const r = spawnSync(blender, ['--background', '--factory-startup', '--python-exit-code', '1', '--python', 'blender/items.py', '--', ...process.argv.slice(2)], {
  cwd: root,
  stdio: 'inherit',
});
process.exit(r.status ?? 1);
