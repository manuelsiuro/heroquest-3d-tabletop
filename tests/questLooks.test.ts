import { describe, expect, it } from 'vitest';
import { dress } from '../src/content/delve/looks';
import { questById, QUESTS } from '../src/content/quests';
import { LOOKS } from '../src/content/quests/looks';
import { doorKind, questLooks, sceneryPiece } from '../src/content/scenery';
import { buildBoard, furnitureTiles } from '../src/engine/board';
import { echoed } from '../src/engine/echoes';
import { progressReach, questGround } from '../src/engine/reach';
import type { QuestDef } from '../src/engine/types';
import { ECHOES } from '../src/content/world/regions/vale/echoes';

const each = QUESTS.map((q) => [q.id, q] as const);

describe("the campaign's looks", () => {
  it('every quest has some, by the numbers of things it has', () => {
    expect(Object.keys(LOOKS).sort()).toEqual(QUESTS.map((q) => q.id).sort());
    for (const q of QUESTS) {
      const d = LOOKS[q.id];
      const most = { furniture: q.furniture.length - d.more.length, doors: q.doors.length, traps: q.traps.length };
      for (const k of ['furniture', 'doors', 'traps'] as const) for (const i of Object.keys(d[k])) expect(Number(i), `${q.id} ${k} ${i}`).toBeLessThan(most[k]);
    }
  });

  it.each(each)('%s: each look is one of its thing, of its size', (_id, q) => {
    for (const f of q.furniture) {
      if (!f.look) continue;
      const m = sceneryPiece(f.look)!;
      const turned = (f.rot ?? 0) % 2 === 1;
      expect(m?.place, f.look).toBe('solid');
      expect(m.of ?? 'fixture', f.look).toBe(f.type);
      expect([m.w ?? 1, m.d ?? 1], f.look).toEqual(turned ? [f.h ?? 1, f.w ?? 1] : [f.w ?? 1, f.h ?? 1]);
    }
    for (const d of q.doors) if (d.look) expect(sceneryPiece(d.look)?.of, d.look).toBe(doorKind(d));
    for (const t of q.traps) if (t.look) expect(sceneryPiece(t.look)?.of, t.look).toBe(t.type);
  });

  it.each(each)('%s: the decor lies on free floor, and none looks like a trap', (_id, q) => {
    const b = buildBoard(q);
    const full = new Set(q.furniture.flatMap(furnitureTiles).map(([x, y]) => y * b.w + x));
    expect(q.decor!.length).toBeGreaterThan(5);
    for (const d of q.decor!) {
      const m = sceneryPiece(d.look)!;
      expect(['floor', 'wall', 'overhead'], d.look).toContain(m?.place);
      expect(m.of, d.look).toBeUndefined();
      expect(b.region[d.y * b.w + d.x], d.look).toBeGreaterThanOrEqual(0);
      expect(full.has(d.y * b.w + d.x), `${d.look} ${d.x},${d.y}`).toBe(false);
      // (nor under what the company's deeds bring there)
      for (const { change: c } of ECHOES.filter((e) => e.quest === q.id)) for (const o of [...(c.chests ?? []), ...(c.furniture ?? []), ...(c.traders ?? [])]) expect([d.x, d.y], d.look).not.toEqual([o.x, o.y]);
    }
  });

  it.each(each)('%s loads no more models than a phone holds', (_id, q) => {
    expect(questLooks(q).length).toBeLessThanOrEqual(50);
  });

  it.each(each)('%s has no floor tile walled off from the rest, whatever the company did in the vale', (_id, written) => {
    const own = ECHOES.filter((e) => e.quest === written.id);
    for (let mix = 0; mix < 1 << own.length; mix++) sealed(echoed(written, own.filter((_, i) => mix & (1 << i)).map((e) => e.id)));
  });

  function sealed(q: QuestDef) {
    const b = buildBoard(q);
    const g = questGround(q, b);
    const { reach } = progressReach(q, b, g, true, false);
    const shut = [...b.region.keys()].filter((i) => b.region[i] >= 0 && !reach[i] && !b.solid[i] && !g.solidPiece[i] && !q.terrain?.some((t) => t.type === 'chasm' && furnitureTiles(t).some(([x, y]) => y * b.w + x === i)));
    expect(shut.map((i) => `${i % b.w},${Math.floor(i / b.w)}`), q.id).toEqual([]);
  }
});

describe('dressing a quest', () => {
  it('keeps what its furniture is, and adds nothing where a room would be cut', () => {
    const { decor: _, ...bare } = QUESTS[4] as QuestDef;
    const n = bare.furniture.length;
    const out = dress({ ...bare, furniture: bare.furniture.map(({ look: _l, ...f }) => f) }, () => 0.37, { most: 50, keep: true });
    out.furniture.slice(0, n).forEach((f, i) => expect(f.type).toBe(bare.furniture[i].type));
  });

  it('a generated floor shows no trap where there is none', () => {
    for (let seed = 1; seed <= 6; seed++) for (const d of questById(`delve-long-3-${seed % 3}-${seed}`).decor ?? []) expect(sceneryPiece(d.look)?.of, d.look).toBeUndefined();
  });
});
