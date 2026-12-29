// The program a player starts to have the others join: `npm run lan` (tsx server/main.ts [--port=5320] [--data=folder] [--game=dist]).

import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHost } from './host';

const option = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);

/** Where this computer keeps what programs save for their user. */
function ownFolder(): string {
  const home = homedir();
  if (process.platform === 'darwin') return join(home, 'Library', 'Application Support', 'Ashen Vaults');
  if (process.platform === 'win32') return join(process.env.APPDATA ?? join(home, 'AppData', 'Roaming'), 'Ashen Vaults');
  return join(process.env.XDG_DATA_HOME ?? join(home, '.local', 'share'), 'ashen-vaults');
}

const game = resolve(option('game') ?? fileURLToPath(new URL('../dist', import.meta.url)));
if (!existsSync(join(game, 'index.html'))) {
  console.error(`The game is not in ${game}: run "npm run build" first.`);
  process.exit(1);
}
const data = resolve(option('data') ?? ownFolder());
const tell = (line: string) => console.error(`${new Date().toISOString()} ${line}`);

/** The usual port, or the next free one. */
async function start(port: number, tries = 10) {
  try {
    return await startHost({ game, data, port, tell });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EADDRINUSE' || tries <= 0 || option('port')) throw e;
    return start(port + 1, tries - 1);
  }
}

const host = await start(Number(option('port') ?? 5320));
console.log(`Ashen Vaults: the table is open.\n\n  On this computer:  http://localhost:${host.port}/`);
for (const a of host.addresses) console.log(`  On the others:     http://${a}:${host.port}/?join=${host.code}`);
console.log(`\n  Saves: ${data}\n  To stop: close this window, or press Ctrl+C.`);
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => void host.close().then(() => process.exit(0)));
