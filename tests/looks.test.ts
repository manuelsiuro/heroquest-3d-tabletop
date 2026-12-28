// What the Deep Vaults' floors look like (content/delve/looks.ts), and the look a map's author may give things.
import { describe, expect, it } from 'vitest';
import { generateFloor } from '../src/content/delve/generate';
import { delveId, parseDelveId } from '../src/content/delve/spec';
import { doorKind, questLooks, SCENERY_MODELS, sceneryPiece } from '../src/content/scenery';
import { buildBoard, furnitureTiles } from '../src/engine/board';
import { DX, DY, type QuestDef, TOOL_TYPES } from '../src/engine/types';
import { ALL_FURNITURE, ALL_THEMES, ALL_TRAPS } from '../src/scenario/pack';
import { BIOMES } from '../src/engine/types';

const floors: QuestDef[] = [];
for (const size of ['long', 'vast'] as const) for (let seed = 1; seed <= 40; seed++) for (let floor = 0; floor < 3; floor++) floors.push(generateFloor({ size, floors: 3, floor, seed }));

describe('the table of the scenery', () => {
  it('names only kinds, themes and settings the game has', () => {
    const kinds = new Set<string>([...ALL_FURNITURE, ...ALL_TRAPS, 'door', 'locked', 'stuck', 'rune', 'secret', ...TOOL_TYPES]);
    const where = new Set<string>([...ALL_THEMES, ...BIOMES, 'corridor', 'any']);
    for (const m of SCENERY_MODELS) {
      if (m.of) expect(kinds, m.id).toContain(m.of);
      for (const w of m.where.split(' ')) expect(where, m.id).toContain(w);
    }
  });
});

describe('the looks of a floor', () => {
  it('fit what wears them', () => {
    for (const q of floors) {
      for (const f of q.furniture) {
        if (f.type === 'fixture') expect(f.look, q.id).toBeDefined();
        const m = sceneryPiece(f.look);
        if (!m) continue;
        const [w, d] = (f.rot ?? 0) % 2 ? [f.h ?? 1, f.w ?? 1] : [f.w ?? 1, f.h ?? 1];
        expect([m.place, m.of ?? 'fixture', m.w ?? 1, m.d ?? 1], `${q.id} ${m.id}`).toEqual(['solid', f.type, w, d]);
      }
      for (const d of q.doors) if (d.look) expect(sceneryPiece(d.look)!.of, `${q.id} ${d.look}`).toBe(doorKind(d));
      for (const t of q.traps) if (t.look) expect(sceneryPiece(t.look)!.of, `${q.id} ${t.look}`).toBe(t.type);
    }
  });

  it('suit their room or the setting', () => {
    for (const q of floors) {
      const b = buildBoard(q);
      const at = (o: { x: number; y: number }) => b.region[o.y * b.w + o.x];
      for (const o of [...q.furniture, ...q.decor!]) {
        const m = sceneryPiece(o.look);
        if (m) expect(m.where.split(' ').some((w) => w === 'any' || w === q.biome || w === (at(o) === 0 ? 'corridor' : b.themes[at(o)])), `${q.id} ${m.id}`).toBe(true);
      }
    }
  });

  it('keep the decor on free floor, and what hangs on a wall on one', () => {
    for (const q of floors) {
      const b = buildBoard(q);
      const taken = new Set(q.furniture.flatMap((f) => furnitureTiles(f).map(([x, y]) => `${x},${y}`)));
      for (const o of q.decor!) {
        const region = b.region[o.y * b.w + o.x];
        expect(region >= 0 && !taken.has(`${o.x},${o.y}`), `${q.id} ${o.look}`).toBe(true);
        const rot = o.rot ?? 0;
        if (sceneryPiece(o.look)!.place === 'wall') expect(b.region[(o.y + DY[rot]) * b.w + o.x + DX[rot]], `${q.id} ${o.look}`).not.toBe(region);
      }
    }
  });

  it('give the pits, spears and glyphs their other looks', () => {
    const plain = floors.flatMap((q) => q.traps).filter((x) => ['pit', 'spear', 'glyph'].includes(x.type));
    const looked = plain.filter((x) => x.look);
    expect(looked.length).toBeGreaterThan(plain.length / 5);
    expect(new Set(looked.map((x) => x.look)).size).toBeGreaterThan(5);
  });

  it('lay a long piece where both its ends are on free floor', () => {
    let seen = 0;
    for (const q of floors) {
      const b = buildBoard(q);
      const taken = new Set(q.furniture.flatMap((f) => furnitureTiles(f).map(([x, y]) => y * b.w + x)));
      for (const o of q.decor!) {
        const m = sceneryPiece(o.look)!;
        if (m.place === 'wall' || (m.w ?? 1) === (m.d ?? 1)) continue;
        seen++;
        const k = (o.rot ?? 0) + ((m.d ?? 1) > 1 ? 0 : 1);
        for (const side of [k % 4, (k + 2) % 4]) {
          const i = (o.y + DY[side]) * b.w + o.x + DX[side];
          expect(b.region[i] === b.region[o.y * b.w + o.x] && !taken.has(i), `${q.id} ${o.look}`).toBe(true);
        }
      }
    }
    expect(seen).toBeGreaterThan(20);
  });

  it('are many, and no more than a phone can hold', () => {
    for (const q of floors) {
      const n = questLooks(q).length;
      const most = parseDelveId(q.id)!.size === 'long' ? 50 : 68;
      expect(n, q.id).toBeGreaterThanOrEqual(24);
      expect(n, q.id).toBeLessThanOrEqual(most);
    }
  });

  it('do not repeat: the commonest piece is a small part of a floor', () => {
    const share = floors.map((q) => {
      const n = new Map<string, number>();
      for (const f of q.furniture) n.set(f.look ?? f.type, (n.get(f.look ?? f.type) ?? 0) + 1);
      return Math.max(...n.values()) / q.furniture.length;
    });
    expect(share.reduce((a, b) => a + b) / share.length).toBeLessThan(0.18);
  });

  it('are the same each time', () => {
    const spec = { size: 'vast', floors: 3, floor: 1, seed: 7 } as const;
    expect(delveId(spec)).toBe(generateFloor(spec).id);
    expect(generateFloor(spec)).toEqual(generateFloor(spec));
  });
});
