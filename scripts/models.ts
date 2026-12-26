// Builds figure models with Blender, then packs them for the game.
//   npm run models            every figure (FIGURE_IDS)
//   npm run models -- goblin  only these
// Blender is found through $BLENDER (default: the macOS app).
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { TRADER_IDS } from '../src/content/traders';
import { FOLK_IDS, folkFigure } from '../src/content/world/folk';
import { FIGURE_IDS } from '../src/render/models/figureList';
import { findBlender, root } from './blender';

const blender = findBlender();
const ids = process.argv.slice(2);
const run = (cmd: string, args: string[], env = {}) => {
  const r = spawnSync(cmd, args, { cwd: root, stdio: 'inherit', env: { ...process.env, ...env } });
  if (r.status !== 0) process.exit(r.status ?? 1);
};
const build = (figures: readonly string[], env = {}) => run(blender, ['--background', '--factory-startup', '--python-exit-code', '1', '--python', 'blender/build.py', '--', ...figures], env);
build(ids.length ? ids : FIGURE_IDS);
// the traders' and villagers' portraits (public/traders) show the full sculpt: a draft renders them
const traders = [...new Set([...TRADER_IDS, ...FOLK_IDS.map(folkFigure)])].filter((id) => !ids.length || ids.includes(id));
if (traders.length) build(traders, { DRAFT: '1' });
run(process.execPath, [join(root, 'node_modules/tsx/dist/cli.mjs'), 'scripts/pack-models.ts', ...ids]);
