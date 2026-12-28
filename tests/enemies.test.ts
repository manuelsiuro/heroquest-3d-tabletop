// The later monsters and variants: their rules (a weaver's web, a wraith drifting through doors and
// its chill, a hulk's throw, a crusher's heavy blow, a pack leader), and where the generator puts them.
import { describe, expect, it } from 'vitest';
import { generateFloor } from '../src/content/delve/generate';
import { DEEP_KINDS, VARIANTS } from '../src/content/delve/upgrades';
import { DELVE_SIZE_IDS } from '../src/content/delve/spec';
import { MONSTERS, figureKind } from '../src/content/monsters';
import { BEHAVIOUR } from '../src/content/monsters';
import { ASHGATE } from './fixtures/quests';
import { lineOfSight, passable } from '../src/engine/los';
import { resolveAttack } from '../src/engine/combat';
import { afterBlow, leaderDice } from '../src/engine/foeWays';
import * as dev from '../src/engine/devOps';
import { boardOfState, hazardous, isFree, touching } from '../src/engine/queries';
import { DX, DY, GameState, MonsterType } from '../src/engine/types';
import { validateQuest } from '../src/engine/validate';
import { gameFigures } from '../src/render/models';
import { createGame, freshParty } from '../src/engine/state';
import { FIGURE_IDS } from '../src/render/models/figureList';
import { VARIANT_LOOKS } from '../src/render/models/variants';
import { endRound, hero, of, ok, place, revive, run, sandbox } from './helpers';

// (the catalogue's creatures have their own tests: bestiary.test.ts)
const DEEP = [...DEEP_KINDS, ...Object.values(VARIANTS).flat()].map((u) => u.kind);

/** A free tile at walking distance `n` (straight line) from (x, y) in sight of it, or null. */
function freeAt(s: GameState, x: number, y: number, n: number): [number, number] | null {
  const b = boardOfState(s);
  for (let d = 0; d < 4; d++) {
    let ok = true;
    for (let k = 1; k <= n && ok; k++) ok = passable(b, s.doors, x + DX[d] * (k - 1), y + DY[d] * (k - 1), d) && isFree(s, b, x + DX[d] * k, y + DY[d] * k);
    const tx = x + DX[d] * n;
    const ty = y + DY[d] * n;
    if (ok && lineOfSight(b, s.doors, x, y, tx, ty)) return [tx, ty];
  }
  return null;
}

/** Only the sellsword on the board (at x, y), the others far out of the way and done. */
function alone(s: GameState, x: number, y: number) {
  for (const h of s.heroes) if (h.id !== 'sellsword') h.escaped = true;
  return place(s, 'sellsword', x, y);
}

describe('the Deep Vaults’ own monsters', () => {
  it('a gloom weaver webs a hero in sight, who cannot move on their next turn', () => {
    const s = sandbox(ASHGATE, 3, { quietEvents: true });
    const h = alone(s, 3, 2);
    h.mind = 0;
    const at = freeAt(s, h.x, h.y, 3)!;
    expect(at).not.toBeNull();
    const m = revive(s, s.monsters[0].id, ...at);
    m.type = 'weaver';
    const r = endRound(s);
    const web = of(r.events, 'web');
    expect(web).toEqual([{ t: 'web', id: m.id, hero: 'sellsword' }]);
    expect(hero(r.state, 'sellsword').webbed).toBe(r.state.round);
    // held fast: the roll gives no movement
    const rolled = ok(r.state, { a: 'roll' });
    expect(of(rolled.events, 'stuck')).toHaveLength(1);
    expect(hero(rolled.state, 'sellsword').turn.moveLeft).toBe(0);
    // and the web comes no more than once every few rounds
    const again = endRound(rolled.state);
    expect(of(again.events, 'web')).toHaveLength(0);
    expect(BEHAVIOUR.webEvery).toBeGreaterThan(1);
  });

  it('a murk wraith drifts through a closed door, which stays shut', () => {
    const s = sandbox(ASHGATE, 1, { quietEvents: true });
    const b = boardOfState(s);
    let tried = 0;
    for (const door of s.doors) {
      if (door.secret || door.portcullis) continue;
      // the wraith on the door's near side, the hero two tiles beyond it
      const near = [door.x, door.y];
      const beyond = [door.x + DX[door.d] * 2, door.y + DY[door.d] * 2];
      const t = structuredClone(s);
      t.doors.find((d) => d.id === door.id)!.open = false;
      alone(t, -1, -1);
      const line = [0, 1, 2].map((k) => [door.x + DX[door.d] * k, door.y + DY[door.d] * k]);
      if (!line.every(([x, y]) => isFree(t, b, x, y)) || !passable(b, t.doors, line[1][0], line[1][1], door.d)) continue;
      tried++;
      place(t, 'sellsword', beyond[0], beyond[1]);
      const m = revive(t, t.monsters[0].id, near[0], near[1]);
      m.type = 'wraith';
      const r = endRound(t);
      const w = r.state.monsters.find((x) => x.id === m.id)!;
      // it now stands on the hero's side of the door, next to them
      expect(Math.abs(w.x - beyond[0]) + Math.abs(w.y - beyond[1]), `door ${door.id}`).toBe(1);
      expect(r.state.doors.find((d) => d.id === door.id)!.open).toBe(false);
      break;
    }
    expect(tried).toBe(1);
  });

  it('a murk wraith’s wounding touch takes Mind, never below the floor', () => {
    const s = sandbox();
    const h = alone(s, 3, 2);
    const m = revive(s, s.monsters[0].id, 4, 2);
    m.type = 'wraith';
    const mind = h.mind;
    let r = run(s, (ctx) => afterBlow(ctx, ctx.s.monsters[0], ctx.s.heroes[0], 99));
    expect(hero(r.state, 'sellsword').mind).toBe(mind - BEHAVIOUR.chillMind);
    expect(of(r.events, 'chill')).toHaveLength(1);
    // no wound, no chill
    r = run(r.state, (ctx) => afterBlow(ctx, ctx.s.monsters[0], ctx.s.heroes[0], 0));
    expect(of(r.events, 'chill')).toHaveLength(0);
    for (let i = 0; i < 10; i++) r = run(r.state, (ctx) => afterBlow(ctx, ctx.s.monsters[0], ctx.s.heroes[0], 99));
    expect(hero(r.state, 'sellsword').mind).toBe(BEHAVIOUR.chillFloor);
  });

  it('a stonehide hulk throws a wounded hero back, or slams them into a wall', () => {
    const s = sandbox();
    const b = boardOfState(s);
    // a hero with room behind them, away from the hulk
    let found = false;
    for (let y = 1; y < b.h - 1 && !found; y++)
      for (let x = 1; x < b.w - 1 && !found; x++) {
        if (!isFree(s, b, x, y) || !isFree(s, b, x + 1, y) || !isFree(s, b, x - 1, y)) continue;
        if (!passable(b, s.doors, x - 1, y, 1) || !passable(b, s.doors, x, y, 1)) continue;
        found = true;
        const t = structuredClone(s);
        alone(t, x, y);
        const m = revive(t, t.monsters[0].id, x - 1, y);
        m.type = 'hulk';
        const r = run(t, (ctx) => afterBlow(ctx, ctx.s.monsters[0], ctx.s.heroes[0], 99));
        expect([hero(r.state, 'sellsword').x, hero(r.state, 'sellsword').y]).toEqual([x + 1, y]);
        expect(of(r.events, 'knock')[0]).toMatchObject({ x: x + 1, y, hero: 'sellsword' });
        // a throw is no step: onto a trap, a pile or a key, the hero is slammed instead (nothing springs, nothing is picked up)
        for (const lay of [
          (u: GameState) => u.traps.push({ id: 'tk', x: x + 1, y, type: 'pit', found: false, spent: false }),
          (u: GameState) => u.loot.push({ id: 'lk', x: x + 1, y, gold: 5, items: [] }),
          (u: GameState) => (u.keys = [{ key: 'iron', x: x + 1, y }]),
        ]) {
          const u = structuredClone(t);
          lay(u);
          const r2 = run(u, (ctx) => afterBlow(ctx, ctx.s.monsters[0], ctx.s.heroes[0], 99));
          expect([hero(r2.state, 'sellsword').x, hero(r2.state, 'sellsword').y]).toEqual([x, y]);
          expect(of(r2.events, 'knock')[0]).toMatchObject({ slam: true });
        }
      }
    expect(found).toBe(true);
    // against a wall: no throw, a slam and its damage
    let slammed = false;
    for (let y = 1; y < b.h - 1 && !slammed; y++)
      for (let x = 2; x < b.w - 1 && !slammed; x++) {
        if (!isFree(s, b, x, y) || !isFree(s, b, x - 1, y) || !passable(b, s.doors, x - 1, y, 1) || passable(b, s.doors, x, y, 1)) continue;
        slammed = true;
        const t = structuredClone(s);
        const h = alone(t, x, y);
        const body = h.body;
        const m = revive(t, t.monsters[0].id, x - 1, y);
        m.type = 'hulk';
        const r = run(t, (ctx) => afterBlow(ctx, ctx.s.monsters[0], ctx.s.heroes[0], 99));
        const after = hero(r.state, 'sellsword');
        expect([after.x, after.y]).toEqual([x, y]);
        expect(after.body).toBe(body - BEHAVIOUR.slamDamage);
        expect(of(r.events, 'knock')[0]).toMatchObject({ slam: true });
      }
    expect(slammed).toBe(true);
  });

  it('an orc crusher’s blow lands heavier', () => {
    let seen = 0;
    for (let seed = 1; seed < 60 && seen < 5; seed++) {
      const s = sandbox(ASHGATE, seed);
      alone(s, 3, 2);
      const m = revive(s, s.monsters[0].id, 4, 2);
      m.type = 'orc_crusher';
      m.atk = MONSTERS.orc_crusher.atk;
      const r = run(s, (ctx) => resolveAttack(ctx, { kind: 'monster', id: m.id }, { kind: 'hero', id: 'sellsword' }, m.atk));
      const a = of(r.events, 'attack')[0];
      if (a.hits <= a.blocks) {
        expect(a.damage).toBe(0);
        continue;
      }
      seen++;
      expect(a.damage).toBe(a.hits - a.blocks + BEHAVIOUR.heavyDamage);
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('a pack leader gives the pack hunters near it more dice, not itself', () => {
    const s = sandbox();
    const [a, b, c] = s.monsters;
    revive(s, a.id, 3, 3).type = 'hound_alpha';
    revive(s, b.id, 5, 3).type = 'hound';
    revive(s, c.id, 3 + BEHAVIOUR.alphaRange + 1, 3).type = 'hound';
    const dice: number[] = [];
    run(s, (ctx) => dice.push(...ctx.s.monsters.slice(0, 3).map((m) => leaderDice(ctx, m))));
    expect(dice).toEqual([0, BEHAVIOUR.alphaDice, 0]);
  });

  it('a developer cheat spawns any monster next to the hero', () => {
    for (const type of DEEP) {
      const s = sandbox();
      const r = dev.devStep(s, dev.spawnFoe('sellsword', type, 'swift'));
      expect(r.error).toBeUndefined();
      const m = r.state.monsters.at(-1)!;
      expect(m).toMatchObject({ type, elite: 'swift', aware: true, alive: true });
      expect(of(r.events, 'spawn')).toHaveLength(1);
    }
  });
});

describe('where they stand', () => {
  /** The monster kinds on a few floors of every size. */
  function kindsOn(sizes: readonly (typeof DELVE_SIZE_IDS)[number][], seeds: number) {
    const seen = new Set<MonsterType>();
    for (const size of sizes)
      for (let seed = 1; seed <= seeds; seed++)
        for (let floor = 0; floor < 3; floor++) {
          const q = generateFloor({ size, floors: 3, floor, seed });
          expect(validateQuest(q), q.id).toEqual([]);
          q.monsters.forEach((m) => seen.add(m.type));
        }
    return seen;
  }

  it('generated floors hold every one of the depths’ kinds and variants', () => {
    const seen = kindsOn(['long', 'vast'], 12);
    for (const k of DEEP) expect(seen.has(k), k).toBe(true);
  });

  it('a variant wears its kind’s figure with a look of its own; a new kind has a figure', () => {
    for (const k of DEEP) {
      const base = MONSTERS[k].base;
      if (base) {
        expect(figureKind(k)).toBe(base);
        expect(VARIANT_LOOKS[k], k).toBeDefined();
      } else expect(FIGURE_IDS).toContain(k);
    }
    // a floor loads the borrowed figures, never a variant's id
    const q = generateFloor({ size: 'vast', floors: 3, floor: 2, seed: 5 });
    // (a catalogue creature's and a piece of scenery come with their folder: their own tests check the files)
    for (const id of gameFigures(createGame(q, freshParty(), 1))) if (!id.startsWith('bestiary/') && !id.startsWith('scenery/')) expect(FIGURE_IDS).toContain(id);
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
