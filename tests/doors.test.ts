import { describe, expect, it } from 'vitest';
import { XP } from '../src/content/growth';
import { DOORS } from '../src/content/doors';
import { delveId } from '../src/content/delve/spec';
import { SPELL_NUMBERS } from '../src/content/spells';
import { questById } from '../src/content/quests';
import { boardOf, EDGE_OPEN } from '../src/engine/board';
import { cloneState } from '../src/engine/clone';
import { bashTargets, reachable } from '../src/engine/queries';
import { heroAtk } from '../src/engine/stats';
import { step } from '../src/engine/reducer';
import { createGame, freshParty } from '../src/engine/state';
import { DX, DY, type DoorState, type GameState, type QuestDef } from '../src/engine/types';
import { progressReach, questGround } from '../src/engine/reach';
import { validateQuest } from '../src/engine/validate';
import { kitFor, playQuest } from '../bot/bot';

/** The first long floor (seeds 1..40, floors 0..1) whose quest passes `test`. */
function floorWith(test: (q: QuestDef) => boolean): QuestDef {
  for (let seed = 1; seed <= 40; seed++)
    for (let floor = 0; floor < 2; floor++) {
      const q = questById(delveId({ size: 'long', floors: 3, floor, seed }));
      if (test(q)) return q;
    }
  throw new Error('no such floor');
}

/** A fresh game on `q`, its foes gone, the floor explored, the first hero standing on `x, y` with a fresh turn. */
function standAt(q: QuestDef, x: number, y: number): GameState {
  const s = cloneState(createGame(q, freshParty(), 7));
  for (const m of s.monsters) m.alive = false;
  // the whole floor seen (a move goes only over explored ground)
  s.explored.fill(1);
  const h = s.heroes.find((hh) => hh.id === s.active)!;
  h.x = x;
  h.y = y;
  return s;
}

const doorOf = (s: GameState, id: string) => s.doors.find((d) => d.id === id)!;
const hero = (s: GameState) => s.heroes.find((h) => h.id === s.active)!;
/** The tile of a door's two that the company reaches first. */
function nearSide(q: QuestDef, d: DoorState): [number, number] {
  const b = boardOf(q);
  const reach = progressReach(q, b, questGround(q, b), false, true).reach;
  return reach[d.y * b.w + d.x] ? [d.x, d.y] : [d.x + DX[d.d], d.y + DY[d.d]];
}

describe('locked doors and keys (the Deep Vaults)', () => {
  it('long and vast floors have locks, keys, seals and secrets, every one valid', () => {
    const n = { locks: 0, keys: 0, seals: 0, stuck: 0, illusory: 0, secretRooms: 0 };
    for (const size of ['long', 'vast'] as const)
      for (let seed = 1; seed <= 6; seed++)
        for (let floor = 0; floor < 3; floor++) {
          const q = questById(delveId({ size, floors: 3, floor, seed }));
          expect(validateQuest(q), q.id).toEqual([]);
          n.locks += q.doors.filter((d) => d.lock).length;
          n.keys += (q.keys?.length ?? 0) + q.chests.filter((c) => c.key).length + q.monsters.filter((m) => m.key).length;
          n.seals += q.doors.filter((d) => d.rune).length;
          n.stuck += q.doors.filter((d) => d.stuck).length;
          n.illusory += q.doors.filter((d) => d.illusory).length;
          n.secretRooms += q.chests.filter((c) => q.doors.some((d) => d.secret && Math.abs(d.x - c.x) + Math.abs(d.y - c.y) <= 4)).length;
        }
    expect(n.locks).toBeGreaterThan(10);
    expect(n.keys).toBe(n.locks);
    expect(n.seals).toBeGreaterThan(5);
    expect(n.stuck).toBeGreaterThan(5);
    expect(n.illusory).toBeGreaterThan(3);
    expect(n.secretRooms).toBeGreaterThan(5);
  });

  it('refuses a floor whose key lies behind its own door, or that has no key', () => {
    const q = floorWith((qq) => Boolean(qq.keys?.length));
    const key = q.keys![0];
    const door = q.doors.find((d) => d.lock === key.key)!;
    const b = boardOf(q);
    // what the company reaches with that key gone: its door stays shut
    const none: QuestDef = { ...q, keys: q.keys!.filter((kk) => kk !== key) };
    expect(validateQuest(none).join(' ')).toMatch(/key/);
    const reach = progressReach(none, b, questGround(none, b), false, true).reach;
    const k = 'NESW'.indexOf(door.d);
    const beyond = reach[door.y * b.w + door.x] ? [door.x + DX[k], door.y + DY[k]] : [door.x, door.y];
    expect(reach[beyond[1] * b.w + beyond[0]]).toBe(0);
    const behind: QuestDef = { ...q, keys: q.keys!.map((kk) => (kk === key ? { ...kk, x: beyond[0], y: beyond[1] } : kk)) };
    expect(validateQuest(behind).join(' ')).toMatch(/key/);
  });

  it('a locked door stays shut without its key, and opens with it (the key is used up)', () => {
    const q = floorWith((qq) => qq.doors.some((d) => d.lock));
    const s0 = createGame(q, freshParty(), 7);
    const d = s0.doors.find((dd) => dd.lock)!;
    const [x, y] = nearSide(q, d);
    const s = standAt(q, x, y);
    expect(step(s, { a: 'door', id: d.id }).error).toBe('err.locked');
    expect(bashTargets(s, hero(s))).toContain(d.id);
    hero(s).keys = [d.lock!];
    // with its key, the door is unlocked, not broken down (one button, not two)
    expect(bashTargets(s, hero(s))).not.toContain(d.id);
    const r = step(s, { a: 'door', id: d.id });
    expect(r.error).toBeUndefined();
    expect(doorOf(r.state, d.id).open).toBe(true);
    expect(hero(r.state).keys).toBeUndefined();
    expect(r.events.map((e) => e.t)).toEqual(expect.arrayContaining(['unlock', 'door']));
  });

  it('a key lying on the floor goes to the hero who steps on it', () => {
    const q = floorWith((qq) => Boolean(qq.keys?.length));
    const k = q.keys![0];
    const s = standAt(q, k.x, k.y);
    const h = hero(s);
    // a step off and back on
    const b = boardOf(q);
    const dir = [0, 1, 2, 3].find((dd) => b.edge[(k.y * b.w + k.x) * 4 + dd] === EDGE_OPEN && !b.solid[(k.y + DY[dd]) * b.w + k.x + DX[dd]])!;
    const from = [k.x + DX[dir], k.y + DY[dir]];
    h.x = from[0];
    h.y = from[1];
    h.turn.rolled = 6;
    h.turn.moveLeft = 6;
    const r = step(s, { a: 'move', x: k.x, y: k.y });
    expect(r.error).toBeUndefined();
    expect(hero(r.state).keys).toContain(k.key);
    expect(r.state.keys?.some((kk) => kk.key === k.key)).toBe(false);
    expect(r.events.some((e) => e.t === 'key')).toBe(true);
  });

  it('a stuck door is broken down by blows, each one loud', () => {
    const q = floorWith((qq) => qq.doors.some((d) => d.stuck));
    const s0 = createGame(q, freshParty(), 7);
    const d = s0.doors.find((dd) => dd.stuck)!;
    const [x, y] = nearSide(q, d);
    let s = standAt(q, x, y);
    expect(step(s, { a: 'door', id: d.id }).error).toBe('err.stuck');
    const dread = s.dread;
    let blows = 0;
    while (!doorOf(s, d.id).open && blows < 40) {
      hero(s).turn.acted = false;
      const r = step(s, { a: 'bash', id: d.id });
      expect(r.error).toBeUndefined();
      expect(r.events.some((e) => e.t === 'bash')).toBe(true);
      s = r.state;
      blows++;
    }
    expect(doorOf(s, d.id).open).toBe(true);
    expect(doorOf(s, d.id).broken).toBe(true);
    expect(s.dread).toBeGreaterThanOrEqual(Math.min(18, dread + DOORS.bashTide));
    // breaking it is worth a little experience in the Deep Vaults (engine/growth.ts)
    expect(hero(s).growth!.xp).toBeGreaterThanOrEqual(XP.door);
    // one blow is the hero's action
    expect(step(s, { a: 'bash', id: d.id }).error).toBeDefined();
  });

  it('a blow at a door carries a kindled weapon and a bull tonic, and spends both', () => {
    const q = floorWith((qq) => qq.doors.some((d) => d.stuck));
    const d = createGame(q, freshParty(), 7).doors.find((dd) => dd.stuck)!;
    const [x, y] = nearSide(q, d);
    const s = standAt(q, x, y);
    const base = heroAtk(hero(s));
    hero(s).might = 2;
    hero(s).kindled = true;
    const r = step(s, { a: 'bash', id: d.id });
    expect(r.error).toBeUndefined();
    const bash = r.events.find((e) => e.t === 'bash')!;
    expect(bash.t === 'bash' && bash.dice.length).toBe(base + 2 + SPELL_NUMBERS.kindleDice);
    expect(hero(r.state).might).toBeUndefined();
    expect(hero(r.state).kindled).toBe(false);
  });

  it('a rune seal cannot be broken down; its rune stone opens it, wherever it stands', () => {
    const q = floorWith((qq) => qq.pieces?.some((p) => p.type === 'runestone') ?? false);
    const s0 = createGame(q, freshParty(), 7);
    const stone = s0.pieces.find((p) => p.type === 'runestone')!;
    const d = doorOf(s0, stone.door!);
    const [x, y] = nearSide(q, d);
    let s = standAt(q, x, y);
    expect(step(s, { a: 'door', id: d.id }).error).toBe('err.sealed');
    expect(step(s, { a: 'bash', id: d.id }).error).toBe('err.sealed');
    // beside the stone
    const b = boardOf(q);
    const side = [0, 1, 2, 3].map((dd) => [stone.x + DX[dd], stone.y + DY[dd]]).find(([sx, sy]) => b.region[sy * b.w + sx] >= 0 && !b.solid[sy * b.w + sx])!;
    s = standAt(q, side[0], side[1]);
    const r = step(s, { a: 'interact', id: stone.id });
    expect(r.error).toBeUndefined();
    expect(doorOf(r.state, d.id).open).toBe(true);
    expect(r.events.map((e) => e.t)).toEqual(expect.arrayContaining(['switch', 'unseal']));
  });

  it('an illusory wall is found by a search and stands open: the secret room behind it is reached', () => {
    const q = floorWith((qq) => qq.doors.some((d) => d.illusory));
    const s0 = createGame(q, freshParty(), 7);
    const d = s0.doors.find((dd) => dd.illusory)!;
    const [x, y] = nearSide(q, d);
    const far = x === d.x && y === d.y ? [d.x + DX[d.d], d.y + DY[d.d]] : [d.x, d.y];
    const s = standAt(q, x, y);
    const b = boardOf(q);
    const h = hero(s);
    expect(reachable({ ...s, heroes: s.heroes.map((hh) => (hh === h ? { ...hh, turn: { ...hh.turn, moveLeft: 3 } } : hh)) }, h.id).has(far[1] * b.w + far[0])).toBe(false);
    const r = step(s, { a: 'searchTraps' });
    expect(r.error).toBeUndefined();
    const found = doorOf(r.state, d.id);
    expect(found.found && found.open).toBe(true);
    const h2 = hero(r.state);
    h2.turn.moveLeft = 3;
    h2.turn.rolled = 3;
    expect(reachable(r.state, h2.id).has(far[1] * b.w + far[0])).toBe(true);
  });

  it('a cave flare finds what a search would: an illusory wall stands open, a hidden passage stays hidden', () => {
    const flareAt = (q: QuestDef, d: DoorState) => {
      const [x, y] = nearSide(q, d);
      const s = standAt(q, x, y);
      hero(s).belt = { ...hero(s).belt, cave_flare: 1 };
      const r = step(s, { a: 'use', item: 'cave_flare' });
      expect(r.error).toBeUndefined();
      return r;
    };
    const qi = floorWith((qq) => qq.doors.some((d) => d.illusory));
    const wall = createGame(qi, freshParty(), 7).doors.find((d) => d.illusory)!;
    const lit = doorOf(flareAt(qi, wall).state, wall.id);
    expect(lit.found && lit.open).toBe(true);
    const qp = floorWith((qq) => qq.doors.some((d) => d.secret && d.rune));
    const pass = createGame(qp, freshParty(), 7).doors.find((d) => d.secret && d.rune)!;
    const r = flareAt(qp, pass);
    const passage = doorOf(r.state, pass.id);
    expect(passage.found || passage.open).toBeFalsy();
    // experience only for what was found (a sconce in the light, say), not for the passage
    const found = r.events.find((e) => e.t === 'found');
    const xp = r.events.filter((e) => e.t === 'xp' && e.reason === 'secret').reduce((n, e) => n + (e.t === 'xp' ? e.amount : 0), 0);
    expect(xp).toBe((found?.t === 'found' ? found.secrets : 0) * XP.secret);
  });

  it('written quests have none of it', () => {
    const s = createGame(questById('ashgate'), freshParty(), 7);
    expect(s.keys).toBeUndefined();
    expect(s.doors.some((d) => d.lock !== undefined || d.stuck || d.rune || d.illusory)).toBe(false);
    expect(step(s, { a: 'bash', id: s.doors[0].id }).error).toBeDefined();
  });

  it('the bot unlocks, breaks down and unseals its way through long floors', () => {
    let wins = 0;
    let worked = 0;
    for (let seed = 11; seed <= 30; seed++) {
      const id = delveId({ size: 'long', floors: 3, floor: 1, seed });
      const run = playQuest(id, kitFor(questById(id).order), seed, 80);
      if (run.state.phase === 'won') wins++;
      worked += run.state.doors.filter((d) => d.open && (d.lock !== undefined || d.stuck || (d.rune && !d.secret))).length;
    }
    // (28 of 40 floors measured)
    expect(wins).toBeGreaterThanOrEqual(10);
    expect(worked).toBeGreaterThan(0);
    // more than the default 5 s on a busy machine
  }, 60_000);
});
