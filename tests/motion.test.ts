// The drive of a blow: figures draw back, reach the foe exactly when the blow lands, and end where they stood.
import { describe, expect, it } from 'vitest';
import { lungeAt, STRIKE_AT } from '../src/render/models/motion';

describe('the drive of a blow', () => {
  it('starts and ends at rest', () => {
    expect(lungeAt(0)).toBe(0);
    expect(lungeAt(1)).toBe(0);
    expect(Math.abs(lungeAt(0.999))).toBeLessThan(0.01);
  });
  it('draws back first and is furthest forward as the blow lands', () => {
    expect(lungeAt(0.3)).toBeLessThan(0);
    expect(lungeAt(STRIKE_AT)).toBeCloseTo(1);
    for (let k = 0; k <= 1; k += 0.02) expect(lungeAt(k)).toBeLessThanOrEqual(1);
  });
  it('has no jump', () => {
    for (let k = 0; k < 1; k += 0.01) expect(Math.abs(lungeAt(k + 0.01) - lungeAt(k))).toBeLessThan(0.12);
  });
});
