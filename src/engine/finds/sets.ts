// What a company's finds are to it as a whole: the shared sets it wears between them, the relics it has
// already, and the pieces still missing from the sets it has begun, toward which the draws lean a little.

import type { FindId } from '../../content/finds/finds';
import { isRelic } from '../../content/finds/legends';
import type { Lean } from '../../content/finds/placing';
import { SET_IDS, SETS, setOf, setRule } from '../../content/finds/sets';
import { findsHeld, type FindsOwner } from '../../content/finds/sum';

/** Notes for each hero (in place) which pieces of shared sets the others wear. To call when anybody's gear changed. */
export function linkSets(party: readonly FindsOwner[]) {
  const worn = party.map((h) =>
    Object.values(h.finds.worn).filter((id) => {
      const set = setOf(id);
      return set && setRule(set).shared;
    })
  );
  party.forEach((h, i) => {
    const kin = [...new Set(worn.flatMap((ids, k) => (k === i ? [] : ids)))].sort();
    if (kin.length) h.finds.kin = kin;
    else delete h.finds.kin;
  });
}

/** What the draws of finds know of a company. */
export function leanOf(party: readonly FindsOwner[]): Lean {
  const held = new Set<FindId>(party.flatMap(findsHeld));
  const begun = SET_IDS.map((id): readonly FindId[] => SETS[id].pieces).filter((pieces) => pieces.some((p) => held.has(p)));
  return { never: new Set([...held].filter(isRelic)), toward: new Set(begun.flat().filter((p) => !held.has(p))) };
}
