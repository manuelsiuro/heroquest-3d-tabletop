import { describe, expect, it } from 'vitest';
import { generateFloor } from '../src/content/delve/generate';
import { forceSidequests } from '../src/content/delve/sidequests';
import { DELVE_BOSSES, DELVE_SIZES, delveId, delveObjective, type DelveSpec, isDelve, parseDelveId } from '../src/content/delve/spec';
import { questById } from '../src/content/quests';
import { MONSTERS } from '../src/content/monsters';
import { finishQuest, newCampaign } from '../src/engine/campaign';
import { validateQuest } from '../src/engine/validate';
import { boardOf, EDGE_WALL, type Board } from '../src/engine/board';
import { computeVisible, lineOfSight } from '../src/engine/los';
import { createGame } from '../src/engine/state';
import { DX, DY, SIDEQUEST_KINDS } from '../src/engine/types';
import { kitFor, playQuest } from '../bot/bot';

/** Steps from a tile to every tile, through open edges and doors (secret ones too). */
function stepsFrom(b: Board, x: number, y: number): Int32Array {
  const walk = new Int32Array(b.w * b.h).fill(-1);
  const queue = [y * b.w + x];
  walk[queue[0]] = 0;
  for (let k = 0; k < queue.length; k++) {
    const i = queue[k];
    for (let d = 0; d < 4; d++) {
      if (b.edge[i * 4 + d] === EDGE_WALL) continue;
      const j = i + DY[d] * b.w + DX[d];
      if (walk[j] >= 0) continue;
      walk[j] = walk[i] + 1;
      queue.push(j);
    }
  }
  return walk;
}

describe('delve floors (the Deep Vaults)', () => {
  it('reads back the floor an id names, and no written quest reads as one', () => {
    const spec: DelveSpec = { size: 'vast', floors: 3, floor: 2, seed: 4242 };
    expect(parseDelveId(delveId(spec))).toEqual(spec);
    expect(isDelve('ashgate')).toBe(false);
    expect(parseDelveId('delve-giant-3-0-1')).toBeNull();
    expect(parseDelveId('delve-long-3-3-1')).toBeNull();
  });

  it('makes a valid floor for every size, floor and many seeds', () => {
    for (const size of ['long', 'vast'] as const)
      for (let seed = 1; seed <= 12; seed++)
        for (let floor = 0; floor < 3; floor++) {
          const q = generateFloor({ size, floors: 3, floor, seed });
          expect(validateQuest(q), `${q.id}`).toEqual([]);
          expect(q.map[0].length).toBe(DELVE_SIZES[size].w);
          // a written quest's order 9 is the campaign's finale: a floor never claims it
          expect(q.order).toBeLessThanOrEqual(8);
        }
    for (const size of ['huge', 'stress', 'colossal'] as const) {
      const q = generateFloor({ size, floors: 2, floor: 0, seed: 1 });
      expect(validateQuest(q), q.id).toEqual([]);
      expect(q.map.length).toBe(DELVE_SIZES[size].h);
    }
  });

  it('on the biggest floors the stair down is a walk the tide allows, not the far end', () => {
    for (const size of ['huge', 'colossal'] as const)
      for (let seed = 1; seed <= 3; seed++) {
        const q = generateFloor({ size, floors: 3, floor: 0, seed });
        const b = boardOf(q);
        const walk = stepsFrom(b, q.start[0][0], q.start[0][1]);
        const [ex, ey] = q.exit!;
        // the stair stands in the room picked for its walk, somewhere inside it
        expect(walk[ey * b.w + ex], q.id).toBeGreaterThan(0);
        expect(walk[ey * b.w + ex], q.id).toBeLessThan(DELVE_SIZES[size].exitWalk! + 30);
      }
  });

  it('sight is the same as a ray to every tile of the board, doors shut or open', () => {
    const q = generateFloor({ size: 'vast', floors: 3, floor: 1, seed: 5 });
    const b = boardOf(q);
    const s = createGame(q, kitFor(q.order), 1);
    const everyTile = () => {
      const vis = new Uint8Array(b.w * b.h);
      for (const h of s.heroes)
        for (let i = 0; i < vis.length; i++) if (!vis[i] && b.region[i] >= 0 && lineOfSight(b, s.doors, h.x, h.y, i % b.w, Math.floor(i / b.w))) vis[i] = 1;
      const lit = new Set<number>();
      vis.forEach((v, i) => v && b.region[i] > 0 && lit.add(b.region[i]));
      lit.forEach((r) => b.roomTiles[r].forEach((i) => (vis[i] = 1)));
      return vis;
    };
    expect(computeVisible(b, s)).toEqual(everyTile());
    for (const d of s.doors) d.open = true;
    // heroes spread over the floor: with every door open they share one patch of sight
    const floor = [...b.region.keys()].filter((i) => b.region[i] > 0);
    s.heroes.forEach((h, k) => {
      const i = floor[Math.floor(((k + 1) * floor.length) / (s.heroes.length + 2))];
      [h.x, h.y] = [i % b.w, Math.floor(i / b.w)];
    });
    expect(computeVisible(b, s)).toEqual(everyTile());
  });

  it('the same id makes the same floor; the last floor holds the warden, the others a stair', () => {
    const a = generateFloor({ size: 'long', floors: 2, floor: 0, seed: 7 });
    expect(generateFloor({ size: 'long', floors: 2, floor: 0, seed: 7 })).toEqual(a);
    expect(a.objective.kind).toBe('escape');
    const last = generateFloor({ size: 'long', floors: 2, floor: 1, seed: 7 });
    expect(last.objective.kind).toBe('slay');
    expect(last.monsters.some((m) => m.boss && m.id === 'deep_warden')).toBe(true);
    expect(questById(delveId({ size: 'long', floors: 2, floor: 1, seed: 7 }))).toEqual(last);
  });

  it('a floor won pays like a quest but leaves the campaign where it was', () => {
    const c = newCampaign();
    const id = delveId({ size: 'long', floors: 1, floor: 0, seed: 3 });
    const end = { ...playQuest(id, c.party, 1, 1).state, phase: 'won' as const };
    const next = finishQuest(c, end, questById(id).reward);
    expect(next.completed).toEqual([]);
    expect(next.party.reduce((n, p) => n + p.gold, 0)).toBeGreaterThan(0);
  });

  it('the bot clears most long floors', () => {
    let wins = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const id = delveId({ size: 'long', floors: 3, floor: 0, seed });
      if (playQuest(id, kitFor(questById(id).order), seed, 80).state.phase === 'won') wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(4);
  });

  it('the bot goes after side quests: frees and leads the prisoner, fetches the relic, slays the champion, lights the braziers', () => {
    // each kind on floors of its own: a floor is made once, with the first kind asked of it
    SIDEQUEST_KINDS.forEach((kind, k) => {
      let done = 0;
      let wins = 0;
      for (let seed = 901 + k * 24; seed < 911 + k * 24; seed++) {
        const id = delveId({ size: 'long', floors: 3, floor: 0, seed });
        forceSidequests(id, [kind]);
        const run = playQuest(id, kitFor(questById(id).order), seed, 80);
        if (run.state.sidequests?.[0]?.status === 'done') done++;
        if (run.state.phase === 'won') wins++;
      }
      // (over 24 floors of each: 70 to 95% done, 75 to 90% won)
      expect(done, kind).toBeGreaterThanOrEqual(5);
      expect(wins, kind).toBeGreaterThanOrEqual(6);
    });
    // 40 floors played: more than the default 5 s on a busy machine
  }, 60_000);
});

describe('what a delve varies', () => {
  it('has graveyard, sunken and ruin floors among the first seeds', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const q = questById(delveId({ size: 'long', floors: 3, floor: 0, seed }));
      seen.add(q.biome);
      expect(validateQuest(q), q.id).toEqual([]);
    }
    expect(seen.has('graveyard')).toBe(true);
    expect(seen.has('sunken')).toBe(true);
    expect(seen.has('ruin')).toBe(true);
  });

  it('rotates Delve final-floor bosses while keeping id deep_warden', () => {
    const bossNames = new Set<string>();
    // one seed after the other walks the whole list
    for (let seed = 1; seed <= DELVE_BOSSES.length; seed++) {
      const q = questById(delveId({ size: 'long', floors: 2, floor: 1, seed }));
      const boss = q.monsters.find((m) => m.boss)!;
      expect(boss.id).toBe('deep_warden');
      expect(boss.name).toBeDefined();
      bossNames.add(boss.name!);
      expect(validateQuest(q), q.id).toEqual([]);
    }
    expect(bossNames.size).toBe(DELVE_BOSSES.length);
  });

  it('rotates valid objectives on middle Delve floors (seal, retrieve, rescue, escape)', () => {
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const spec = { size: 'long' as const, floors: 3, floor: 1, seed };
      const q = questById(delveId(spec));
      expect(validateQuest(q), q.id).toEqual([]);
      kinds.add(q.objective.kind);
      expect(['seal', 'retrieve', 'rescue', 'escape']).toContain(delveObjective(spec));
    }
    expect(kinds.has('seal')).toBe(true);
    expect(kinds.has('retrieve')).toBe(true);
    expect(kinds.has('rescue')).toBe(true);
    expect(kinds.has('escape')).toBe(true);
  });

  it('scales enemy stats on deeper floors and validates lever/portcullis & chasm/bridge setpieces', () => {
    let scaled = 0;
    let levers = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const q = questById(delveId({ size: 'vast', floors: 4, floor: 3, seed }));
      expect(validateQuest(q), q.id).toEqual([]);
      for (const m of q.monsters) {
        if (m.boss) continue;
        const base = MONSTERS[m.type];
        if ((m.body ?? base.body) > base.body || (m.atk ?? base.atk) > base.atk || (m.def ?? base.def) > base.def) scaled++;
      }
      if ((q.pieces ?? []).some((p) => p.type === 'lever')) levers++;
    }
    expect(scaled).toBeGreaterThan(0);
    expect(levers).toBeGreaterThan(0);
  });
});
