// The program that hosts a table, for players who have no Node.js: `npm run program` (tsx scripts/program.ts
// [mac-arm64 mac-x64 windows-x64 linux-x64] [--zip]; without a system, this computer's own). Needs `npm run build` first.
//
// It is Node.js itself with server/main.ts inside, made by `node --build-sea`, and the built game in a
// folder beside it. Any system's can be made on any other, but a Mac's must be signed on a Mac. The
// Node.js it is made of comes from nodejs.org, checked against the sums published there.
//
//   program/<system>/Ashen Vaults/      the folder a player gets
//   program/ashen-vaults-<system>.zip   the same, packed

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { PROGRAMS, type Program } from '../src/lib/programs';

/** The Node.js inside, a long-term version. */
const NODE = '26.15.1';
const FOLDER = 'Ashen Vaults';

interface System {
  /** What to fetch from nodejs.org, and where the program is in it. */
  file: string;
  node: string;
  /** What the players start. */
  start: string;
}
const tar = (name: string): Pick<System, 'file' | 'node'> => ({ file: `node-v${NODE}-${name}.tar.gz`, node: `node-v${NODE}-${name}/bin/node` });
const SYSTEMS: Record<Program, System> = {
  'mac-arm64': { ...tar('darwin-arm64'), start: 'Ashen Vaults' },
  'mac-x64': { ...tar('darwin-x64'), start: 'Ashen Vaults' },
  'windows-x64': { file: 'win-x64/node.exe', node: 'node.exe', start: 'Ashen Vaults.exe' },
  'linux-x64': { ...tar('linux-x64'), start: 'ashen-vaults' },
};
const NAMES: Partial<Record<NodeJS.Platform, string>> = { darwin: 'mac', win32: 'windows', linux: 'linux' };
const HERE = `${NAMES[process.platform]}-${process.arch}` as Program;

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const out = join(root, 'program');
const store = join(root, 'node_modules', '.cache', 'ashen-node', NODE);
const run = (command: string, args: string[], cwd = root) => execFileSync(command, args, { cwd, stdio: ['ignore', 'ignore', 'inherit'] });

const from = `https://nodejs.org/dist/v${NODE}/`;
async function fetched(file: string): Promise<Buffer> {
  const res = await fetch(from + file);
  if (!res.ok) throw new Error(`${from}${file}: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

/** A system's Node.js, fetched once. */
async function nodeFor(system: Program): Promise<string> {
  const { file, node } = SYSTEMS[system];
  const dir = join(store, system);
  const there = join(dir, node);
  if (existsSync(there)) return there;
  console.log(`fetching Node.js ${NODE} for ${system}`);
  const [bytes, sums] = await Promise.all([fetched(file), fetched('SHASUMS256.txt')]);
  const sum = createHash('sha256').update(bytes).digest('hex');
  if (!sums.toString('utf8').split('\n').includes(`${sum}  ${file}`)) throw new Error(`${file} is not what nodejs.org says it is`);
  mkdirSync(dir, { recursive: true });
  if (!file.endsWith('.tar.gz')) writeFileSync(there, bytes);
  else {
    writeFileSync(join(dir, 'node.tar.gz'), bytes);
    run('tar', ['-xzf', 'node.tar.gz', node], dir);
    rmSync(join(dir, 'node.tar.gz'));
  }
  return there;
}

/** The host in a single file, with all it imports. */
async function bundle(): Promise<string> {
  const dir = join(out, 'host');
  const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string };
  await build({
    root,
    configFile: false,
    logLevel: 'warn',
    publicDir: false,
    define: { __APP_VERSION__: JSON.stringify(version), __CATALOGUE_FILES__: '{}', __OFFLINE_MB__: '0' },
    ssr: { noExternal: true, target: 'node' },
    build: { ssr: 'server/main.ts', outDir: dir, emptyOutDir: true, target: 'node26', minify: false, rolldownOptions: { output: { format: 'cjs', entryFileNames: 'main.cjs', codeSplitting: false } } },
  });
  return join(dir, 'main.cjs');
}

const read = (system: Program): string => {
  const { start } = SYSTEMS[system];
  const mac = system.startsWith('mac');
  const windows = system.startsWith('windows');
  const en = mac
    ? `1. Double-click "${start}". The first time, the Mac says that it cannot check the program.\n   Open System Settings > Privacy & Security, scroll down, and choose "Open Anyway".\n2. A small window opens, then the host's page in your browser.`
    : windows
      ? `1. Take the whole folder out of the archive (right-click > Extract All).\n2. Double-click "${start}". The first time, Windows may show a blue window:\n   choose "More info", then "Run anyway".\n3. If Windows asks about the network, allow private networks.\n   A small window opens, then the host's page in your browser.
4. Windows may fall asleep if nobody touches this computer, and the table with it:
   Settings > System > Power, sleep: Never, while you play.`
      : `1. Start "${start}" (from a terminal: ./${start}).\n2. The host's page opens in your browser.`;
  const fr = mac
    ? `1. Double-clique sur « ${start} ». La première fois, le Mac dit qu'il ne peut pas vérifier\n   le programme. Ouvre Réglages Système > Confidentialité et sécurité, descends, puis choisis\n   « Ouvrir quand même ».\n2. Une petite fenêtre s'ouvre, puis la page de l'hôte dans ton navigateur.`
    : windows
      ? `1. Sors tout le dossier de l'archive (clic droit > Extraire tout).\n2. Double-clique sur « ${start} ». La première fois, Windows peut montrer une fenêtre bleue :\n   choisis « Informations complémentaires », puis « Exécuter quand même ».\n3. Si Windows pose une question sur le réseau, autorise les réseaux privés.\n   Une petite fenêtre s'ouvre, puis la page de l'hôte dans ton navigateur.
4. Windows peut se mettre en veille si personne ne touche cet ordinateur, et la table avec lui :
   Paramètres > Système > Alimentation, veille : Jamais, le temps de jouer.`
      : `1. Lance « ${start} » (dans un terminal : ./${start}).\n2. La page de l'hôte s'ouvre dans ton navigateur.`;
  return `ASHEN VAULTS, FOR 2 TO 4 PLAYERS AT HOME

${en}

The others need nothing: they scan the code on that page, on the same Wi-Fi.
The game plays the heroes nobody takes.
To stop: "Stop the program" at the foot of the page, or close the small window.
Everything is saved on this computer, apart from this folder: a newer version finds it again.

--------------------------------------------------------------------------------

LES CAVEAUX DE CENDRE, DE 2 À 4 JOUEURS À LA MAISON

${fr}

Les autres n'ont besoin de rien : ils scannent le code de cette page, sur le même Wi-Fi.
Le jeu joue les héros que personne ne prend.
Pour arrêter : « Arrêter le programme » en bas de la page, ou ferme la petite fenêtre.
Tout est enregistré sur cet ordinateur, hors de ce dossier : une nouvelle version le retrouve.
`;
};

async function make(system: Program, main: string, zip: boolean) {
  const { start } = SYSTEMS[system];
  const top = join(out, system);
  const dir = join(top, FOLDER);
  rmSync(top, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const config = join(out, 'host', `${system}.json`);
  writeFileSync(config, JSON.stringify({ main, executable: await nodeFor(system), output: join(dir, start), disableExperimentalSEAWarning: true, useCodeCache: false, useSnapshot: false, execArgvExtension: 'none' }));
  run(await nodeFor(HERE), ['--build-sea', config]);
  chmodSync(join(dir, start), 0o755);
  if (system.startsWith('mac')) {
    if (process.platform !== 'darwin') throw new Error('a Mac program can only be signed on a Mac');
    run('codesign', ['--force', '--sign', '-', join(dir, start)]);
  }
  // (the host serves no service worker: server/web.ts)
  cpSync(join(root, 'dist'), join(dir, 'game'), { recursive: true, filter: (f) => !/[\\/]dist[\\/]sw\.js$/.test(f) });
  // (Windows' own editor wants to be told that a text is UTF-8)
  writeFileSync(join(dir, 'READ ME.txt'), `\ufeff${read(system).replace(/\n/g, '\r\n')}`);
  mkdirSync(join(dir, 'licences'));
  writeFileSync(join(dir, 'licences', 'node.txt'), await licence());
  cpSync(join(root, 'node_modules', 'ws', 'LICENSE'), join(dir, 'licences', 'ws.txt'));
  if (!zip) return console.log(join(dir, start));
  const pack = join(out, `ashen-vaults-${system}.zip`);
  rmSync(pack, { force: true });
  if (process.platform === 'win32') run(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), ['-a', '-c', '-f', pack, FOLDER], top);
  else run('zip', ['-q', '-r', '-X', pack, FOLDER], top);
  console.log(pack);
}

let words: Promise<string> | undefined;
const licence = () => (words ??= fetch(`https://raw.githubusercontent.com/nodejs/node/v${NODE}/LICENSE`).then(async (res) => {
  if (!res.ok) throw new Error(`the licence of Node.js: ${res.status}`);
  return res.text();
}));

const asked = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const systems = PROGRAMS.filter((p) => (asked.length ? asked.includes(p) : p === HERE));
if (systems.length < Math.max(1, asked.length)) throw new Error(`not among ${PROGRAMS.join(', ')}: ${asked.length ? asked.join(' ') : HERE}`);
if (!existsSync(join(root, 'dist', 'index.html'))) throw new Error('The game is not built: run "npm run build" first.');
const main = await bundle();
for (const system of systems) await make(system, main, process.argv.includes('--zip'));
