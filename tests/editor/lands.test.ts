// The five lands in the editor: every setting, person and piece of scenery is found under its own.
import { describe, expect, it } from 'vitest';
import { FOLK_IDS } from '../../src/content/world/folk';
import { REGION_IDS } from '../../src/content/world/region';
import { REGION_LIST } from '../../src/content/world/regions';
import { OPEN_AIR, SCENERY } from '../../src/engine/types';
import { BIOME_CATALOG, FOLK_CATALOG, folkGroups, habitatFits, HABITAT_MIN_KINDS, SCENERY_CATALOG } from '../../editor/core/catalog';
import { factChoices } from '../../editor/core/conditions';
import { importCampaignQuest } from '../../editor/core/codec';
import { createBlankScenario } from '../../editor/core/grid';
import { byLand, landOfBiome, nearestFirst } from '../../editor/core/lands';
import { READY_PIECES } from '../../editor/core/readyPieces';
import { SCENERY_ART } from '../../editor/ui/sceneryArt';

describe('the lands in the editor', () => {
  it('have their settings, their people by village, scenery and ready pieces', () => {
    for (const b of OPEN_AIR) expect(REGION_IDS, b).toContain(landOfBiome(b));
    expect(landOfBiome('mine')).toBeUndefined();
    expect(new Set(OPEN_AIR.map((b) => BIOME_CATALOG[b].label)).size).toBe(OPEN_AIR.length);
    const people = folkGroups();
    expect(people.flatMap((g) => g.items).sort()).toEqual([...FOLK_IDS].sort());
    for (const r of REGION_LIST) {
      expect(people.filter((g) => g.land === r.id), r.id).toHaveLength(new Set(Object.values(r.folkHome)).size);
      expect(SCENERY.some((k) => SCENERY_CATALOG[k].land === r.id), r.id).toBe(true);
      if (r.id !== 'vale') expect(READY_PIECES.filter((p) => landOfBiome(p.fragment.quest.biome) === r.id).length, r.id).toBeGreaterThanOrEqual(3);
    }
    for (const k of SCENERY) {
      const { size, min } = SCENERY_CATALOG[k];
      expect(size[0] >= min[0] && size[1] >= min[1], k).toBe(true);
      expect(SCENERY_ART[k], k).toMatch(/^M[\d.]/);
    }
    expect(nearestFirst(byLand(SCENERY, (k) => SCENERY_CATALOG[k].land), 'rime').map((g) => g.land)).toEqual(['rime', 'vale', 'coast', 'dunes', 'deep']);
  });

  it('find people by name, trade, village or land', () => {
    const found = (text: string) => folkGroups(text).flatMap((g) => g.items);
    expect(found('saltmere')).toContain('lampwright');
    expect(found('white marches')).toHaveLength(8);
    expect(found('skald')).toEqual(['skald']);
    expect(found(FOLK_CATALOG.herbwife.label)).toEqual(['herbwife']);
    expect(found('nobody at all')).toEqual([]);
  });

  it('give every open setting habitats enough to draw from, at every depth', () => {
    for (const biome of OPEN_AIR) for (const depth of [0, 1, 2]) expect(habitatFits({ id: 'x', order: 0, depth, biome }).some((f) => f.biome && f.kinds >= HABITAT_MIN_KINDS), `${biome} ${depth}`).toBe(true);
  });

  it('list what is said land by land, after the chapters won', () => {
    const chapters = ['deep.rootfast', 'coast.saltmere', 'lampfall'].map((id) => importCampaignQuest(id)!);
    const choices = factChoices({ ...createBlankScenario(), chapters }, 3);
    const lands = choices.map((k) => ['The Wrack Coast', 'The Greendeep'].find((l) => k.said && k.label.includes(l)) ?? '');
    expect(choices.slice(0, 3).map((k) => k.fact)).toEqual(['won:deep_rootfast', 'won:coast_saltmere', 'won:lampfall']);
    expect(lands.filter((l, i) => l !== lands[i - 1])).toEqual(['', 'The Wrack Coast', 'The Greendeep']);
  });
});
