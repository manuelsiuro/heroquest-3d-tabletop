// Builds catalogue models with Blender (blender/recipes/), then packs them.
//   npm run catalogue              every entry of src/content/catalogue that has no packed model yet
//   npm run catalogue -- gravemane only these
//   npm run catalogue -- --all     all of them
// Three Blender processes run side by side; one that stalls is stopped and tried once more,
// with time enough for the heaviest sculpt (crownneck_hydra takes eleven minutes).
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { CATALOGUE, modelPath } from '../src/content/catalogue';
import { findBlender, root } from './blender';

const JOBS = 3;
const LIMIT_MS = 240_000;
const RETRY_MS = 1_200_000;
const blender = findBlender();
const args = process.argv.slice(2);
const missing = CATALOGUE.filter((e) => !existsSync(join(root, 'public', `${modelPath(e)}.glb`))).map((e) => e.id);
const ids = args[0] === '--all' ? CATALOGUE.map((e) => e.id) : args.length ? args : missing;

function attempt(id: string, limit: number): Promise<'ok' | 'failed' | 'stalled'> {
  return new Promise((done) => {
    const p = spawn(blender, ['--background', '-t', '4', '--factory-startup', '--python-exit-code', '1', '--python', 'blender/build_catalogue.py', '--', id], { cwd: root });
    let log = '';
    let stalled = false;
    p.stdout.on('data', (d) => (log += d));
    p.stderr.on('data', (d) => (log += d));
    const timer = setTimeout(() => {
      stalled = true;
      p.kill('SIGKILL');
    }, limit);
    p.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0 && !stalled) console.error(log.split('\n').slice(-25).join('\n'));
      done(stalled ? 'stalled' : code === 0 ? 'ok' : 'failed');
    });
  });
}

const queue = [...ids];
const built: string[] = [];
const failed: string[] = [];
await Promise.all(
  Array.from({ length: JOBS }, async () => {
    for (let id = queue.shift(); id; id = queue.shift()) {
      const t = Date.now();
      let r = await attempt(id, LIMIT_MS);
      if (r === 'stalled') r = await attempt(id, RETRY_MS);
      console.log(`${r.padEnd(8)}${id} (${Math.round((Date.now() - t) / 1000)} s)`);
      (r === 'ok' ? built : failed).push(id);
    }
  })
);
if (built.length) {
  const r = spawnSync(process.execPath, [join(root, 'node_modules/tsx/dist/cli.mjs'), 'scripts/pack-models.ts', '--catalogue', ...built], { cwd: root, stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
if (failed.length) {
  console.error(`not built: ${failed.join(', ')}`);
  process.exit(1);
}
