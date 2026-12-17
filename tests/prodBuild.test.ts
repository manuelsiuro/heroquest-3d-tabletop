import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// CI builds before it tests: the developer drawer (src/dev/) must not reach the live site.
const assets = 'dist/assets';
const built = existsSync(assets);

describe('production build', () => {
  it.skipIf(!built)('has none of the developer tool', () => {
    const js = readdirSync(assets)
      .filter((f) => f.endsWith('.js'))
      .map((f) => readFileSync(join(assets, f), 'utf8'))
      .join('\n');
    for (const marker of ['Developer tool', 'dev-xray', 'Reload the real save', 'takeSeed', 'devStep']) expect(js.includes(marker), marker).toBe(false);
  });
});
