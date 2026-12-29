// The program a player starts to have the others join. From the sources: `npm run lan` (tsx server/main.ts
// [--port=5320] [--data=folder] [--game=dist] [--open]); as a program of its own (scripts/program.ts), a
// double click: the game lies in the folder `game` beside it, and its page opens by itself (but with --no-open).

import { appendFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { isSea } from 'node:sea';
import { fileURLToPath } from 'node:url';
import { alone } from './alone';
import { openPage, stayAwake } from './desktop';
import { forget } from './files';
import { startHost, type Host } from './host';

const option = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const program = isSea();
const opens = process.argv.includes('--open') || (program && !process.argv.includes('--no-open'));

const EN = {
  open: 'Ashen Vaults: the table is ready.',
  here: 'On this computer: ',
  others: 'On the others:    ',
  saves: 'Saves:            ',
  stop: 'Leave this window open while you play. To stop, close it.',
  again: 'Ashen Vaults is already running on this computer. Its page:',
  noGame: 'The game is not in this folder. Take the whole folder out of the archive first, then start the program again:',
  failed: 'Ashen Vaults could not start:',
  enter: 'Press Enter to close this window.',
};
const FR: typeof EN = {
  open: 'Les Caveaux de Cendre : la table est prête.',
  here: 'Sur cet ordinateur : ',
  others: 'Sur les autres :     ',
  saves: 'Sauvegardes :        ',
  stop: 'Laisse cette fenêtre ouverte pendant la partie. Pour arrêter, ferme-la.',
  again: 'Les Caveaux de Cendre tournent déjà sur cet ordinateur. Leur page :',
  noGame: 'Le jeu n’est pas dans ce dossier. Sors d’abord tout le dossier de l’archive, puis relance le programme :',
  failed: 'Les Caveaux de Cendre n’ont pas pu démarrer :',
  enter: 'Appuie sur Entrée pour fermer cette fenêtre.',
};
const say = Intl.DateTimeFormat().resolvedOptions().locale.startsWith('fr') ? FR : EN;

/** Where this computer keeps what programs save for their user. */
function ownFolder(): string {
  const home = homedir();
  if (process.platform === 'darwin') return join(home, 'Library', 'Application Support', 'Ashen Vaults');
  if (process.platform === 'win32') return join(process.env.APPDATA ?? join(home, 'AppData', 'Roaming'), 'Ashen Vaults');
  return join(process.env.XDG_DATA_HOME ?? join(home, '.local', 'share'), 'ashen-vaults');
}

const MOST_LOG = 1_000_000;

async function main() {
  const game = resolve(option('game') ?? (program ? join(dirname(process.execPath), 'game') : fileURLToPath(new URL('../dist', import.meta.url))));
  if (!existsSync(join(game, 'index.html'))) throw new Error(program ? `${say.noGame}\n${game}` : `The game is not in ${game}: run "npm run build" first.`);
  const data = resolve(option('data') ?? ownFolder());
  mkdirSync(data, { recursive: true });
  const log = join(data, 'host.log');
  if (existsSync(log) && statSync(log).size > MOST_LOG) forget(log);
  const tell = (line: string) => {
    const words = `${new Date().toISOString()} ${line}`;
    console.error(words);
    try {
      appendFileSync(log, `${words}\n`);
    } catch {
      // (a full disk is told where it matters: an order that cannot be saved)
    }
  };

  const place = await alone(data);
  if (place.running) {
    const url = `http://localhost:${place.running}/`;
    console.log(`${say.again}\n\n  ${url}\n`);
    if (opens) openPage(url);
    return;
  }

  let host: Host | null = null;
  let over = false;
  const stop = async () => {
    if (over) return;
    over = true;
    await host?.close();
    place.release();
    process.exit(0);
  };
  /** The usual port, or the next free one. */
  const start = async (port: number, tries = 10): Promise<Host> => {
    try {
      return await startHost({ game, data, port, tell, reopen: true, onQuit: () => void stop() });
    } catch (e) {
      // (EACCES: Windows keeps some ports for itself)
      if (!['EADDRINUSE', 'EACCES'].includes((e as NodeJS.ErrnoException).code ?? '') || tries <= 0 || option('port')) throw e;
      return start(port + 1, tries - 1);
    }
  };
  try {
    host = await start(Number(option('port') ?? 5320));
    place.at(host.port);
  } catch (e) {
    place.release();
    throw e;
  }
  // (SIGHUP: the window it runs in is closed)
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(s, () => void stop());
  process.on('uncaughtExceptionMonitor', (e) => tell(`stopped by: ${e.stack ?? e.message}`));

  const url = `http://localhost:${host.port}/`;
  // (a terminal shows how it started the program: the players need not read that)
  if (program && process.stdout.isTTY) console.clear();
  console.log(`${say.open}\n\n  ${say.here} ${url}`);
  for (const a of host.addresses) console.log(`  ${say.others} http://${a}:${host.port}/?join=${host.code}`);
  console.log(`  ${say.saves} ${data}\n\n  ${say.stop}`);
  stayAwake();
  if (opens) openPage(url);
}

main().catch((e: unknown) => {
  console.error(program ? `${say.failed}\n\n${e instanceof Error ? e.message : String(e)}` : e);
  process.exitCode = 1;
  // (a window that closes at once tells nobody why)
  if (!program || !process.stdin.isTTY) return process.exit();
  console.log(`\n${say.enter}`);
  process.stdin.once('data', () => process.exit());
});
