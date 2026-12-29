// The campaign's chapters as the company's deeds in the land have them (content/world/echoes.ts): which of
// those are felt is settled as a game begins and kept in it, so a save goes on with the board it had.

import { ECHOES, type BoardChange, type Echo } from '../content/world/echoes';
import type { Ctx } from './ctx';
import { holds } from './folk';
import type { DoorDef, GameState, QuestDef } from './types';

/** What the company remembers once it came upon one (`echo:<id>`). */
const factOf = (id: string) => `echo:${id}`;

const byId = new Map(ECHOES.map((e) => [e.id, e]));

/** Those felt on a chapter's board for a company that remembers `facts`. */
export const echoIds = (questId: string, facts: readonly string[]): string[] => ECHOES.filter((e) => e.quest === questId && holds(e.when, facts)).map((e) => e.id);

/** What a game begins with: what was met in a chapter before is met anew. */
export const unmet = (facts: readonly string[]): string[] => facts.filter((f) => !f.startsWith('echo:'));

const boards = new WeakMap<QuestDef, Map<string, QuestDef>>();

/** The quest with these on its board (made once, then shared: its board is kept by it). */
export function echoed(q: QuestDef, ids: readonly string[] | undefined): QuestDef {
  if (!ids?.length) return q;
  const made = boards.get(q) ?? new Map<string, QuestDef>();
  boards.set(q, made);
  const key = ids.join();
  let out = made.get(key);
  if (!out) {
    out = ids.reduce((quest, id) => {
      const e = byId.get(id);
      return e?.quest === q.id ? changed(quest, e.change) : quest;
    }, q);
    made.set(key, out);
  }
  return out;
}

function changed(q: QuestDef, c: BoardChange): QuestDef {
  const { dig, trigger, clear } = c;
  const mark = (doors: DoorDef[], ids: string[] | undefined, how: Pick<DoorDef, 'open' | 'known'>) => doors.map((d, i) => (ids?.includes(`d${i + 1}`) ? { ...d, ...how } : d));
  return {
    ...q,
    ...(dig && {
      map: q.map.map((row, y) => {
        const dug = dig.rows[y - dig.y];
        return dug ? row.slice(0, dig.x) + dug + row.slice(dig.x + dug.length) : row;
      }),
      themes: { ...q.themes, [dig.rows[0][0]]: dig.theme },
    }),
    doors: [...mark(mark(q.doors, c.open, { open: true }), c.known, { known: true }), ...(c.doors ?? [])],
    chests: [...q.chests, ...(c.chests ?? [])],
    furniture: [...q.furniture, ...(c.furniture ?? [])],
    ...(c.pieces && { pieces: [...(q.pieces ?? []), ...c.pieces] }),
    ...(c.traders && { traders: [...(q.traders ?? []), ...c.traders] }),
    ...(c.sidequests && { sidequests: [...(q.sidequests ?? []), ...c.sidequests] }),
    ...(trigger && { triggers: q.triggers?.map((t) => (t.id === trigger.id ? trigger : t)) }),
    ...(clear && { terrain: q.terrain?.filter((t) => !clear.some(([x, y]) => t.x === x && t.y === y)) }),
  };
}

/** Those on this game's board. */
const felt = (s: GameState): Echo[] => (s.echoes ?? []).flatMap((id) => byId.get(id) ?? []);

function meet(ctx: Ctx, e: Echo) {
  ctx.s.facts = [...(ctx.s.facts ?? []), factOf(e.id)];
  ctx.ev.push({ t: 'echo', id: e.id });
}
const isMet = (s: GameState, e: Echo) => s.facts?.includes(factOf(e.id)) ?? false;

/** Tells of those the company has come to see. */
export function meetSeen(ctx: Ctx) {
  const { s, b } = ctx;
  for (const e of felt(s)) {
    if (!isMet(s, e) && e.signs?.some(([x, y]) => s.explored[y * b.w + x] === 1)) meet(ctx, e);
  }
}

/** Tells of the one that changed this trigger, as it fires. */
export function meetTrigger(ctx: Ctx, trigger: string) {
  for (const e of felt(ctx.s)) if (!e.signs && e.change.trigger?.id === trigger && !isMet(ctx.s, e)) meet(ctx, e);
}

/** The company's deeds felt in this game (its puzzles are nobody's doing), and which of them it came upon. */
export const deedsFelt = (s: GameState): Array<{ echo: Echo; met: boolean }> => felt(s).filter((e) => e.when).map((echo) => ({ echo, met: isMet(s, echo) }));

export const echoById = (id: string): Echo | undefined => byId.get(id);

/** What a chapter won gives the land to remember: the deeds it came upon, for the logbook. */
export const echoesMet = (s: GameState): string[] => deedsFelt(s).flatMap(({ echo, met }) => (met ? [factOf(echo.id)] : []));
