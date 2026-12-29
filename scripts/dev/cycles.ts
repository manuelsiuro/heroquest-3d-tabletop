/**
 * The shape of the code, `npm run cycles` (exits 1 on any fault):
 * - import cycles in src/ and editor/ at run time (type-only imports don't count): each group of modules
 *   that import each other round in a circle, biggest first;
 * - layers: what each folder may import (`MAY`), types included.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, normalize, relative } from 'node:path';

const root = join(dirname(new URL(import.meta.url).pathname), '../..');

/** The folders (or the single files) each one may import, besides itself and libraries. The rules and their numbers (engine, content) are one layer. */
const MAY: Record<string, readonly string[]> = {
  'src/lib': [],
  'src/engine': ['src/lib', 'src/content'],
  'src/content': ['src/lib', 'src/engine'],
  // (the names of creatures and finds stand in the catalogue)
  'src/i18n': ['src/lib', 'src/content'],
  'src/scenario': ['src/lib', 'src/engine', 'src/content', 'src/i18n'],
  'src/game': ['src/lib', 'src/engine', 'src/content', 'src/i18n', 'src/scenario'],
  // (the chronicle is written at the table: its lines and their words are plain data, without React)
  'src/table': ['src/lib', 'src/engine', 'src/content', 'src/i18n', 'src/scenario', 'src/game', 'src/ui/chronicle.ts', 'src/ui/text.ts'],
  'src/render': ['src/lib', 'src/engine', 'src/content', 'src/i18n'],
  // (src/dev: the developer drawer, loaded in the dev server only)
  'src/ui': ['src/lib', 'src/engine', 'src/content', 'src/i18n', 'src/scenario', 'src/game', 'src/table', 'src/render', 'src/dev'],
  'src/dev': ['src/lib', 'src/engine', 'src/content', 'src/i18n', 'src/game', 'src/render', 'src/ui'],
  bot: ['src/lib', 'src/engine', 'src/content', 'src/table'],
  server: ['src/lib', 'src/engine', 'src/content', 'src/scenario', 'src/game', 'src/table'],
  // (biomes.ts: a table of colours, without three.js)
  'editor/core': ['src/lib', 'src/engine', 'src/content', 'src/i18n', 'src/scenario', 'src/render/biomes.ts'],
  'editor/runtime': ['src/lib', 'src/engine', 'src/content', 'src/i18n', 'src/scenario', 'bot', 'editor/core'],
};
const FOLDERS = Object.keys(MAY);
const folderOf = (file: string) => FOLDERS.find((f) => relative(root, file).startsWith(`${f}/`));

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(p) ? [p] : [];
  });
}

/** The modules a file imports: those it needs at run time, or its types' too. */
function deps(file: string, types = false): string[] {
  const out: string[] = [];
  const re = /^(?:import|export)\s+(type\s+)?(?:\{([^}]*)\}|\*(?:\s+as\s+\w+)?|[\w$]+(?:\s*,\s*\{[^}]*\})?)?\s*(?:from\s+)?'(\.[^']+)';/gm;
  for (const m of readFileSync(file, 'utf8').matchAll(re)) {
    if (m[1] && !types) continue;
    const names = m[2]?.split(',').map((x) => x.trim()).filter(Boolean);
    if (!types && names?.length && names.every((x) => x.startsWith('type '))) continue;
    const p = normalize(join(dirname(file), m[3]));
    const hit = [`${p}.ts`, `${p}.tsx`, join(p, 'index.ts'), join(p, 'index.tsx'), p].find((c) => existsSync(c) && statSync(c).isFile());
    if (hit) out.push(hit);
  }
  return out;
}

const all = ['src', 'editor', 'bot', 'server'].flatMap((d) => files(join(root, d)));
const graph = new Map(all.map((f) => [f, deps(f)]));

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

const breaches = all.flatMap((file) => {
  const from = folderOf(file);
  if (!from) return [];
  return deps(file, true)
    .filter((to) => {
      const folder = folderOf(to);
      return folder !== from && !(folder && MAY[from].includes(folder)) && !MAY[from].includes(relative(root, to));
    })
    .map((to) => `${relative(root, file)} may not import ${relative(root, to)}`);
});
for (const b of breaches) console.log(b);
console.log(breaches.length ? `${breaches.length} import(s) against the layers` : 'layers respected');
if (groups.length || breaches.length) process.exitCode = 1;
