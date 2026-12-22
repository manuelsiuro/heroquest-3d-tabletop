// What a trader on a quest's map (GameState.traders) stands on and next to: a worn rug, and a small
// crate with a lit candle behind them. It tells them from a foe at a glance, and it hangs on the
// figure's root, so it turns, shows and fades with them. Built like a set piece (pieceKit.ts).

import * as THREE from 'three';
import type { TraderId } from '../../content/traders';
import type { Quality } from '../types';
import { rugTexture } from './decorMore';
import { addCandle, box, cached, instance, mtx, rbox, T } from './kit';
import { cachedGeo, cachedMat } from './kitCache';
import { base, disposeBase, flamesOf, type SetPiece, tickBase } from './pieceKit';

/** The rug under each trader (decorMore.ts RUGS: red, blue, green). */
const RUG: Record<TraderId, number> = { smith: 0, apothecary: 2, jeweller: 1, scribe: 0, peddler: 2 };
/** The crate: its side, and where it stands behind the figure's base, inside the tile. */
const CRATE = 0.17;
const AT = -0.385;

export function createTraderStall(id: TraderId, quality: Quality): SetPiece {
  const b = base('stall');
  const { parts, data } = cached('sp:stall', quality, (k) => {
    k.push(mtx(AT, 0, AT, 0, 0.12, 0));
    k.add('woodLight', T(rbox(k, CRATE - 0.012, CRATE - 0.012, CRATE - 0.012, 0.005), 0, CRATE / 2, 0), { uv: 2.4 });
    const w = 0.018;
    const e = (CRATE - w) / 2;
    for (const p of [-e, e])
      for (const q of [-e, e]) {
        k.add('wood', T(box(CRATE, w, w), 0, CRATE / 2 + p, q));
        k.add('wood', T(box(w, CRATE, w), p, CRATE / 2, q), { swap: true });
        k.add('wood', T(box(w, w, CRATE), p, CRATE / 2 + q, 0));
      }
    k.pop();
    return addCandle(k, AT, CRATE, AT, 0.07, 0.02);
  });
  instance(parts, b.root);
  flamesOf(b, [data], b.root);

  const rug = new THREE.Mesh(
    cachedGeo('sp:stall_rug', () => new THREE.PlaneGeometry(0.98, 1.2).rotateX(-Math.PI / 2)),
    // the texture's rug fills two thirds of its height; alphaTest cuts the fringe
    cachedMat(`sp:stall_rug:${RUG[id]}`, () => new THREE.MeshStandardMaterial({ map: rugTexture(RUG[id]), alphaTest: 0.5, roughness: 0.95 })),
  );
  rug.position.y = 0.008;
  rug.receiveShadow = true;
  b.root.add(rug);

  return {
    root: b.root,
    // over the shoulder rather than at the wick, where it would burn the figure's back white
    light: { position: new THREE.Vector3(AT * 0.8, 1.45, 0.3), color: 0xffb45e, intensity: 1.3, flicker: 0.35 },
    update: (dt, t) => tickBase(b, dt, t),
    dispose: () => disposeBase(b),
  };
}
