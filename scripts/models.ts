// Builds figure models with Blender, then packs them for the game.
//   npm run models            every figure (FIGURE_IDS)
//   npm run models -- goblin  only these
// Blender is found through $BLENDER (default: the macOS app).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { FIGURE_IDS } from '../src/render/models/figureList';

const root = join(import.meta.dirname, '..');
const blender = process.env.BLENDER ?? '/Applications/Blender.app/Contents/MacOS/Blender';
if (!existsSync(blender)) {
  console.error(`Blender not found at ${blender}. Set BLENDER to its path.`);
  process.exit(1);
}
const ids = process.argv.slice(2);
const run = (cmd: string, args: string[]) => {
  const r = spawnSync(cmd, args, { cwd: root, stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
};
run(blender, ['--background', '--factory-startup', '--python-exit-code', '1', '--python', 'blender/build.py', '--', ...(ids.length ? ids : FIGURE_IDS)]);
run(process.execPath, [join(root, 'node_modules/tsx/dist/cli.mjs'), 'scripts/pack-models.ts', ...ids]);
