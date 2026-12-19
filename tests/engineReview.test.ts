// Rules fixes from a code review: a foe that thaws does not strike the prisoner, a champion felled
// in the warden's blast still counts, a hulk felled by the thorn band throws nobody, a throw stops
// where a step would wake a lurking ghoul; and the content helpers the interface reads.
import { describe, expect, it } from 'vitest';
import { forceSidequests } from '../src/content/delve/sidequests';
import { delveId } from '../src/content/delve/spec';
import { questById } from '../src/content/quests';
import { CHAMPION_TRAITS, captiveKey, captiveOf, companionFigure } from '../src/content/sidequests';
import { runEnemyPhase } from '../src/engine/ai';
import { damageMonster, strikeTiles } from '../src/engine/combat';
import { afterBlow } from '../src/engine/delveFoes';
import { holdingWin } from '../src/engine/outcome';
import { killAll } from '../src/engine/devOps';
import { prisonerPeril } from '../src/engine/sidequest';
import { boardOfState, hazardous, isFree, nearestHero, touching } from '../src/engine/queries';
import { DX, DY, ELITE_TRAITS, GameState, type SidequestKind } from '../src/engine/types';
import { hero, of, place, revive, run, sandbox } from './helpers';

let nextSeed = 990001;
function floorWith(kinds: SidequestKind[], floor = 0, floors = 3): string {
  for (let tries = 0; tries < 30; tries++) {
    const id = delveId({ size: 'long', floors, floor, seed: nextSeed++ });
    forceSidequests(id, kinds);
    const q = questById(id);
    if (kinds.every((k) => q.sidequests?.some((sq) => sq.kind === k))) return id;
  }
  throw new Error(`no floor with ${kinds.join(', ')}`);
}

/** A free tile next to (x, y) with no wall or closed door between, not `not`. */
function besides(s: GameState, x: number, y: number, not?: [number, number]): [number, number] {
  const b = boardOfState(s);
  for (let d = 0; d < 4; d++) {
    const nx = x + DX[d];
    const ny = y + DY[d];
    if (not && not[0] === nx && not[1] === ny) continue;
    if (touching(s, b, x, y, nx, ny) && isFree(s, b, nx, ny)) return [nx, ny];
  }
  throw new Error(`nothing free next to ${x},${y}`);
}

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
    warden.body = 1;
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

/** A hulk at (x, y) facing a hero east of it, with two more free tiles east of the hero. */
function hulkRow(s: GameState) {
  const b = boardOfState(s);
  s.entered = [...new Set(Array.from(b.region).filter((r) => r > 0))];
  for (let y = 1; y < b.h - 1; y++)
    for (let x = 1; x < b.w - 4; x++) {
      const row = [0, 1, 2, 3].map((k) => [x + k, y] as [number, number]);
      if (!row.every(([tx, ty]) => isFree(s, b, tx, ty) && !hazardous(s, ty * b.w + tx) && b.region[ty * b.w + tx] > 0)) continue;
      if (!row.slice(1).every(([tx, ty]) => touching(s, b, tx - 1, ty, tx, ty))) continue;
      if (s.traps.some((t) => t.y === y && t.x >= x && t.x <= x + 3) || s.loot.some((l) => l.y === y && l.x >= x && l.x <= x + 3)) continue;
      return row;
    }
  throw new Error('no row');
}

describe("a hulk's throw", () => {
  function setup() {
    const s = sandbox();
    const [[mx, my], [hx, hy], , [gx, gy]] = hulkRow(s);
    const m = revive(s, s.monsters[0].id, mx, my);
    m.type = 'hulk';
    const h = place(s, 'ranger', hx, hy);
    return { s, m, h, ghoul: [gx, gy] as [number, number] };
  }

  it('throws the hero back a tile, and not when the thorn band felled the hulk', () => {
    const { s, m, h } = setup();
    const x = h.x;
    const thrown = run(s, (ctx) =>
      afterBlow(
        ctx,
        ctx.s.monsters.find((o) => o.id === m.id)!,
        hero(ctx.s, 'ranger'),
        h.body + 1,
      ),
    );
    expect(of(thrown.events, 'knock')[0]).toMatchObject({ x: x + 1 });
    m.alive = false;
    const felled = run(s, (ctx) =>
      afterBlow(
        ctx,
        ctx.s.monsters.find((o) => o.id === m.id)!,
        hero(ctx.s, 'ranger'),
        h.body + 1,
      ),
    );
    expect(of(felled.events, 'knock')).toEqual([]);
    expect(hero(felled.state, 'ranger').x).toBe(x);
  });

  it('slams the hero instead when a lurking ghoul lies next to where they would land', () => {
    const { s, m, h, ghoul } = setup();
    const g = revive(s, s.monsters[1].id, ...ghoul);
    g.aware = false;
    g.lurking = true;
    const r = run(s, (ctx) =>
      afterBlow(
        ctx,
        ctx.s.monsters.find((o) => o.id === m.id)!,
        hero(ctx.s, 'ranger'),
        h.body + 1,
      ),
    );
    expect(of(r.events, 'knock')[0]).toMatchObject({ slam: true, x: h.x });
    expect(of(r.events, 'lurk')).toEqual([]);
  });
});

describe('shared helpers', () => {
  it('nearestHero: the nearest living hero, the first in order on a tie, none when all fell', () => {
    const s = sandbox();
    const [a, b2] = s.heroes;
    [a.x, a.y] = [5, 5];
    [b2.x, b2.y] = [7, 5];
    for (const o of s.heroes.slice(2)) [o.x, o.y] = [30, 30];
    expect(nearestHero(s, 6, 5)!.id).toBe(a.id);
    expect(nearestHero(s, 7, 6)!.id).toBe(b2.id);
    for (const o of s.heroes) o.alive = false;
    expect(nearestHero(s, 6, 5)).toBeUndefined();
  });

  it("a delve captive's figure and name key; a written quest's companion keeps its own", () => {
    const delve = questById(floorWith(['rescue']));
    expect(companionFigure(delve)).toBe('captive');
    expect(captiveKey(delve)).toBe(`captive.${captiveOf(delve)}`);
    const written = questById('throne');
    expect(companionFigure(written)).toBe('companion');
    expect(captiveKey({ sidequests: [] })).toBe('side.prisoner.name');
  });

  it('a champion may carry every elite trait, in the same order', () => {
    expect([...CHAMPION_TRAITS]).toEqual([...ELITE_TRAITS]);
  });
});
