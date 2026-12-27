// Side quests on delve floors: where the generator puts them, how each one is done or failed,
// what it pays, and that the written quests know nothing of them.
import { describe, expect, it } from 'vitest';
import { forceSidequests, sidequestCount } from '../src/content/delve/sidequests';
import { generateFloor } from '../src/content/delve/generate';
import { delveId, type DelveSpec } from '../src/content/delve/spec';
import { XP } from '../src/content/growth';
import { MONSTERS } from '../src/content/monsters';
import { questById } from '../src/content/quests';
import { BOARDS } from './fixtures/quests';
import { captiveKey, captiveOf, CAPTIVES, CHAMPION_TRAITS, CHAMPIONS, companionFigure, SIDE_RELICS, SIDEQUEST, SIDEQUEST_REWARD, SIDEQUEST_XP } from '../src/content/sidequests';
import { boardOf } from '../src/engine/board';
import { damageMonster, strikeTiles } from '../src/engine/combat';
import * as dev from '../src/engine/devOps';
import { holdingWin, win } from '../src/engine/outcome';
import { boardOfState, isFree, touching } from '../src/engine/queries';
import { prisonerPeril } from '../src/engine/sidequest';
import { createGame, freshParty } from '../src/engine/state';
import { validateQuest } from '../src/engine/validate';
import { DX, DY, ELITE_TRAITS, GameState, type HeroClass, SIDEQUEST_KINDS, type SidequestDef, type SidequestKind } from '../src/engine/types';
import { runEnemyPhase } from '../src/engine/ai';
import { killAll } from '../src/engine/devOps';
import { en } from '../src/i18n/en';
import { fr } from '../src/i18n/fr';
import { gameFigures } from '../src/render/models';
import { linesFor } from '../src/ui/chronicle';
import { sidequestLines } from '../src/ui/sidequests';
import { actorName, tr } from '../src/ui/text';
import { hero, of, ok, place, revive, run, sandbox, sidequestFloors } from './helpers';

const floorWith = sidequestFloors(880001);

const defOf = (s: GameState, kind: SidequestKind): SidequestDef => questById(s.questId).sidequests!.find((d) => d.kind === kind)!;
const stOf = (s: GameState, kind: SidequestKind) => s.sidequests!.find((x) => x.id === defOf(s, kind).id)!;

/** A free tile next to (x, y) with no wall or closed door between. */
function besides(s: GameState, x: number, y: number): [number, number] {
  const b = boardOfState(s);
  for (let d = 0; d < 4; d++) {
    const nx = x + DX[d];
    const ny = y + DY[d];
    if (touching(s, b, x, y, nx, ny) && isFree(s, b, nx, ny)) return [nx, ny];
  }
  throw new Error(`nothing free next to ${x},${y}`);
}

/** Puts hero `id` next to (x, y), active, with a fresh turn. */
function beside(s: GameState, id: HeroClass, x: number, y: number) {
  const [bx, by] = besides(s, x, y);
  const h = place(s, id, bx, by);
  h.turn = { rolled: null, moveLeft: 0, moveBonus: 0, acted: false, done: false, cleave: 0, kills: 0 };
  return h;
}

describe('side quests: the generator', () => {
  it('every floor stays valid with its side quests, none, one or two of different kinds', () => {
    for (const size of ['long', 'vast'] as const)
      for (let seed = 1; seed <= 10; seed++)
        for (let floor = 0; floor < 3; floor++) {
          const q = generateFloor({ size, floors: 3, floor, seed }, validateQuest);
          expect(validateQuest(q), q.id).toEqual([]);
          const list = q.sidequests ?? [];
          expect(list.length).toBeLessThanOrEqual(2);
          expect(new Set(list.map((sq) => sq.kind)).size).toBe(list.length);
        }
    for (const size of ['huge', 'stress', 'colossal'] as const) expect(validateQuest(generateFloor({ size, floors: 2, floor: 0, seed: 3 })), size).toEqual([]);
  });

  it('deeper and bigger floors carry more', () => {
    const spec = (size: DelveSpec['size'], floor: number): DelveSpec => ({ size, floors: 3, floor, seed: 1 });
    for (let roll = 0; roll < 1; roll += 0.1) {
      expect(sidequestCount(spec('long', 2), roll)).toBeGreaterThanOrEqual(sidequestCount(spec('long', 0), roll));
      expect(sidequestCount(spec('vast', 0), roll)).toBeGreaterThanOrEqual(sidequestCount(spec('long', 0), roll));
    }
    let shallow = 0;
    let deep = 0;
    for (let seed = 1; seed <= 20; seed++) {
      shallow += generateFloor({ size: 'long', floors: 3, floor: 0, seed }).sidequests?.length ?? 0;
      deep += generateFloor({ size: 'vast', floors: 3, floor: 2, seed }).sidequests?.length ?? 0;
    }
    expect(deep).toBeGreaterThan(shallow);
  });

  it('places each kind when asked, and leaves the rest of the floor as it was', () => {
    for (const kind of SIDEQUEST_KINDS) {
      let placed = 0;
      for (let seed = 1; seed <= 10; seed++) {
        const spec: DelveSpec = { size: 'long', floors: 3, floor: seed % 3, seed: 770000 + seed * 10 + SIDEQUEST_KINDS.indexOf(kind) };
        forceSidequests(delveId(spec), [kind]);
        const q = generateFloor(spec, validateQuest);
        if (q.sidequests?.[0]?.kind === kind) placed++;
        forceSidequests(delveId(spec), []);
        const plain = generateFloor(spec, validateQuest);
        expect(plain.sidequests).toBeUndefined();
        // the same rooms, corridors and stair: the side quests only add to the floor (the doors
        // track's secret rooms, cut later around what stands there, may fall elsewhere: left out)
        const built = (m: string[]) => m.map((row) => row.replace(/[\u3400-\u9fff]/g, '#'));
        expect(built(q.map)).toEqual(built(plain.map));
        expect(q.exit).toEqual(plain.exit);
        const ordinary = (qq: typeof q) =>
          qq.doors.filter((d) => !/[\u3400-\u9fff]/.test(qq.map[d.y][d.x] + (qq.map[d.y + DY['NESW'.indexOf(d.d)]]?.[d.x + DX['NESW'.indexOf(d.d)]] ?? ''))).length;
        expect(ordinary(q)).toBe(ordinary(plain));
      }
      expect(placed, kind).toBeGreaterThanOrEqual(kind === 'braziers' ? 7 : 10);
    }
  });

  it('never blocks the main goal: the vault is a dead end, the prisoner and braziers are in reach', () => {
    const id = floorWith(['braziers', 'rescue']);
    const q = questById(id);
    const b = boardOf(q);
    const def = q.sidequests!.find((d) => d.kind === 'braziers')!;
    const door = q.doors[Number(def.vault!.slice(1)) - 1];
    expect(door.portcullis).toBe(true);
    // the vault room has one way in, and neither the start nor the stair is inside it
    const vault = b.region[def.y * b.w + def.x];
    const ways = q.doors.filter((d) => {
      const dir = 'NESW'.indexOf(d.d);
      return [b.region[d.y * b.w + d.x], b.region[(d.y + DY[dir]) * b.w + d.x + DX[dir]]].includes(vault);
    });
    expect(ways).toEqual([door]);
    expect(b.region[q.start[0][1] * b.w + q.start[0][0]]).not.toBe(vault);
    expect(b.region[q.exit![1] * b.w + q.exit![0]]).not.toBe(vault);
    expect(validateQuest(q)).toEqual([]);
    // a vault with a lever, or a brazier missing, is caught
    expect(validateQuest({ ...q, sidequests: q.sidequests!.map((d) => (d.kind === 'braziers' ? { ...d, braziers: ['f0', ...(d.braziers ?? [])] } : d)) }).join()).toMatch(
      /no brazier|cannot be reached/,
    );
    expect(validateQuest({ ...q, companion: undefined }).join()).toMatch(/no prisoner/);
  });

  it('a champion may carry every elite trait, in the same order', () => {
    expect([...CHAMPION_TRAITS]).toEqual([...ELITE_TRAITS]);
  });
});

describe('side quests: the rules', () => {
  it('a written quest has none, and its game state has no side quest field', () => {
    for (const q of BOARDS) {
      expect(q.sidequests, q.id).toBeUndefined();
      expect('sidequests' in createGame(q, freshParty(), 1), q.id).toBe(false);
    }
  });

  it('rescue: freed, led to the stair, done and paid; the prisoner follows their leader', () => {
    // a floor whose stair has a straight two-tile approach (a stair in a shaped room's nook may not)
    const approach = (st: GameState, ex: number, ey: number): [number, number, number, number] | null => {
      const b = boardOfState(st);
      for (let d = 0; d < 4; d++) {
        const [ax, ay] = [ex + DX[d], ey + DY[d]];
        const [bx, by] = [ax + DX[d], ay + DY[d]];
        if (touching(st, b, ex, ey, ax, ay) && touching(st, b, ax, ay, bx, by) && isFree(st, b, ax, ay) && isFree(st, b, bx, by)) return [ax, ay, bx, by];
      }
      return null;
    };
    let id = floorWith(['rescue']);
    for (let k = 0; k < 10 && !approach(sandbox(questById(id)), ...questById(id).exit!); k++) id = floorWith(['rescue']);
    let s = sandbox(questById(id));
    const c = s.companion!;
    expect(stOf(s, 'rescue')).toMatchObject({ status: 'open', body: SIDEQUEST.prisonerBody });
    beside(s, 'sellsword', c.x, c.y);
    let r = ok(s, { a: 'interact', id: 'companion' });
    expect(of(r.events, 'free')).toHaveLength(1);
    s = r.state;
    expect(s.companion).toMatchObject({ freed: true, leader: 'sellsword' });
    // the leader one step from the stair, the prisoner a step behind (two from the stair)
    const q = questById(id);
    const [ex, ey] = q.exit!;
    const line = approach(s, ex, ey);
    expect(line, 'a straight approach to the stair').not.toBeNull();
    const [ax, ay, bx, by] = line!;
    const h = place(s, 'sellsword', ax, ay, 4);
    s.companion!.x = bx;
    s.companion!.y = by;
    const gold = h.gold;
    r = ok(s, { a: 'move', x: ex, y: ey });
    const done = of(r.events, 'sidequest');
    expect(done.map((e) => e.status)).toContain('done');
    expect(done.find((e) => e.status === 'done')).toMatchObject({ kind: 'rescue', hero: 'sellsword', xp: expect.any(Number) });
    expect(r.state.companion!.escaped).toBe(true);
    expect(stOf(r.state, 'rescue').status).toBe('done');
    // its experience: all of it to the leader, a share to the others (engine/growth.ts)
    const xp = of(r.events, 'xp').filter((e) => e.reason === 'sidequest');
    expect(xp.find((e) => e.hero === 'sellsword')?.amount).toBe(SIDEQUEST_XP.rescue);
    expect(xp.filter((e) => e.hero !== 'sellsword').every((e) => e.amount < SIDEQUEST_XP.rescue)).toBe(true);
    expect(hero(r.state, 'sellsword').gold).toBeGreaterThanOrEqual(gold + SIDEQUEST_REWARD.rescue.gold);
    // done before the floor is left
    const kinds = r.events.map((e) => e.t);
    expect(kinds.indexOf('sidequest')).toBeLessThan(kinds.indexOf('won'));
  });

  it("rescue: the captive has a figure of its own, the written quest's cartographer keeps the companion's", () => {
    const rescue = gameFigures(createGame(questById(floorWith(['rescue'])), freshParty(), 1));
    expect(rescue).toContain('captive');
    expect(rescue).not.toContain('companion');
    const written = gameFigures(createGame(BOARDS.find((q) => q.companion)!, freshParty(), 1));
    expect(written).toContain('companion');
    expect(written).not.toContain('captive');
  });

  it('rescue: foes next to the freed prisoner strike them; slain, the side quest fails', () => {
    const id = floorWith(['rescue']);
    let s = sandbox(questById(id));
    const c = s.companion!;
    c.freed = true;
    c.leader = null;
    // a foe next to the prisoner and no hero near: it strikes until the prisoner falls
    const [mx, my] = besides(s, c.x, c.y);
    const m = revive(s, s.monsters[0].id, mx, my);
    m.atk = 6;
    // the heroes back at the start, far away
    s.heroes.forEach((h, i) => ([h.x, h.y] = questById(id).start[i]));
    let failed = false;
    for (let k = 0; k < 40 && !failed; k++) {
      const r = run(s, (ctx) => prisonerPeril(ctx));
      expect(of(r.events, 'attack').every((e) => e.to.kind === 'companion')).toBe(true);
      s = r.state;
      failed = stOf(s, 'rescue').status === 'failed';
      if (failed) {
        expect(of(r.events, 'death')[0].who).toEqual({ kind: 'companion' });
        expect(s.companion!.escaped).toBe(true);
      }
    }
    expect(failed).toBe(true);
  });

  it('rescue: a prisoner left behind fails when the floor is won', () => {
    const s = sandbox(questById(floorWith(['rescue'])));
    const r = run(s, (ctx) => win(ctx));
    expect(stOf(r.state, 'rescue').status).toBe('failed');
    expect(r.state.phase).toBe('won');
  });

  it('relic: carried off the floor, done and paid; left behind, failed', () => {
    const id = floorWith(['relic']);
    let s = sandbox(questById(id));
    const def = defOf(s, 'relic');
    expect(SIDE_RELICS as readonly string[]).toContain(def.relic);
    const chest = s.chests.find((c) => c.relic === def.relic)!;
    beside(s, 'ranger', chest.x, chest.y);
    const r = ok(s, { a: 'interact', id: chest.id });
    s = r.state;
    expect(hero(s, 'ranger').relic).toBe(def.relic);
    expect(stOf(s, 'relic').status).toBe('open');
    const gold = hero(s, 'ranger').gold;
    const end = run(s, (ctx) => win(ctx)).state;
    expect(stOf(end, 'relic').status).toBe('done');
    expect(hero(end, 'ranger').gold).toBeGreaterThanOrEqual(gold + def.gold);
    // without it
    const other = sandbox(questById(id));
    expect(stOf(run(other, (ctx) => win(ctx)).state, 'relic').status).toBe('failed');
  });

  it('champion: a named elite a little tougher than its kind; slain, done, its reward where it fell', () => {
    const id = floorWith(['champion']);
    const s0 = createGame(questById(id), freshParty(), 1);
    const def = defOf(s0, 'champion');
    const m0 = s0.monsters.find((m) => m.id === def.target)!;
    expect(m0.elite).toBe(def.trait);
    expect(m0.name).toMatch(/^champion\./);
    expect(CHAMPIONS.map((c) => `champion.${c}`)).toContain(m0.name);
    expect(m0.maxBody).toBe(MONSTERS[m0.type].body + SIDEQUEST.championBody + 1);
    const s = sandbox(questById(id), 1, { keepTraits: true });
    const m = revive(s, def.target!);
    const r = run(s, (ctx) =>
      damageMonster(
        ctx,
        ctx.s.monsters.find((x) => x.id === m.id)!,
        99,
        null,
        'sellsword',
        true,
      ),
    );
    expect(stOf(r.state, 'champion').status).toBe('done');
    // the slayer gains the side quest's worth in full, every other living hero a share
    const paid = (cls: HeroClass) => r.events.filter((e) => e.t === 'xp' && e.reason === 'sidequest' && e.hero === cls).reduce((n, e) => n + (e.t === 'xp' ? e.amount : 0), 0);
    expect(paid('sellsword')).toBe(SIDEQUEST_XP.champion);
    for (const h of r.state.heroes) if (h.alive && h.id !== 'sellsword') expect(paid(h.id)).toBe(Math.floor(SIDEQUEST_XP.champion * XP.assist));
    expect(r.events.find((e) => e.t === 'sidequest' && e.status === 'done')).toMatchObject({ hero: 'sellsword' });
    const pile = r.state.loot.find((l) => l.x === m.x && l.y === m.y)!;
    expect(pile.gold).toBeGreaterThanOrEqual(def.gold);
    expect(stOf(run(sandbox(questById(id)), (ctx) => win(ctx)).state, 'champion').status).toBe('failed');
  });

  it('braziers: each lit counts; the last raises the vault, whose chest holds the treasure', () => {
    const id = floorWith(['braziers']);
    let s = sandbox(questById(id));
    const def = defOf(s, 'braziers');
    const q = questById(id);
    const door = s.doors.find((d) => d.id === def.vault)!;
    expect(door).toMatchObject({ portcullis: true, open: false });
    expect(def.braziers!.length).toBeGreaterThanOrEqual(SIDEQUEST.braziersMin);
    def.braziers!.forEach((f, k) => {
      const fd = q.furniture[Number(f.slice(1))];
      beside(s, 'runesmith', fd.x, fd.y);
      const r = ok(s, { a: 'interact', id: f });
      s = r.state;
      const ev = of(r.events, 'sidequest');
      if (k < def.braziers!.length - 1) {
        expect(ev).toEqual([{ t: 'sidequest', id: def.id, kind: 'braziers', status: 'progress', hero: 'runesmith', n: k + 1, total: def.braziers!.length }]);
        expect(s.doors.find((d) => d.id === def.vault)!.open).toBe(false);
      } else {
        expect(ev.map((e) => e.status)).toEqual(['done']);
        expect(of(r.events, 'gate')).toEqual([{ t: 'gate', id: def.vault, open: true }]);
      }
    });
    expect(s.doors.find((d) => d.id === def.vault)!.open).toBe(true);
    expect(stOf(s, 'braziers').status).toBe('done');
    // the treasure: the vault's chest, now within reach
    const chest = s.chests.find((c) => c.x === def.x && c.y === def.y)!;
    // a first floor: depth 0
    expect(chest.gold).toBe(SIDEQUEST_REWARD.braziers.gold);
    beside(s, 'arcanist', chest.x, chest.y);
    expect(ok(s, { a: 'interact', id: chest.id }).state.chests.find((c) => c.id === chest.id)!.opened).toBe(true);
  });

  it('the developer tool completes and fails each kind', () => {
    for (const kind of SIDEQUEST_KINDS) {
      const s = sandbox(questById(floorWith([kind])), 1, { keepTraits: true });
      if (kind === 'champion') revive(s, defOf(s, 'champion').target!);
      const sid = defOf(s, kind).id;
      expect(stOf(run(s, dev.settleSidequest(sid, 'done')).state, kind).status, kind).toBe('done');
      expect(stOf(run(s, dev.settleSidequest(sid, 'failed')).state, kind).status, kind).toBe('failed');
      expect(dev.devStep(run(s, dev.settleSidequest(sid, 'failed')).state, dev.settleSidequest(sid, 'done')).error).toBeTruthy();
      // and moves a hero next to it
      const moved = run(s, dev.toSidequest('sellsword', sid)).state;
      expect(moved.heroes[0].x !== s.heroes[0].x || moved.heroes[0].y !== s.heroes[0].y).toBe(true);
    }
  });
});

describe('side quests: texts', () => {
  it('a rescue frees a named captive: the same name on the same floor, told in its title and the chronicle', () => {
    const id = floorWith(['rescue']);
    const def = questById(id).sidequests!.find((d) => d.kind === 'rescue')!;
    expect(CAPTIVES as readonly string[]).toContain(def.captive);
    let s = sandbox(questById(id));
    const name = en[`captive.${def.captive}` as keyof typeof en];
    expect(tr(actorName(s, { kind: 'companion' }))).toBe(name);
    expect(sidequestLines(s)[0].title).toContain(name);
    const c = s.companion!;
    beside(s, 'sellsword', c.x, c.y);
    const r = ok(s, { a: 'interact', id: 'companion' });
    s = r.state;
    const told = linesFor(r.events, s).find((l) => l.text.k === 'log.free')!;
    expect(tr(told.text)).toContain(name);
    // the floors' captives differ: eight floors have more than one name among them
    const names = new Set<string | undefined>();
    for (let k = 0; k < 8; k++) names.add(questById(floorWith(['rescue'])).sidequests!.find((d) => d.kind === 'rescue')!.captive);
    expect(names.size).toBeGreaterThan(1);
  });

  it('every relic, captive and champion has its name in English and French', () => {
    for (const k of [...SIDE_RELICS.map((r) => `relic.${r}`), ...CAPTIVES.map((c) => `captive.${c}`), ...CHAMPIONS.map((c) => `champion.${c}`)]) {
      expect(en[k as keyof typeof en], k).toBeTruthy();
      expect(fr[k as keyof typeof fr], k).toBeTruthy();
    }
  });

  it('the top bar lists them with progress, and the chronicle tells when one is done', () => {
    const id = floorWith(['braziers', 'champion']);
    const s = sandbox(questById(id), 1, { keepTraits: true });
    const lines = sidequestLines(s);
    expect(lines.map((l) => l.kind).sort()).toEqual(['braziers', 'champion']);
    expect(lines.find((l) => l.kind === 'braziers')!.progress).toMatch(/0\/\d/);
    expect(lines.find((l) => l.kind === 'champion')!.title).not.toMatch(/side\.|champion\./);
    revive(s, defOf(s, 'champion').target!);
    const r = run(s, dev.settleSidequest(defOf(s, 'champion').id, 'done'));
    const told = linesFor(r.events, r.state);
    const line = told.find((l) => l.text.k === 'log.side.done')!;
    expect(line.tone).toBe('victory');
    expect(tr(line.text)).not.toMatch(/side\.|champion\.|\{/);
  });

  it("a delve captive's figure and name key; a written quest's companion keeps its own", () => {
    const delve = questById(floorWith(['rescue']));
    expect(companionFigure(delve)).toBe('captive');
    expect(captiveKey(delve)).toBe(`captive.${captiveOf(delve)}`);
    const written = questById('throne');
    expect(companionFigure(written)).toBe('companion');
    // Odo Wren is one quest's prisoner: a scenario's is nameless
    expect(captiveKey(questById('cartographer'))).toBe('companion.name');
    expect(captiveKey({ sidequests: [] })).toBe('side.prisoner.name');
  });
});

describe('the freed prisoner and a foe that thaws', () => {
  it('a foe frozen next to the prisoner thaws and does not strike them that phase', () => {
    const s = sandbox(questById(floorWith(['rescue'])), 1, { quietEvents: true });
    const c = s.companion!;
    c.freed = true;
    c.leader = null;
    s.heroes.forEach((h, i) => ([h.x, h.y] = questById(s.questId).start[i]));
    const [mx, my] = besides(s, c.x, c.y);
    revive(s, s.monsters[0].id, mx, my).frozen = true;
    const r = run(s, (ctx) => runEnemyPhase(ctx));
    expect(of(r.events, 'thaw').length).toBe(1);
    expect(of(r.events, 'attack').filter((e) => e.to.kind === 'companion')).toEqual([]);
    // still there, it would have struck had it not spent its turn thawing
    const peril = run(r.state, (ctx) => prisonerPeril(ctx));
    expect(of(peril.events, 'attack').filter((e) => e.to.kind === 'companion').length).toBe(1);
  });
});

describe('the last floor won in the same blast that fells a champion', () => {
  function lastFloor() {
    const id = floorWith(['champion'], 2, 3);
    const s = sandbox(questById(id));
    const def = questById(id).sidequests!.find((d) => d.kind === 'champion')!;
    const warden = s.monsters.find((m) => m.id === 'deep_warden')!;
    revive(s, warden.id);
    // (in its second act: no blow fells it in the first)
    Object.assign(warden, { body: 1, phase: 2 });
    const [cx, cy] = besides(s, warden.x, warden.y);
    const champ = revive(s, def.target!, cx, cy);
    champ.body = 1;
    return { s, def, warden, champ };
  }
  const statusOf = (s: GameState, id: string) => s.sidequests!.find((x) => x.id === id)!.status;

  it('a falling blow on both: the champion is slain first, then the floor is won', () => {
    const { s, def, warden, champ } = lastFloor();
    const b = boardOfState(s);
    const r = run(s, (ctx) => strikeTiles(ctx, [warden.y * b.w + warden.x, champ.y * b.w + champ.x], 5, 'ranger'));
    expect(r.state.phase).toBe('won');
    expect(statusOf(r.state, def.id)).toBe('done');
    const t = r.events.map((e) => e.t);
    expect(t.indexOf('sidequest')).toBeLessThan(t.indexOf('won'));
    expect(of(r.events, 'won').length).toBe(1);
  });

  it("the dev drawer's Kill all holds the win too: the champion counts", () => {
    const { s, def } = lastFloor();
    const r = run(s, killAll());
    expect(r.state.phase).toBe('won');
    expect(statusOf(r.state, def.id)).toBe('done');
  });

  it('a spell or a belt item holds the win the same way; a lone blow wins at once', () => {
    const { s, def, warden, champ } = lastFloor();
    const r = run(s, (ctx) =>
      holdingWin(ctx, () => {
        damageMonster(ctx, warden, 9, null, 'ranger');
        expect(ctx.s.phase).toBe('heroes');
        damageMonster(ctx, champ, 9, null, 'ranger');
      }),
    );
    expect(r.state.phase).toBe('won');
    expect(statusOf(r.state, def.id)).toBe('done');
    const lone = lastFloor();
    const r2 = run(lone.s, (ctx) => damageMonster(ctx, lone.warden, 9, null, 'ranger'));
    expect(r2.state.phase).toBe('won');
    expect(statusOf(r2.state, lone.def.id)).toBe('failed');
  });

  it('a written quest still wins the moment its target falls', () => {
    const s = sandbox(questById('throne'));
    const king = revive(s, 'king');
    king.body = 1;
    const other = s.monsters.find((m) => m.id !== 'king')!;
    const [ox, oy] = besides(s, king.x, king.y);
    revive(s, other.id, ox, oy).body = 1;
    const b = boardOfState(s);
    const r = run(s, (ctx) => strikeTiles(ctx, [king.y * b.w + king.x, oy * b.w + ox], 5, 'ranger'));
    const t = r.events.map((e) => e.t);
    expect(t.indexOf('won')).toBeLessThan(t.lastIndexOf('death'));
  });
});
