// The Ash Tide meter's maths: bands split at the level thresholds, filled as far as the tide has risen.
import { describe, expect, it } from 'vitest';
import { DREAD, dreadLevelOf } from '../src/content/dread';
import { TIDE_EFFECTS, TIDE_FALLS, tideBands, tideChange } from '../src/ui/tide';

describe('tide gauge', () => {
  it('has one band per level, covering the ring end to end', () => {
    const bands = tideBands(0);
    expect(bands.length).toBe(DREAD.levels.length + 1);
    expect(bands[0].from).toBe(0);
    expect(bands[bands.length - 1].to).toBe(1);
    for (let i = 1; i < bands.length; i++) expect(bands[i].from).toBe(bands[i - 1].to);
    DREAD.levels.forEach((v, i) => expect(bands[i + 1].from).toBeCloseTo(v / DREAD.max));
  });

  it('fills as far as the value, and no further', () => {
    for (let v = 0; v <= DREAD.max; v++) {
      const bands = tideBands(v);
      const filled = bands.reduce((a, b) => a + b.fill * (b.to - b.from), 0);
      expect(filled).toBeCloseTo(v / DREAD.max);
      // the band of the current level is the last one with any fill (a band just reached shows empty)
      const lvl = dreadLevelOf(v);
      for (const b of bands) {
        if (b.level < lvl) expect(b.fill).toBe(1);
        if (b.level > lvl) expect(b.fill).toBe(0);
      }
    }
    // out-of-range values are clamped
    expect(tideBands(-5).every((b) => b.fill === 0)).toBe(true);
    expect(tideBands(DREAD.max + 10).every((b) => b.fill === 1)).toBe(true);
  });

  it('pulses on a change and flares when a level is reached', () => {
    const [l1] = DREAD.levels;
    expect(tideChange(3, 3)).toBe('none');
    expect(tideChange(3, 4)).toBe('pulse');
    expect(tideChange(l1, l1 - 1)).toBe('pulse');
    expect(tideChange(l1 - 1, l1)).toBe('flare');
    expect(tideChange(0, DREAD.max)).toBe('flare');
  });

  it('lists one effect per level and what pushes the tide back', () => {
    expect(TIDE_EFFECTS.map((e) => e.level)).toEqual(DREAD.levels.map((_, i) => i + 1));
    TIDE_EFFECTS.forEach((e) => expect(e.from).toBe(DREAD.levels[e.level - 1]));
    expect(TIDE_FALLS.every((f) => f.n > 0)).toBe(true);
    expect(TIDE_FALLS.find((f) => f.key === 'hud.tide.oil')!.n).toBe(-DREAD.oil);
  });
});
