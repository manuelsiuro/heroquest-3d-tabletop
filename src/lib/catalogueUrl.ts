// Where a catalogue file is loaded from (public/bestiary, public/relics, public/scenery). In a build its address
// carries a hash of its content (vite-sw.ts catalogueFiles), so a rebuilt file replaces the one
// the service worker kept.

declare const __CATALOGUE_FILES__: Record<string, string>;
declare const __OFFLINE_MB__: number;

const FILES: Record<string, string> = typeof __CATALOGUE_FILES__ === 'undefined' ? {} : __CATALOGUE_FILES__;

/** `path`: the file under public/, such as `relics/oathblade.webp`. */
export const catalogueUrl = (path: string): string => `${import.meta.env.BASE_URL}${path}${FILES[path] ? `?v=${FILES[path]}` : ''}`;

/** What the offline pack weighs (these files, the figures and the music), in megabytes. */
export const OFFLINE_MB: number = typeof __OFFLINE_MB__ === 'undefined' ? 0 : __OFFLINE_MB__;
