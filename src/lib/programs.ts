// The programs that host a table of several (scripts/program.ts), and where players fetch them.

/** Each system's, as its archive is named. */
export const PROGRAMS = ['windows-x64', 'mac-arm64', 'mac-x64', 'linux-x64'] as const;
export type Program = (typeof PROGRAMS)[number];

/** On GitHub Pages a site lies beside the releases of its own repository; anywhere else nothing is known of them. */
export function programUrl(program: Program, { hostname, pathname }: Pick<Location, 'hostname' | 'pathname'>): string | null {
  const [, owner] = /^([a-z0-9-]+)\.github\.io$/i.exec(hostname) ?? [];
  const project = pathname.split('/')[1];
  return owner && project ? `https://github.com/${owner}/${project}/releases/latest/download/ashen-vaults-${program}.zip` : null;
}

/** Those for this computer, by what its browser says of itself; none on a phone. (No browser tells a Mac's chip.) */
export function programsFor(agent: string, touches: number): Program[] {
  if (/Android|iPhone|iPad|Mobile/i.test(agent) || (/Mac/.test(agent) && touches > 1)) return [];
  if (/Windows/.test(agent)) return ['windows-x64'];
  if (/Mac/.test(agent)) return ['mac-arm64', 'mac-x64'];
  return /Linux|X11/.test(agent) ? ['linux-x64'] : [];
}
