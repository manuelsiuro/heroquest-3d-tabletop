// Puts the lines that came out well (voice/takes, made by voice/generate.py) in public/voice, with the
// manifest the player reads: `npx tsx voice/pack.ts`. A line whose text has changed since is taken out,
// as is one no longer in the game. `--clear`: nothing shipped (the game then has no voices, nor their setting).
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { voicePath, type VoiceLine, type VoiceManifest } from '../src/game/voice';
import { LINES, type Line } from './lines';

/** A line's entry in voice/takes/book.json, as far as packing goes. */
export interface Take {
  hash: string;
  ok: boolean;
}

/** What to ship: from the new takes, else what is shipped already, while its text is still the game's. */
export function plan(lines: readonly Line[], book: Record<string, Take>, shipped: VoiceManifest) {
  const take: Line[] = [];
  const keep: Line[] = [];
  const without: Line[] = [];
  for (const l of lines) {
    const b = book[`${l.lang}/${l.key}`];
    if (b?.ok && b.hash === l.hash) take.push(l);
    else if (shipped[l.lang]?.[l.key]?.[0] === l.hash) keep.push(l);
    else without.push(l);
  }
  return { take, keep, without };
}

function pack(clear: boolean) {
  const pub = 'public';
  const list = join(pub, 'voice/manifest.json');
  const read = <T>(f: string, none: T): T => (existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as T) : none);
  const old = read<VoiceManifest>(list, {});
  const book = Object.fromEntries(Object.entries(read<Record<string, Take>>('voice/takes/book.json', {})).filter(([id]) => existsSync(`voice/takes/lines/${id}.ogg`)));
  const { take, keep, without } = clear ? { take: [], keep: [], without: [] } : plan(LINES, book, old);
  const out: VoiceManifest = { en: {}, fr: {} };
  for (const l of [...take, ...keep].sort((a, b) => (a.key < b.key ? -1 : 1))) {
    const file = join(pub, voicePath(l.lang, l.key));
    mkdirSync(dirname(file), { recursive: true });
    if (take.includes(l)) copyFileSync(`voice/takes/lines/${l.lang}/${l.key}.ogg`, file);
    const line: VoiceLine = [l.hash, createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 8)];
    out[l.lang][l.key] = line;
  }
  let bytes = 0;
  for (const lang of Object.keys(out)) {
    const dir = join(pub, 'voice', lang);
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir)) {
      if (f.replace(/\.ogg$/, '') in out[lang]) bytes += statSync(join(dir, f)).size;
      else rmSync(join(dir, f));
    }
    if (!readdirSync(dir).length) rmSync(dir, { recursive: true });
  }
  writeFileSync(list, JSON.stringify(out) + '\n');
  console.log(`${take.length} lines from the takes, ${keep.length} kept, ${(bytes / 1e6).toFixed(1)} MB in public/voice`);
  if (without.length) console.log([`${without.length} lines have no voice yet:`, ...without.slice(0, 20).map((l) => `  ${l.lang}/${l.key}`), ...(without.length > 20 ? ['  …'] : [])].join('\n'));
}

if (process.argv[1]?.endsWith('pack.ts')) pack(process.argv.includes('--clear'));
