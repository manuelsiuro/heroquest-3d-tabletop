// Side quests on delve floors (numbers in content/sidequests.ts; content/delve/sidequests.ts places
// them). Every rule here runs only when the state has `sidequests`, which a written quest never
// has, so the written quests play exactly as before.
// - rescue: the prisoner is the quest's companion: freed and led like one (reducer); safe once next
//   to the stair (the stair up on the last floor); foes next to them strike them when no hero is
//   next to that foe; slain, the side quest fails.
// - relic: done when the floor is left (won) with a living hero carrying it.
// - champion: done when it is slain for good; its reward drops where it fell.
// - braziers: each one lit is progress; the last raises the vault's portcullis (its chest is the treasure).
// A floor left with a side quest still open fails it. A reward is a pile of loot, gathered at once
// by the hero who earned it.

import { XP } from '../content/growth';
import { gainXp } from './growth';
import { SIDEQUEST, SIDEQUEST_XP } from '../content/sidequests';
import { cheb } from './board';
import { monsterActor } from './ctx';
import type { Ctx } from './ctx';
import { countBlocks, countHits, rollRunes } from './dice';
import { gatherAt, placeLoot } from './loot';
import { activeHero, monsterAttackBonus, onBoard, touching } from './queries';
import { applyElite } from './spawn';
import type { GameState, HeroClass, HeroState, MonsterState, QuestDef, SidequestDef, SidequestState } from './types';
import { updateVision } from './world';

/** The floor's side quests as it starts: all open, the prisoner at full Body, each champion with its trait. */
export function initSidequests(s: GameState, q: QuestDef) {
  if (!q.sidequests?.length) return;
  s.sidequests = q.sidequests.map((sq) => ({ id: sq.id, status: 'open', ...(sq.kind === 'rescue' ? { body: SIDEQUEST.prisonerBody } : {}) }));
  for (const sq of q.sidequests) {
    const m = sq.kind === 'champion' && sq.trait ? s.monsters.find((mm) => mm.id === sq.target) : undefined;
    if (m) applyElite(m, sq.trait!);
  }
}

/** The open side quests of one kind, each with its definition. */
function open(ctx: Ctx, kind: SidequestDef['kind']): Array<[SidequestState, SidequestDef]> {
  const out: Array<[SidequestState, SidequestDef]> = [];
  for (const st of ctx.s.sidequests ?? []) {
    const def = ctx.q.sidequests?.find((d) => d.id === st.id);
    if (st.status === 'open' && def?.kind === kind) out.push([st, def]);
  }
  return out;
}

/** The tile the prisoner must reach: the stair down, or on the last floor the stair the company came by. */
const stairOf = (q: QuestDef): [number, number] => q.exit ?? q.start[0];

/**
 * Where a side quest is now: the prisoner (or, once safe, the stair), the relic (its chest, the
 * hero carrying it, where it was dropped), the champion, the vault's chest.
 */
export function sidequestSpot(s: GameState, q: QuestDef, def: SidequestDef): [number, number] {
  if (def.kind === 'rescue') {
    const c = s.companion;
    return c && !c.escaped ? [c.x, c.y] : stairOf(q);
  }
  if (def.kind === 'relic') {
    const carrier = s.heroes.find((h) => h.alive && !h.escaped && h.relic === def.relic);
    if (carrier) return [carrier.x, carrier.y];
    const drop = s.dropped.find((d) => d.relic === def.relic);
    if (drop) return [drop.x, drop.y];
  }
  if (def.kind === 'champion') {
    const m = s.monsters.find((mm) => mm.id === def.target);
    if (m) return [m.x, m.y];
  }
  return [def.x, def.y];
}

/** The living hero nearest to (x, y), or undefined. */
function nearestHero(s: GameState, x: number, y: number): HeroState | undefined {
  const living = s.heroes.filter((h) => h.alive);
  const d = (h: HeroState) => Math.abs(h.x - x) + Math.abs(h.y - y);
  return living.length ? living.reduce((a, c) => (d(c) < d(a) ? c : a)) : undefined;
}

/**
 * Ends a side quest. Done: its reward lies on `at` (default: the hero's tile) and `hero` gathers
 * it at once when it is there; the event carries the experience it is worth.
 */
function settle(ctx: Ctx, st: SidequestState, def: SidequestDef, status: 'done' | 'failed', hero?: HeroState, at?: { x: number; y: number }) {
  st.status = status;
  const xp = status === 'done' ? { xp: SIDEQUEST_XP[def.kind] } : {};
  ctx.ev.push({ t: 'sidequest', id: st.id, kind: def.kind, status, ...(hero ? { hero: hero.id } : {}), ...xp });
  // experience (engine/growth.ts): the hero who did it gains it all and the others a share, as for a
  // kill; done by nobody in particular (the relic carried off at the win), every living hero alike
  if (status === 'done') {
    const worth = SIDEQUEST_XP[def.kind];
    if (!hero) gainXp(ctx, 'party', worth, 'sidequest');
    else for (const h of ctx.s.heroes) if (h.alive) gainXp(ctx, h.id, h.id === hero.id ? worth : Math.floor(worth * XP.assist), 'sidequest');
  }
  if (status !== 'done' || (!def.gold && !def.items?.length)) return;
  const spot = at ?? hero;
  if (!spot) return;
  placeLoot(ctx, spot.y * ctx.b.w + spot.x, def.gold, def.items ?? [], `side:${def.id}`);
  if (hero && hero.alive && hero.x === spot.x && hero.y === spot.y) gatherAt(ctx, hero, spot.x, spot.y);
}

/** After a hero's step (the prisoner may have followed): a freed prisoner next to the stair is safe and leaves. */
export function prisonerAtStair(ctx: Ctx) {
  const c = ctx.s.companion;
  if (!c || !c.freed || c.escaped) return;
  const [sx, sy] = stairOf(ctx.q);
  if (cheb(c.x, c.y, sx, sy) > SIDEQUEST.stairReach) return;
  for (const [st, def] of open(ctx, 'rescue')) {
    c.escaped = true;
    ctx.ev.push({ t: 'escape', who: { kind: 'companion' } });
    const leader = c.leader ? ctx.s.heroes.find((h) => h.id === c.leader) : undefined;
    const hero = leader?.alive ? leader : nearestHero(ctx.s, c.x, c.y);
    settle(ctx, st, def, 'done', hero);
  }
}

/** The end of the enemy phase: foes next to the freed prisoner, with no hero next to them, strike the prisoner. */
export function prisonerPeril(ctx: Ctx) {
  const { s, b } = ctx;
  const c = s.companion;
  const [entry] = open(ctx, 'rescue');
  if (!entry || !c || !c.freed || c.escaped) return;
  const [st, def] = entry;
  for (const m of s.monsters) {
    if (!m.alive || !m.aware || m.lurking || !touching(s, b, m.x, m.y, c.x, c.y)) continue;
    if (s.heroes.some((h) => onBoard(h) && touching(s, b, m.x, m.y, h.x, h.y))) continue;
    const atk = rollRunes(s, m.atk + monsterAttackBonus(s));
    const def2 = rollRunes(s, SIDEQUEST.prisonerDef);
    const hits = countHits(atk);
    const blocks = countBlocks(def2, 'hero');
    const damage = Math.max(0, hits - blocks);
    ctx.ev.push({ t: 'attack', from: monsterActor(m.id), to: { kind: 'companion' }, ranged: false, atk, def: def2, hits, blocks, damage });
    st.body = Math.max(0, (st.body ?? SIDEQUEST.prisonerBody) - damage);
    if (st.body > 0) continue;
    prisonerDies(ctx, st, def);
    return;
  }
}

function prisonerDies(ctx: Ctx, st: SidequestState, def: SidequestDef) {
  const c = ctx.s.companion!;
  // gone from the board (the `escaped` flag is what takes a companion off it)
  c.escaped = true;
  c.leader = null;
  st.body = 0;
  ctx.ev.push({ t: 'death', who: { kind: 'companion' } });
  settle(ctx, st, def, 'failed');
}

/** A brazier was lit: progress on every braziers side quest it belongs to; the last one raises the vault. */
export function brazierLit(ctx: Ctx, h: HeroState, id: string) {
  for (const [st, def] of open(ctx, 'braziers')) {
    const list = def.braziers ?? [];
    if (!list.includes(id)) continue;
    const n = list.filter((f) => ctx.s.kindled.includes(f)).length;
    if (n < list.length) {
      ctx.ev.push({ t: 'sidequest', id: st.id, kind: 'braziers', status: 'progress', hero: h.id, n, total: list.length });
      continue;
    }
    openVault(ctx, def);
    settle(ctx, st, def, 'done', h);
  }
}

function openVault(ctx: Ctx, def: SidequestDef) {
  const door = ctx.s.doors.find((d) => d.id === def.vault);
  if (!door || door.open) return;
  door.open = true;
  ctx.ev.push({ t: 'gate', id: door.id, open: true });
  updateVision(ctx);
}

/**
 * A monster is gone for good: a champion's side quest is done, its reward where it fell. Its slayer
 * (`by`, still alive) gains the experience in full and the others a share; felled by nobody in
 * particular (a trap, a falling stone), every living hero alike.
 */
export function championSlain(ctx: Ctx, m: MonsterState, by?: HeroClass) {
  const slayer = by ? ctx.s.heroes.find((h) => h.id === by && h.alive) : undefined;
  for (const [st, def] of open(ctx, 'champion')) if (def.target === m.id) settle(ctx, st, def, 'done', slayer, m);
}

/**
 * The floor is won: a relic carried by a living hero is done, so is a prisoner next to the stair;
 * every other side quest still open fails (the company leaves it behind).
 */
export function closeSidequests(ctx: Ctx) {
  const { s } = ctx;
  prisonerAtStair(ctx);
  for (const [st, def] of open(ctx, 'relic')) {
    const carrier = s.heroes.find((h) => h.alive && h.relic === def.relic);
    settle(ctx, st, def, carrier ? 'done' : 'failed', carrier);
  }
  for (const kind of ['rescue', 'champion', 'braziers'] as const) for (const [st, def] of open(ctx, kind)) settle(ctx, st, def, 'failed');
}

/**
 * Developer tool: ends side quest `id` at once. Done does what the quest asks (the prisoner leaves
 * by the stair, the braziers are lit and the vault opens; the caller slays a champion itself);
 * failed slays the prisoner. Returns an error when there is no such open side quest.
 */
export function devSettleSidequest(ctx: Ctx, id: string, status: 'done' | 'failed'): string | null {
  const st = ctx.s.sidequests?.find((x) => x.id === id);
  const def = ctx.q.sidequests?.find((d) => d.id === id);
  if (!st || !def || st.status !== 'open') return 'no open side quest';
  const h = activeHero(ctx.s);
  const c = ctx.s.companion;
  if (def.kind === 'rescue') {
    if (status === 'failed') {
      if (c && !c.escaped) prisonerDies(ctx, st, def);
      else settle(ctx, st, def, 'failed');
      return null;
    }
    if (c && !c.escaped) {
      c.freed = true;
      c.escaped = true;
      ctx.ev.push({ t: 'escape', who: { kind: 'companion' } });
    }
  }
  if (def.kind === 'braziers' && status === 'done') {
    for (const f of def.braziers ?? []) {
      if (ctx.s.kindled.includes(f)) continue;
      ctx.s.kindled.push(f);
      ctx.ev.push({ t: 'kindle', hero: h.id, id: f });
    }
    openVault(ctx, def);
  }
  if (def.kind === 'relic' && status === 'done' && !ctx.s.heroes.some((x) => x.relic === def.relic) && onBoard(h) && !h.relic) h.relic = def.relic;
  settle(ctx, st, def, status, onBoard(h) ? h : undefined);
  return null;
}
