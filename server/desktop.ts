// What the program asks of the computer it runs on.

import { spawn } from 'node:child_process';

/** Starts something and thinks no more of it. */
function launch(command: string, args: string[]) {
  // (never `windowsHide`: the browser would open hidden too)
  const child = spawn(command, args, { detached: true, stdio: 'ignore' });
  // (not on this computer: the address is on the screen all the same)
  child.on('error', () => {});
  child.unref();
}

/** Opens a page in the usual browser. */
export function openPage(url: string): void {
  if (process.platform === 'darwin') launch('open', [url]);
  else if (process.platform === 'win32') launch('rundll32', ['url.dll,FileProtocolHandler', url]);
  else launch('xdg-open', [url]);
}

/** A computer that falls asleep takes everybody's table with it: not while this program runs. (On Windows the READ ME says what to set.) */
export function stayAwake(): void {
  const pid = String(process.pid);
  if (process.platform === 'darwin') launch('caffeinate', ['-i', '-w', pid]);
  if (process.platform === 'linux') launch('systemd-inhibit', ['--what=idle:sleep', '--who=Ashen Vaults', '--why=A table is open', 'tail', `--pid=${pid}`, '-f', '/dev/null']);
}
