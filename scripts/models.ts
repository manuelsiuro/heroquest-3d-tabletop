// Builds figure models with Blender, then packs them for the game.
//   npm run models            every figure (FIGURE_IDS)
//   npm run models -- goblin  only these
// Blender is found through $BLENDER (default: the macOS app).
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { FIGURE_IDS } from '../src/render/models/figureList';
import { findBlender, root } from './blender';

const blender = findBlender();
const ids = process.argv.slice(2);
const run = (cmd: string, args: string[]) => {
  const r = spawnSync(cmd, args, { cwd: root, stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
};
run(blender, ['--background', '--factory-startup', '--python-exit-code', '1', '--python', 'blender/build.py', '--', ...(ids.length ? ids : FIGURE_IDS)]);
run(process.execPath, [join(root, 'node_modules/tsx/dist/cli.mjs'), 'scripts/pack-models.ts', ...ids]);
