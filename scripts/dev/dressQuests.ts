// Draws the ten quests' looks (src/content/quests/looks.ts) with the Deep Vaults' own step, and writes them
// down: from there on they are content, changed by hand or drawn again.
// Usage: npx tsx scripts/dev/dressQuests.ts [quest=draw ...]   (all of them, or those named, with another draw)
// A quest drawn again has another board: bump QUEST_GEN (src/content/quests/index.ts).

import { readFileSync, writeFileSync } from 'node:fs';
import { dress } from '../../src/content/delve/looks';
import type { Dress } from '../../src/content/quests/dressing';
import { LOOKS } from '../../src/content/quests/looks';
import { ECHOES } from '../../src/content/world/echoes';
import { DIR_OF } from '../../src/engine/board';
import { validateQuest } from '../../src/engine/validate';
import { DX, DY, type QuestDef, type Theme } from '../../src/engine/types';
import { rng } from '../../src/lib/math';

const FILE = new URL('../../src/content/quests/looks.ts', import.meta.url);
/** Different models a quest may load (a phone's graphics memory: about 2 MB each). */
const MOST = 50;

const IDS = ['ashgate', 'lanterns', 'bellfield', 'cartographer', 'galleries', 'cinders', 'sunken', 'archive', 'fallinghall', 'throne'];
const asked = new Map(process.argv.slice(2).map((a) => a.split('=')).map(([id, n]) => [id, Number(n ?? 1)]));
/** Rooms that are open ground: dressed for the setting alone, not as the halls and crypts their floors are. */
const OPEN: Record<string, { rooms: string; as: string }> = { bellfield: { rooms: 'ACEF', as: 'graveyard' }, galleries: { rooms: 'ABCD', as: 'cavern' } };

/** Every tile that something the company did in the vale may put to use (content/world/echoes.ts): kept clear. */
const held = (id: string): Array<[number, number]> =>
  ECHOES.filter((e) => e.quest === id).flatMap(({ change: c }) => [
    ...[...(c.chests ?? []), ...(c.furniture ?? []), ...(c.pieces ?? []), ...(c.traders ?? []), ...(c.trigger?.spawn ?? [])].map((o): [number, number] => [o.x, o.y]),
    ...(c.doors ?? []).map((d): [number, number] => [d.x + DX[DIR_OF[d.d]], d.y + DY[DIR_OF[d.d]]]),
  ]);

const byNumber = (list: ReadonlyArray<{ look?: string }>) => Object.fromEntries(list.flatMap((o, i) => (o.look ? [[i, o.look]] : [])));

const all: Record<string, Dress> = {};
for (const [order, id] of IDS.entries()) {
  if (asked.size && !asked.has(id)) {
    all[id] = LOOKS[id];
    continue;
  }
  const module = (await import(`../../src/content/quests/${id}`)) as Record<string, QuestDef>;
  const written = module[id.toUpperCase()];
  const open = OPEN[id];
  const q: QuestDef = {
    ...written,
    themes: Object.fromEntries(Object.entries(written.themes).map(([ch, th]) => [ch, open?.rooms.includes(ch) ? (open.as as Theme) : th])),
    triggers: [...(written.triggers ?? []), { id: 'held', when: { kind: 'round', n: 99 }, spawn: held(id).filter(([x, y]) => (written.map[y][x] ?? '#') !== '#').map(([x, y]) => ({ type: 'skeleton', x, y })) }],
  };
  const out = dress(q, rng((asked.get(id) ?? 1) * 7919 + order), { most: MOST, keep: true });
  const errs = validateQuest(out);
  if (errs.length) throw new Error(`${id}: ${errs.join('; ')}`);
  const n = q.furniture.length;
  all[id] = { furniture: byNumber(out.furniture.slice(0, n)), doors: byNumber(out.doors), traps: byNumber(out.traps), more: out.furniture.slice(n), decor: out.decor ?? [] };
}

const js = (v: unknown) => JSON.stringify(v).replace(/"(\w+)":/g, ' $1: ').replace(/"/g, "'").replace(/,(?=\S)/g, ', ').replace(/, {2}/g, ', ').replace(/([^{])}/g, '$1 }');
const list = (rows: object[]) => (rows.length ? `[\n${rows.map((r) => `      ${js(r)},\n`).join('')}    ]` : '[]');
const text = Object.entries(all).map(([id, d]) => `  ${id}: {
    furniture: ${js(d.furniture)},
    doors: ${js(d.doors)},
    traps: ${js(d.traps)},
    more: ${list(d.more)},
    decor: ${list(d.decor)},
  },`);
const head = readFileSync(FILE, 'utf8').split('export const LOOKS')[0];
writeFileSync(FILE, `${head}export const LOOKS: Record<string, Dress> = {\n${text.join('\n')}\n};\n`);
