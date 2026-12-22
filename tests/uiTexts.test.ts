import { describe, expect, it } from 'vitest';
import { questById } from '../src/content/quests';
import { newCampaign } from '../src/engine/campaign';
import { createGame } from '../src/engine/state';
import { t } from '../src/i18n';
import { facingIntoRegion } from '../src/render/scene/furnish';
import { terrainRule } from '../src/ui/contentText';
import { goodsKey, goodsKind, goodsRule } from '../src/ui/goodsText';
import { objectiveProgress } from '../src/ui/objective';

describe('words of the interface', () => {
  it('names goods, says what they do and where they are worn', () => {
    expect(goodsKey({ item: 'short_sword' })).toBe('item.short_sword.name');
    expect(goodsKey({ find: 'orrery_rune' })).toBe('item.orrery_rune.name');
    expect(goodsKind({ item: 'short_sword' })).toBeNull();
    expect(goodsKind({ find: 'orrery_rune' })).toBe(t('find.slot.rune'));
    expect(goodsRule({ item: 'short_sword' })).not.toBe('');
    expect(goodsKind({ valuable: 'garnet' })).toBeNull();
    expect(goodsRule({ valuable: 'garnet' })).toBe('');
  });

  it('a bridge is ground to walk on, a chasm is not', () => {
    expect(terrainRule('bridge')).toBe(t('terrain.bridge.desc'));
    expect(terrainRule('chasm')).toBe(t('help.terrain.chasm'));
  });

  it('the objective names the prisoner led and who leads', () => {
    const s = createGame(questById('cartographer'), newCampaign().party, 3);
    expect(objectiveProgress(s)).toBeNull();
    s.companion!.leader = 'ranger';
    expect(objectiveProgress(s)).toBe(t('objective.ledBy', { hero: t('hero.ranger.name'), name: 'Odo Wren' }));
  });
});

describe('a trader faces their customers', () => {
  // a corridor of region 0 beside a room of region 1
  const b = { w: 5, h: 3, region: [-1, -1, -1, -1, -1, 1, 0, 0, 0, 0, -1, -1, -1, -1, -1] };
  it('down the longest run of their own region, never into the next one', () => {
    expect(facingIntoRegion(b, 1, 1)).toBeCloseTo(Math.PI / 2); // east
    expect(facingIntoRegion(b, 4, 1)).toBeCloseTo(-Math.PI / 2); // west
  });
  it('towards the camera when nothing is longer', () => {
    expect(facingIntoRegion(b, 0, 1)).toBeCloseTo(0); // south
  });
});
