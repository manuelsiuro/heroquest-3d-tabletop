// Builds catalogue models with Blender (blender/recipes/), then packs them.
//   npm run catalogue              every entry of src/content/catalogue that has no packed model yet
//   npm run catalogue -- gravemane only these
//   npm run catalogue -- --all     all of them
//   npm run catalogue -- --scenery [id…]   the scenery instead (blender/scenery, src/content/scenery)
// Three Blender processes run side by side, however many of these commands are going; one that stalls is stopped and tried once more,
// with time enough for the heaviest sculpt (crownneck_hydra takes eleven minutes).
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CATALOGUE, modelPath } from '../src/content/catalogue';
import { SCENERY_MODELS } from '../src/content/scenery';
import { findBlender, root } from './blender';

const JOBS = 3;
const LIMIT_MS = 240_000;
const RETRY_MS = 1_200_000;
const blender = findBlender();
const scenery = process.argv[2] === '--scenery';
const args = process.argv.slice(scenery ? 3 : 2);
const files = scenery ? SCENERY_MODELS.map((e) => ({ id: e.id, path: `scenery/${e.id}` })) : CATALOGUE.filter((e) => !e.as).map((e) => ({ id: e.id, path: modelPath(e) }));
const missing = files.filter((e) => !existsSync(join(root, 'public', `${e.path}.glb`))).map((e) => e.id);
const ids = args[0] === '--all' ? files.map((e) => e.id) : args.length ? args : missing;

/** Waits for one of the computer's Blender places (a folder holding its owner's process id), and gives what frees it. */
async function place(): Promise<() => void> {
  for (;;) {
    for (let i = 0; i < JOBS; i++) {
      const dir = join(tmpdir(), `ashen-blender-${i}`);
      try {
        mkdirSync(dir);
        writeFileSync(join(dir, 'pid'), String(process.pid));
        return () => rmSync(dir, { recursive: true, force: true });
      } catch {
        // taken: freed here if its owner is gone
        try {
          process.kill(Number(readFileSync(join(dir, 'pid'), 'utf8')), 0);
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code === 'ESRCH') rmSync(dir, { recursive: true, force: true });
        }
      }
    }
    await new Promise((r) => setTimeout(r, 500 + Math.random() * 500));
  }
}

function attempt(id: string, limit: number): Promise<'ok' | 'failed' | 'stalled'> {
  return new Promise((done) => {
    const p = spawn(blender, ['--background', '-t', '4', '--factory-startup', '--python-exit-code', '1', '--python', 'blender/build_catalogue.py', '--', ...(scenery ? ['--scenery'] : []), id], { cwd: root });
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
      const free = await place();
      const t = Date.now();
      let r = await attempt(id, LIMIT_MS);
      if (r === 'stalled') r = await attempt(id, RETRY_MS);
      free();
      console.log(`${r.padEnd(8)}${id} (${Math.round((Date.now() - t) / 1000)} s)`);
      (r === 'ok' ? built : failed).push(id);
    }
  })
);
if (built.length) {
  const r = spawnSync(process.execPath, [join(root, 'node_modules/tsx/dist/cli.mjs'), 'scripts/pack-models.ts', scenery ? '--scenery' : '--catalogue', ...built], { cwd: root, stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
if (failed.length) {
  console.error(`not built: ${failed.join(', ')}`);
  process.exit(1);
}
