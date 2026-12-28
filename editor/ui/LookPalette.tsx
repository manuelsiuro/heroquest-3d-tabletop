// The palette of the dungeon scenery: every modelled piece, found by its name, its place and the rooms it suits.

import { useState } from 'react';
import { BELONGS, belongs, findLooks, lookSize, PLACE_CATALOG, PLACEABLE, placeOf } from '../core/looks';
import type { ToolOptions } from '../core/types';
import { EdIcon } from './icons';
import { OptionalSelectField } from './inspector/fields';
import { PaletteCard, ScrollList, type PaletteProps } from './paletteParts';

export interface LookSearch {
  text: string;
  place: keyof typeof PLACE_CATALOG | '';
  where: string;
}
export const EVERY_LOOK: LookSearch = { text: '', place: '', where: '' };

/** Cards shown at once: the rest come with the button below them. */
const PAGE = 60;

export function LookPalette({ opts, onOpts, search, onSearch }: PaletteProps & { search: LookSearch; onSearch(s: LookSearch): void }) {
  const [shown, setShown] = useState(PAGE);
  const change = (patch: Partial<LookSearch>) => {
    setShown(PAGE);
    onSearch({ ...search, ...patch });
  };
  const found = findLooks(search.text, search.place, search.where);
  const place = placeOf(opts.look);
  const backs = place === 'solid' || place === 'wall';
  return (
    <>
      <input
        type="search"
        className="ed-input"
        placeholder={`Search ${PLACEABLE.length} pieces…`}
        aria-label="Search the dungeon scenery"
        value={search.text}
        onChange={(e) => change({ text: e.target.value })}
        style={{ minHeight: '1.625rem', fontSize: '0.6875rem' }}
      />
      <div className="ed-field-row">
        <OptionalSelectField label="Place" none="Any place" value={search.place || undefined} options={(Object.keys(PLACE_CATALOG) as Array<keyof typeof PLACE_CATALOG>).map((id) => [id, PLACE_CATALOG[id].label])} onChange={(p) => change({ place: p ?? '' })} />
        <OptionalSelectField label="Made for" none="All" value={search.where || undefined} options={BELONGS} onChange={(where) => change({ where: where ?? '' })} />
      </div>
      <div className="ed-hint" role="status">
        {found.length === 1 ? '1 piece' : `${found.length} pieces`}
      </div>
      <ScrollList>
        {found.slice(0, shown).map((m) => {
          const p = PLACE_CATALOG[placeOf(m.id)];
          const { w, h } = lookSize(m.id, 0);
          return <PaletteCard key={m.id} on={opts.look === m.id} onClick={() => onOpts({ look: m.id })} color={p.color} token={m.place === 'solid' ? `${w}×${h}` : p.short} label={m.name} meta={belongs(m)} />;
        })}
        {found.length > shown && (
          <button type="button" className="ed-btn" onClick={() => setShown(shown + PAGE)}>
            Show more ({found.length - shown})
          </button>
        )}
      </ScrollList>
      <button type="button" className="ed-btn" onClick={() => onOpts({ lookRot: ((opts.lookRot + 1) % 4) as ToolOptions['lookRot'] })}>
        <EdIcon name="rotate" size={12} /> Turn (Q): {backs ? `back to the ${SIDES[opts.lookRot]}` : `${opts.lookRot * 90}°`}
      </button>
      <div className="ed-hint">{PLACE_CATALOG[place].note}</div>
    </>
  );
}

export const SIDES = ['north', 'east', 'south', 'west'] as const;
