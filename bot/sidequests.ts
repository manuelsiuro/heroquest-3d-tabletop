// What a delve floor's side quests ask of the bot's company, whether it is fit for them, and what is left
// alone until they are done (the stair, the last floor's warden).

import { boardOfState, dreadLevel, onBoard, questOf } from '../src/engine/queries';
import { DX, DY, type GameState, type HeroState, type MonsterState, type SidequestDef, type SidequestState } from '../src/engine/types';

/** The party goes after side quests anywhere only while it has this share of its Body left (the fallen's lost)... */
const SIDE_HURT = 0.5;
/**
 * ...and the Ash Tide has not reached this level (engine/tide.ts); else only those cheap on the way
 * (TIDE_DETOUR) until it falls back below the level under it (it rises a little every round:
 * without the margin the party would turn back and forth between the side quest and the stair).
 */
const SIDE_TIDE = 3;
/** A hero with this share of their Body or less goes after none themselves: they stay with a fitter ally. */
const SIDE_WEAK = 1 / 3;

/** The floor's open side quests, each with its definition (on a written quest, only a puzzle's). */
export function openSidequests(s: GameState): Array<[SidequestState, SidequestDef]> {
  const defs = questOf(s).sidequests ?? [];
  const out: Array<[SidequestState, SidequestDef]> = [];
  for (const st of s.sidequests ?? []) {
    const def = defs.find((d) => d.id === st.id);
    if (st.status === 'open' && def) out.push([st, def]);
  }
  return out;
}

/** The vault a braziers side quest opened, its chest not looted yet (a treasure still to fetch). */
export function vaultChest(s: GameState) {
  for (const def of questOf(s).sidequests ?? []) {
    if (def.kind !== 'braziers' || !s.doors.find((d) => d.id === def.vault)?.open) continue;
    const c = s.chests.find((cc) => cc.x === def.x && cc.y === def.y && !cc.opened);
    if (c) return c;
  }
  return undefined;
}

/**
 * The exit tile (its index) the bot must not step on while a side quest is still open on a floor
 * left by its exit (stepping there leaves the floor at once and fails them), or -1: always -1 on a
 * written quest, which has none.
 */
export function heldExit(s: GameState): number {
  const q = questOf(s);
  if (!s.sidequests || q.objective.kind !== 'escape' || !q.exit) return -1;
  if (!openSidequests(s).length && !vaultChest(s)) return -1;
  return q.exit[1] * boardOfState(s).w + q.exit[0];
}

/** The party is fit for side quests: `share` of its Body left (a fallen hero's counts as lost). */
export function sideFit(s: GameState, share = SIDE_HURT): boolean {
  const company = s.heroes.filter((x) => !x.escaped);
  const body = company.reduce((n, x) => n + (onBoard(x) ? x.body : 0), 0);
  const max = company.reduce((n, x) => n + x.maxBody, 0);
  return body > 0 && body >= max * share;
}

/** Whether the tide is (still) too high for side quests, given what it was. */
export function tideHighNow(s: GameState, was: boolean): boolean {
  const level = dreadLevel(s);
  return level >= SIDE_TIDE || (was && level >= SIDE_TIDE - 1);
}

/** A hero too hurt to go after a side quest themselves. */
export const weak = (h: HeroState) => h.body <= 2 || h.body <= h.maxBody * SIDE_WEAK;

/** The secret door shutting the room of tile (x, y) and the tile outside it, where a search finds it. */
function secretInto(s: GameState, x: number, y: number): [number, number] | null {
  const b = boardOfState(s);
  const room = b.region[y * b.w + x];
  for (const d of s.doors) {
    if (!d.secret || d.found || d.rune) continue;
    const ox = d.x + DX[d.d];
    const oy = d.y + DY[d.d];
    if (b.region[d.y * b.w + d.x] === room) return [ox, oy];
    if (b.region[oy * b.w + ox] === room) return [d.x, d.y];
  }
  return null;
}

/**
 * The last floor's warden, while it is left alone: side quests still to do (a relic carried only
 * waits for the end) and the company fit. Slain, it ends the floor, failing them; its room is
 * walked round (`search`: seen, it wakes and hunts the company).
 */
export function heldWarden(s: GameState): MonsterState | undefined {
  const o = questOf(s).objective;
  if (!s.sidequests || o.kind !== 'slay' || s.collapse || !sideFit(s)) return undefined;
  const todo = openSidequests(s).some(([, d]) => d.kind !== 'relic' || !s.heroes.some((x) => onBoard(x) && x.relic === d.relic));
  return todo ? s.monsters.find((m) => m.id === o.target && m.alive) : undefined;
}

/** A hero carrying an open side quest's relic on the last floor: kept out of the warden's reach once it hunts (slain, they drop it). */
export function relicKept(s: GameState, h: HeroState): boolean {
  const o = questOf(s).objective;
  if (!s.sidequests || o.kind !== 'slay' || !h.relic || !openSidequests(s).some(([, d]) => d.relic === h.relic)) return false;
  return Boolean(s.monsters.find((m) => m.id === o.target && m.alive && m.aware)) && s.heroes.some((x) => x !== h && onBoard(x) && !weak(x));
}

/** Where to search for the secret door that shuts the room of side quest `def`'s relic, while it is unfound and the chest shut. */
export function relicSearch(s: GameState, def: SidequestDef): [number, number] | null {
  const chest = def.kind === 'relic' && s.chests.find((c) => c.relic === def.relic && !c.opened);
  return chest ? secretInto(s, chest.x, chest.y) : null;
}
