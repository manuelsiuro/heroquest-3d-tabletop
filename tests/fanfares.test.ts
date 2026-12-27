import { describe, expect, it } from 'vitest';
import { createFanfares, FANFARES, LATEST } from '../src/game/fanfares';
import { SOUNDS } from '../src/game/sounds';

describe('fanfares', () => {
  it('names sounds that exist', () => {
    for (const name of Object.keys(FANFARES)) expect(SOUNDS[name], name).toBeDefined();
  });

  it('play one after the other: a find on the results waits for the relic', () => {
    const ask = createFanfares();
    expect(ask('find_peerless', 10)).toBe(0);
    expect(ask('find_renowned', 10.2)).toBeCloseTo(FANFARES.find_peerless - 0.2);
    // a third waits for both
    expect(ask('levelUp', 10.2)).toBeCloseTo(FANFARES.find_peerless + FANFARES.find_renowned - 0.2);
  });

  it('are heard once when asked for twice, and again later', () => {
    const ask = createFanfares();
    expect(ask('find_peerless', 0)).toBe(0);
    expect(ask('find_peerless', 0.2)).toBeNull();
    expect(ask('find_peerless', FANFARES.find_peerless)).toBe(0);
  });

  it('are left out when they would come too late', () => {
    const ask = createFanfares();
    ask('defeat', 0);
    ask('victory', 0);
    expect(FANFARES.defeat + FANFARES.victory).toBeGreaterThan(LATEST);
    expect(ask('boss', 0)).toBeNull();
  });

  it('never hold back another effect', () => {
    const ask = createFanfares();
    ask('victory', 0);
    expect(ask('hit', 0.1)).toBe(0);
    expect(ask('click', 0.1)).toBe(0);
  });
});
