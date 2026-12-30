import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// CI builds before it tests: the developer drawer (src/dev/) must not reach the live site.
const assets = 'dist/assets';
const built = existsSync(assets);
/** Words of the drawer: strings and property names only, for minification renames functions and variables. */
const MARKERS = ['Developer tool', 'dev-xray', 'Reload the real save', 'takeSeed', 'nextSeed', 'no collapse in this quest', 'tile is not free floor'];

describe('production build', () => {
  it('is looked through for words the developer tool still has', () => {
    const files = [...readdirSync('src/dev').map((f) => join('src/dev', f)), 'src/engine/devOps.ts'];
    const code = files.map((f) => readFileSync(f, 'utf8')).join('\n');
    expect(MARKERS.filter((marker) => !code.includes(marker))).toEqual([]);
  });

  it.skipIf(!built)('has none of the developer tool', () => {
    const js = readdirSync(assets)
      .filter((f) => f.endsWith('.js'))
      .map((f) => readFileSync(join(assets, f), 'utf8'))
      .join('\n');
    for (const marker of MARKERS) expect(js.includes(marker), marker).toBe(false);
  });

  it.skipIf(!built)('ships only woff2 fonts and lazy-loads the French locale chunk', () => {
    const files = readdirSync(assets);
    expect(files.filter((f) => f.endsWith('.woff'))).toEqual([]);
    expect(files.some((f) => f.endsWith('.woff2'))).toBe(true);
    expect(files.some((f) => /^fr-.*\.js$/.test(f))).toBe(true);
  });
});
