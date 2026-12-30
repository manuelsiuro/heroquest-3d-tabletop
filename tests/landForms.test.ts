// The shape of the land round an open-air board (render/scene/landForms.ts).
import { expect, it } from 'vitest';
import type { Board } from '../src/engine/board';
import { BEYOND, landHeights } from '../src/render/scene/landForms';

// where x and y are below 0 the wave of the dunes went below 0 too: crests thirteen tiles tall over the far corner
it('dunes are as high on every side of the board', () => {
  const [w, h] = [24, 20];
  const region = Array.from({ length: w * h }, (_, i) => (Math.hypot((i % w) - 12, Math.floor(i / w) - 10) < 3 ? 0 : -1));
  const at = landHeights({ w, h, region } as unknown as Board, new Uint8Array(w * h), { form: 'dunes', skin: 'sand', bank: 0.26, hill: 1.9, low: '', high: '', steep: '' }, 7);
  const top = (x0: number, x1: number) => {
    let most = 0;
    for (let y = -BEYOND; y < h + BEYOND; y += 0.25) for (let x = x0; x < x1; x += 0.25) most = Math.max(most, at(x, y));
    return most;
  };
  expect(top(-BEYOND, 0)).toBeLessThan(top(w, w + BEYOND) * 1.2);
});
