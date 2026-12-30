/**
 * The shape of the code, `npm run cycles` (exits 1 on any fault):
 * - import cycles at run time (type-only imports don't count): each group of modules
 *   that import each other round in a circle, biggest first;
 * - layers: what each folder may import (`MAY`), types and what is loaded later (`import()`) included, and which
 *   packages (`PACKAGES`); nothing of the game imports the editor, the bots or the host;
 * - the host and what it plays with (`WITHOUT_PAGE`) load no component and no 3D, however far round.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, normalize, relative } from 'node:path';

const root = join(import.meta.dirname, '../..');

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
  // (bot: the heroes nobody plays)
  server: ['src/lib', 'src/engine', 'src/content', 'src/scenario', 'src/game', 'src/table', 'bot'],
  // (biomes.ts: a table of colours, without three.js)
  'editor/core': ['src/lib', 'src/engine', 'src/content', 'src/i18n', 'src/scenario', 'src/render/biomes.ts'],
  'editor/runtime': ['src/lib', 'src/engine', 'src/content', 'src/i18n', 'src/scenario', 'bot', 'editor/core'],
  'editor/ui': ['src/lib', 'src/engine', 'src/content', 'src/i18n', 'src/scenario', 'src/game', 'src/render', 'src/ui', 'src/dev', 'editor/core', 'editor/runtime'],
};
/** The packages of the folders that know neither React nor three.js (Node's own are the host's alone). No row: not checked. */
const PACKAGES: Record<string, RegExp | null> = {
  'src/lib': null,
  'src/engine': null,
  'src/content': null,
  'src/scenario': null,
  'src/table': null,
  bot: null,
  'editor/core': null,
  'editor/runtime': null,
  'src/i18n': null,
  // (useSettings and useVoice, the hooks below the interface)
  'src/game': /^react$/,
  'src/render': /^three(\/|$)/,
  'src/ui': /^(react|react-dom|qrcode-generator)(\/|$)/,
  server: /^(node:|ws$)/,
};
/** They run without a page: in Node.js, or in the tests. */
const WITHOUT_PAGE = ['src/engine', 'src/content', 'src/table', 'bot', 'server'];

const FOLDERS = Object.keys(MAY);
const folderOf = (file: string) => FOLDERS.find((f) => relative(root, file).startsWith(`${f}/`));

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(p) ? [p] : [];
  });
}

/** What a file imports, as it is written: what it needs at run time, or for its types and later (`import()`) too. */
function specs(file: string, every = false): string[] {
  const text = readFileSync(file, 'utf8');
  const out: string[] = [];
  const re = /^(?:import|export)\s+(type\s+)?(?:\{([^}]*)\}|\*(?:\s+as\s+\w+)?|[\w$]+(?:\s*,\s*\{[^}]*\})?)?\s*(?:from\s+)?['"]([^'"]+)['"];/gm;
  for (const m of text.matchAll(re)) {
    if (m[1] && !every) continue;
    const names = m[2]?.split(',').map((x) => x.trim()).filter(Boolean);
    if (!every && names?.length && names.every((x) => x.startsWith('type '))) continue;
    out.push(m[3]);
  }
  if (every) for (const m of text.matchAll(/\bimport\(['"]([^'"]+)['"]\)/g)) out.push(m[1]);
  return out;
}

/** The modules a file imports. */
const deps = (file: string, every = false): string[] =>
  specs(file, every).flatMap((spec) => {
    if (!spec.startsWith('.')) return [];
    const p = normalize(join(dirname(file), spec));
    return [`${p}.ts`, `${p}.tsx`, join(p, 'index.ts'), join(p, 'index.tsx'), p].find((c) => existsSync(c) && statSync(c).isFile()) ?? [];
  });

const all = ['src', 'editor', 'bot', 'server', 'dev', 'scripts', 'voice', 'tests'].flatMap((d) => files(join(root, d)));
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
  const name = relative(root, file);
  if (!from && /^(?:src|editor)\/.+\//.test(name)) return [`${name}: its folder has no row in MAY`];
  const strange = deps(file, true).filter((to) => {
    // (App.tsx and main.tsx, which tie the folders together)
    if (!from) return name.startsWith('src/') && !relative(root, to).startsWith('src/');
    const folder = folderOf(to);
    return folder !== from && !(folder && MAY[from].includes(folder)) && !MAY[from].includes(relative(root, to));
  });
  const packages = from && from in PACKAGES ? specs(file, true).filter((x) => !x.startsWith('.') && !PACKAGES[from]?.test(x)) : [];
  return [...strange.map((to) => relative(root, to)), ...packages].map((to) => `${name} may not import ${to}`);
});

/** From a folder without a page, the way to the first component or 3D module it would load. */
for (const folder of WITHOUT_PAGE) {
  const via = new Map<string, string | null>(all.filter((f) => folderOf(f) === folder).map((f) => [f, null]));
  for (const file of via.keys()) {
    if (file.endsWith('.tsx') || folderOf(file) === 'src/render') {
      const way: string[] = [];
      for (let at: string | null | undefined = file; at; at = via.get(at)) way.unshift(relative(root, at));
      breaches.push(`${folder} loads a page's module: ${way.join(' > ')}`);
      break;
    }
    for (const to of graph.get(file) ?? []) if (!via.has(to)) via.set(to, file);
  }
}
for (const b of breaches) console.log(b);
console.log(breaches.length ? `${breaches.length} import(s) against the layers` : 'layers respected');
if (groups.length || breaches.length) process.exitCode = 1;
