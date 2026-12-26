// The drive of a blow: figures draw back, reach the foe exactly when the blow lands, and end where they stood.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { beatOf, lungeAt, STRIKE_AT } from '../src/render/models/motion';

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
  it('meets an early blow as well', () => {
    expect(lungeAt(0.38, 0.38)).toBeCloseTo(1);
    expect(lungeAt(0.2, 0.38)).toBeLessThan(0);
  });
});

describe('when a clip lands', () => {
  /** A clip of one bone turning through `keys` ([share of the clip, angle]). */
  const clip = (bone: string, keys: Array<[number, number]>) =>
    new THREE.AnimationClip('attack', 0.5, [
      new THREE.QuaternionKeyframeTrack(
        `${bone}.quaternion`,
        keys.map(([k]) => k * 0.5),
        keys.flatMap(([, a]) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a).toArray())
      ),
    ]);
  it('is the end of the fastest stroke', () => {
    expect(beatOf(clip('armR', [[0, 0], [0.42, -2], [0.62, 0.5], [1, 0]]))).toBeCloseTo(0.62, 1);
    expect(beatOf(clip('armR', [[0, 0], [0.24, -2], [0.38, 0], [1, 0]]))).toBeCloseTo(0.38, 1);
  });
  it('is the usual time when only the legs move, or nothing does', () => {
    expect(beatOf(clip('legL', [[0, 0], [0.3, -2], [1, 0]]))).toBe(STRIKE_AT);
    expect(beatOf(clip('armR', [[0, 0], [1, 0]]))).toBe(STRIKE_AT);
  });
});
