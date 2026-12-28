// The animator's copy of the state against the rules. While a batch of events plays, the animator
// advances a copy of the state before it, event by event, through MIRROR (render/anim/mirror.ts),
// and draws the fog and the monsters in sight from it. Real games are played through the reducer
// (the bot's quests, a few delve floors with side quests, keys, secret doors and webs), and, every
// few steps, single actions tried on the side (searches, pieces, belt items, spells, a lost quest);
// for each step the copy advanced through the table must match the state the step led to in
// everything the copy tracks. A difference is a fog or a sighting wrong mid-animation.
import { isRelic } from '../src/content/finds/legends';
import { FINDS, FIND_IDS } from '../src/content/finds/finds';
import { findTargets } from '../src/engine/finds/targets';
import { describe, expect, it } from 'vitest';
import { CREATURE_IDS } from '../src/content/bestiary/creatures';
import { MONSTERS } from '../src/content/monsters';
import { ASHGATE, BOARDS } from './fixtures/quests';
import { forceSidequests } from '../src/content/delve/sidequests';
import { delveId } from '../src/content/delve/spec';
import { questById } from '../src/content/quests';
import { cloneState } from '../src/engine/clone';
import { pairOf, questBonds } from '../src/engine/bonds';
import { resolveAttack } from '../src/engine/combat';
import { push } from '../src/engine/effects';
import { hold } from '../src/engine/hold';
import * as dev from '../src/engine/devOps';
import { activeHero, attackTargets, bashTargets, beltTargets, boardOfState, disarmable, holyWaterTargets, interactTargets, isFree } from '../src/engine/queries';
import { heroSpells, spellTargets } from '../src/engine/spells';
import { step } from '../src/engine/reducer';
import { createGame } from '../src/engine/state';
import { BELT_ITEMS, type Action, type GameEvent, type GameState, type SidequestKind, type StepResult } from '../src/engine/types';
import { MIRROR, mirrorEvent } from '../src/render/anim/mirror';
import { kitFor, playQuest } from '../bot/bot';
import { sandbox } from './helpers';

/**
 * What the copy tracks: what the fog, the sightings and the handlers read, and what the table
 * writes. Not tracked: monsters' awareness, Body, gear and the rest the animator never reads;
 * `explored` the fog keeps itself (it is compared after a flare only, the one event that writes it).
 */
const tracked = (s: GameState) => ({
  round: s.round,
  phase: s.phase,
  active: s.active,
  heroes: s.heroes.map((h) => ({ id: h.id, x: h.x, y: h.y, alive: h.alive, escaped: h.escaped, keys: h.keys ?? [], webbed: h.webbed, mind: h.mind })),
  monsters: s.monsters.map((m) => ({ id: m.id, x: m.x, y: m.y, alive: m.alive, lurking: Boolean(m.lurking), ritual: m.ritual })),
  companion: s.companion,
  doors: s.doors.map((d) => ({ id: d.id, open: d.open, found: d.found, broken: d.broken, toughness: d.toughness })),
  keys: s.keys ?? [],
  traps: s.traps.map((t) => ({ id: t.id, found: t.found, spent: t.spent })),
  chests: s.chests.map((c) => ({ id: c.id, opened: c.opened })),
  props: s.props.map((p) => ({ id: p.id, sealed: p.sealed })),
  pieces: s.pieces.map((p) => ({ id: p.id, x: p.x, y: p.y, gone: p.gone, on: p.on, hidden: Boolean(p.hidden) })),
  bones: s.bones,
  terrain: s.terrain,
  cracks: s.cracks,
  masonry: s.masonry,
  vents: s.vents,
  dread: s.dread,
  kindled: s.kindled,
  collapse: s.collapse,
  sidequests: (s.sidequests ?? []).map((q) => q.status),
});

/** Where two values differ, as paths (`.monsters.3.alive: true != false`). */
function differences(a: unknown, b: unknown, path = '', out: string[] = []): string[] {
  if (a === b) return out;
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    if (Array.isArray(a) !== Array.isArray(b) || (Array.isArray(a) && a.length !== (b as unknown[]).length)) out.push(`${path}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`);
    else for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) differences((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${path}.${k}`, out);
  } else out.push(`${path}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`);
  return out;
}

const exercised = new Map<GameEvent['t'], number>();
let checked = 0;

/** The copy of `prev` advanced through the table by the step's events, against the state it led to: the differences found. */
function check(where: string, prev: GameState, r: StepResult): string[] {
  const sh = cloneState(prev);
  for (const e of r.events) {
    mirrorEvent(sh, e, r.state);
    exercised.set(e.t, (exercised.get(e.t) ?? 0) + 1);
  }
  checked++;
  const out = differences(tracked(sh), tracked(r.state));
  if (r.events.some((e) => e.t === 'flare')) differences(sh.explored, r.state.explored, '.explored', out);
  const kinds = [...new Set(r.events.map((e) => e.t))].join(',');
  return out.map((d) => `${where} {${kinds}} ${d}`);
}

/** Actions tried on the side of a game (each from the same state, none played on): the active hero, given one of every belt item, searches, works what is near, uses each item, casts each spell, strikes. */
function sideActions(s: GameState): { from: GameState; act: Action }[] {
  if (s.phase !== 'heroes') return [];
  let from = s;
  for (const item of BELT_ITEMS) from = dev.devStep(from, dev.giveConsumable(s.active, item, 1)).state;
  const h = activeHero(from);
  const w = boardOfState(from).w;
  // a target is an id, or a tile index for what lands on the ground
  const aim = (tg: string) => (/^\d+$/.test(tg) ? { x: +tg % w, y: Math.floor(+tg / w) } : tg === h.id ? {} : { target: tg });
  const acts: Action[] = [{ a: 'searchTraps' }, { a: 'searchTreasure' }];
  for (const trap of disarmable(from, h)) acts.push({ a: 'disarm', trap });
  for (const t of interactTargets(from, h)) acts.push({ a: 'interact', id: t.id });
  for (const id of bashTargets(from, h)) acts.push({ a: 'bash', id });
  for (const item of BELT_ITEMS) {
    const tg = beltTargets(from, h, item)[0];
    if (tg !== undefined) acts.push({ a: 'use', item, ...aim(tg) });
  }
  for (const sp of heroSpells(h)) {
    const tg = spellTargets(from, h, sp.id)[0];
    if (tg !== undefined) acts.push({ a: 'cast', spell: sp.id, ...aim(tg) });
  }
  const foe = attackTargets(from, h)[0];
  if (foe) acts.push({ a: 'attack', target: foe.id });
  const undead = holyWaterTargets(from, h)[0];
  if (undead) acts.push({ a: 'holyWater', target: undead });
  return acts.map((act) => ({ from, act }));
}

/** Plays the quest with the bot, then replays its actions one step at a time, checking each, and the side actions every few steps. */
function playChecked(id: string, seed: number, rounds: number): string[] {
  const party = kitFor(questById(id).order, seed);
  const { actions } = playQuest(id, party, seed, rounds);
  const drift: string[] = [];
  let s = createGame(questById(id), party, seed);
  // the dev drawer's lost quest (no bot loses on purpose)
  drift.push(...check(`${id} lose`, s, dev.devStep(s, dev.loseQuest())));
  actions.forEach((a, n) => {
    if (n % 7 === 0)
      for (const { from, act } of sideActions(s)) {
        const r = step(from, act);
        if (!r.error) drift.push(...check(`${id} step ${n} side ${JSON.stringify(act)}`, from, r));
      }
    const r = step(s, a);
    expect(r.error, `${id} step ${n}`).toBeUndefined();
    drift.push(...check(`${id} step ${n} ${JSON.stringify(a)}`, s, r));
    s = r.state;
  });
  return drift;
}

const away = (i: number, h: { x: number; y: number }, w: number) => Math.abs((i % w) - h.x) + Math.abs(Math.floor(i / w) - h.y);

describe("the animator's copy of the state follows the rules", () => {
  it('in the written quests', () => {
    for (const q of BOARDS) for (const seed of [1, 2]) expect(playChecked(q.id, seed, 60).slice(0, 5)).toEqual([]);
  }, 120_000);

  it('on delve floors with side quests (the prisoner, the relic, the champion, the braziers)', () => {
    const kinds: SidequestKind[] = ['rescue', 'relic', 'champion', 'braziers'];
    let seed = 7101;
    for (const kind of kinds)
      for (const floor of [0, 2]) {
        const id = delveId({ size: 'long', floors: 3, floor, seed: seed++ });
        forceSidequests(id, [kind]);
        expect(playChecked(id, seed, 80).slice(0, 5)).toEqual([]);
      }
  }, 120_000);

  it('deep on big floors (keys, sealed and secret doors, the depths monsters)', () => {
    for (let n = 0; n < 4; n++) expect(playChecked(delveId({ size: 'vast', floors: 4, floor: 3, seed: 300 + n }), n + 1, 80).slice(0, 5)).toEqual([]);
  }, 120_000);

  it('against every catalogue creature (leaps, drags, roots, signature moves)', () => {
    const PER_GAME = 6;
    for (let n = 0; n < CREATURE_IDS.length; n += PER_GAME) {
      let s = sandbox(ASHGATE, n + 1, { quietEvents: true });
      const b = boardOfState(s);
      const h = s.heroes[0];
      const free = [...Array(b.w * b.h).keys()].filter((i) => isFree(s, b, i % b.w, Math.floor(i / b.w))).sort((i, j) => away(i, h, b.w) - away(j, h, b.w));
      CREATURE_IDS.slice(n, n + PER_GAME).forEach((type, k) => {
        const m = s.monsters[k] ?? (s.monsters[k] = { ...cloneState(s).monsters[0], id: `x${k}` });
        const { body, mind, atk, def } = MONSTERS[type];
        Object.assign(m, { type, body, maxBody: body, mind, atk, def, alive: true, aware: true, lurking: false, boss: false, x: free[k * 3] % b.w, y: Math.floor(free[k * 3] / b.w) });
      });
      for (const o of s.heroes) Object.assign(o, { body: 60, maxBody: 60, gold: 90, draughts: 3 });
      for (let turn = 0; turn < 60 && s.phase === 'heroes'; turn++) {
        // a blow at whoever is in reach, then the turn ends
        const foe = attackTargets(s, activeHero(s))[0];
        for (const act of [...(foe ? [{ a: 'attack', target: foe.id } as const] : []), { a: 'end' } as const]) {
          const res = step(s, act);
          if (res.error) continue;
          expect(check(`${CREATURE_IDS[n]}… turn ${turn}`, s, res).slice(0, 5)).toEqual([]);
          s = res.state;
          if (s.phase !== 'heroes') break;
        }
      }
    }
  }, 120_000);

  it('with every find gained, used, worn and taken off', () => {
    const id = delveId({ size: 'long', floors: 3, floor: 0, seed: 5 });
    let base = createGame(questById(id), kitFor(questById(id).order), 5);
    base = dev.devStep(base, dev.spawnFoe('sellsword', 'skeleton')).state;
    for (const find of FIND_IDS) {
      const who = base.active;
      const got = dev.devStep(base, dev.giveAnyFind(who, find));
      const drift = check(find, base, got);
      const h = activeHero(got.state);
      const rule = FINDS[find];
      const w = boardOfState(got.state).w;
      const acts: Action[] = [];
      if (rule.kind === 'worn') acts.push({ a: 'shedFind', hero: who, slot: rule.slot }, { a: 'giveFind', hero: who, to: got.state.heroes[1].id, find });
      if (rule.kind === 'use') {
        const tg = findTargets(got.state, h, find)[0];
        if (tg !== undefined) acts.push({ a: 'useFind', find, ...(rule.use.aim === 'tile' ? { x: +tg % w, y: Math.floor(+tg / w) } : { target: tg }) });
      }
      let s = got.state;
      if (isRelic(find)) {
        const r = dev.devStep(s, dev.wakeRelic(who, find));
        drift.push(...check(`${find} wakes`, s, r));
        s = r.state;
      }
      for (const act of acts) {
        const r = step(s, act);
        if (r.error) continue;
        drift.push(...check(`${find} ${act.a}`, s, r));
        s = r.state;
      }
      expect(drift.slice(0, 5)).toEqual([]);
    }
  });

  it('on a boss held twice over', () => {
    const s = sandbox(ASHGATE, 3, { quietEvents: true });
    const m = Object.assign(s.monsters[0], { alive: true, aware: true, boss: true });
    const twice = dev.devStep(s, (ctx) => {
      hold(ctx, ctx.s.monsters[0]);
      hold(ctx, ctx.s.monsters[0]);
    });
    expect(twice.events.map((e) => e.t)).toEqual(['pinned', 'steady']);
    expect(check(`hold ${m.id}`, s, twice)).toEqual([]);
  });

  it('on a foe thrown back', () => {
    const s = sandbox(ASHGATE, 3, { quietEvents: true });
    const [h] = s.heroes;
    const b = boardOfState(s);
    // the hero, the foe beside them and open floor behind it
    const at = [...Array(b.w * b.h).keys()].find((i) => b.region[i] > 0 && [0, 1, 2, 3].every((n) => !s.terrain[i + n] && isFree(s, b, (i % b.w) + n, Math.floor(i / b.w)) && b.region[i + n] === b.region[i]))!;
    const [x, y] = [at % b.w, Math.floor(at / b.w)];
    Object.assign(h, { x, y });
    Object.assign(s.monsters[0], { alive: true, aware: true, x: x + 1, y });
    const thrown = dev.devStep(s, (ctx) => push(ctx, ctx.s.monsters[0], ctx.s.heroes[0], 2));
    expect(thrown.events.map((e) => e.t)).toContain('pushed');
    expect(check('push', s, thrown)).toEqual([]);
  });

  it('when a friend takes the edge off a blow', () => {
    const s = sandbox(ASHGATE, 3, { quietEvents: true });
    const [h, friend] = s.heroes;
    [friend.x, friend.y] = [h.x, h.y];
    s.bonds = questBonds();
    s.bonds.rank[pairOf(h.id, friend.id)] = 3;
    Object.assign(h, { body: 60, maxBody: 60 });
    const foe = s.monsters[0].id;
    s.monsters[0].alive = true;
    const blow = dev.devStep(s, (ctx) => void resolveAttack(ctx, { kind: 'monster', id: foe }, { kind: 'hero', id: h.id }, 30));
    expect(blow.events.map((e) => e.t)).toContain('bond');
    expect(check('bond', s, blow)).toEqual([]);
  });

  it('over most kinds of event', () => {
    // not reached by these games when written (82 of 91 are): pushed (a spell's shove), disarm,
    // lead, pickup, drop, smokeFade, sigil, shove (a statue), tumble (the collapse's fall)
    const all = Object.keys(MIRROR) as GameEvent['t'][];
    const missed = all.filter((t) => !exercised.has(t));
    const writesMissed = missed.filter((t) => MIRROR[t] !== null);
    expect(checked).toBeGreaterThan(20_000);
    expect(missed.length, `not exercised: ${missed.join(' ')}`).toBeLessThanOrEqual(12);
    expect(writesMissed.length, `writes not exercised: ${writesMissed.join(' ')}`).toBeLessThanOrEqual(6);
  });
});
