import { describe, expect, it } from 'vitest';
import type { Box } from '../src/ui/screens/game/goal';
import { placeTip } from '../src/ui/screens/game/placeTip';

const size = { w: 264, h: 160 };
const box = (left: number, top: number, w: number, h: number): Box => ({ left, top, right: left + w, bottom: top + h });
const clear = (p: { left: number; top: number }, o: Box) => p.left + size.w <= o.left || p.left >= o.right || p.top + size.h <= o.top || p.top >= o.bottom;

describe('a tip beside what it tells of', () => {
  const phone = { w: 360, h: 740 };
  const coach = box(8, 208, 344, 86);
  const bar = box(8, 645, 344, 88);

  it('on an upright phone stands under the foe, clear of the lesson and the actions', () => {
    const foe = box(250, 315, 60, 75);
    const p = placeTip(foe, size, phone, [coach, bar]);
    for (const o of [foe, coach, bar]) expect(clear(p, o)).toBe(true);
    expect(p.top).toBeGreaterThanOrEqual(foe.bottom);
    expect(p.left + size.w).toBeLessThanOrEqual(phone.w);
  });

  it('stands over a foe low on the screen', () => {
    const foe = box(150, 540, 60, 75);
    const p = placeTip(foe, size, phone, [coach, bar]);
    for (const o of [foe, coach, bar]) expect(clear(p, o)).toBe(true);
    expect(p.top).toBeLessThan(foe.top);
  });

  it('stands at the side where there is room', () => {
    const foe = box(300, 150, 60, 75);
    expect(placeTip(foe, size, { w: 740, h: 360 }, [box(0, 270, 740, 90)]).left).toBe(foe.right + 8);
  });
});
