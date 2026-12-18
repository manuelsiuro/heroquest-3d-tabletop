/**
 * Import cycles in src/ at run time (type-only imports don't count): each group of modules
 * that import each other round in a circle, biggest first. Run before and after moving code
 * between modules: a cleanup should leave fewer, never more. `npm run cycles` (exits 1 while any cycle is left).
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, normalize, relative } from 'node:path';

const root = join(dirname(new URL(import.meta.url).pathname), '../../src');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(p) ? [p] : [];
  });
}

/** The modules a file needs at run time. */
function deps(file: string): string[] {
  const out: string[] = [];
  const re = /^(?:import|export)\s+(type\s+)?(?:\{([^}]*)\}|\*(?:\s+as\s+\w+)?|[\w$]+(?:\s*,\s*\{[^}]*\})?)?\s*(?:from\s+)?'(\.[^']+)';/gm;
  for (const m of readFileSync(file, 'utf8').matchAll(re)) {
    if (m[1]) continue;
    const names = m[2]?.split(',').map((x) => x.trim()).filter(Boolean);
    if (names?.length && names.every((x) => x.startsWith('type '))) continue;
    const p = normalize(join(dirname(file), m[3]));
    const hit = [`${p}.ts`, `${p}.tsx`, join(p, 'index.ts'), join(p, 'index.tsx'), p].find((c) => existsSync(c) && statSync(c).isFile());
    if (hit) out.push(hit);
  }
  return out;
}

const graph = new Map(files(root).map((f) => [f, deps(f)]));

// Tarjan's strongly connected components.
let next = 0;
const index = new Map<string, number>();
const low = new Map<string, number>();
const stack: string[] = [];
const onStack = new Set<string>();
const groups: string[][] = [];
function visit(v: string) {
  index.set(v, next);
  low.set(v, next++);
  stack.push(v);
  onStack.add(v);
  for (const w of graph.get(v) ?? []) {
    if (!index.has(w)) {
      visit(w);
      low.set(v, Math.min(low.get(v)!, low.get(w)!));
    } else if (onStack.has(w)) low.set(v, Math.min(low.get(v)!, index.get(w)!));
  }
  if (low.get(v) === index.get(v)) {
    const group: string[] = [];
    for (let w = stack.pop()!; ; w = stack.pop()!) {
      onStack.delete(w);
      group.push(w);
      if (w === v) break;
    }
    if (group.length > 1) groups.push(group);
  }
}
for (const v of graph.keys()) if (!index.has(v)) visit(v);

groups.sort((a, b) => b.length - a.length);
for (const g of groups) console.log(`${g.length}: ${g.map((f) => relative(root, f)).sort().join(', ')}`);
console.log(groups.length ? `${groups.length} cycle group(s)` : 'no import cycles');
if (groups.length) process.exitCode = 1;
