// Renders the Armory items' pictures with Blender (blender/items.py) to public/items/<id>.webp.
//   npm run items            every item
//   npm run items -- helm    only these
// Blender is found through $BLENDER (default: the macOS app).
import { spawnSync } from 'node:child_process';
import { findBlender, root } from './blender';

const blender = findBlender();
const r = spawnSync(blender, ['--background', '--factory-startup', '--python-exit-code', '1', '--python', 'blender/items.py', '--', ...process.argv.slice(2)], {
  cwd: root,
  stdio: 'inherit',
});
process.exit(r.status ?? 1);
