// The tool palettes for the open air: villagers and scenery.

import { Fragment, useState } from 'react';
import type { ToolOptions } from '../core/types';
import { SCENERY_MAX } from '../../src/scenario/pack';
import { FOLK_CATALOG, folkGroups, SCENERY_CATALOG } from '../core/catalog';
import { byLand, landOfBiome, nearestFirst } from '../core/lands';
import { turned } from '../core/places';
import { SCENERY, type SceneryDef } from '../../src/engine/types';
import { FOLK_IDS, folkFigure, type FolkId } from '../../src/content/world/folk';
import { isOpenAir } from '../runtime/previewCatalog';
import { rem } from '../../src/ui/forge/rem';
import { EdIcon } from './icons';
import { NumberField } from './inspector/fields';
import { PaletteCard, ScrollList, type PaletteProps } from './paletteParts';
import { SceneryIcon } from './sceneryArt';

export const FolkPortrait = ({ id, size = 32 }: { id: FolkId; size?: number }) => (
  <img className="ed-picture" src={`${import.meta.env.BASE_URL}traders/${folkFigure(id)}.webp`} alt="" loading="lazy" draggable={false} style={{ width: rem(size), height: rem(size), borderColor: FOLK_CATALOG[id].color }} />
);

export const FACE_LABELS: Record<NonNullable<SceneryDef['face']>, string> = { S: 'South', W: 'West', N: 'North', E: 'East' };

/** The tool's settings after a quarter turn (Q). */
export function turnScenery(o: ToolOptions): Partial<ToolOptions> {
  const t = turned({ w: o.sceneryW, h: o.sceneryH, face: o.sceneryFace });
  return { sceneryW: t.w, sceneryH: t.h, sceneryFace: t.face };
}

/** The people of the lands as a select's options, village by village. */
export const FolkOptions = ({ among, taken }: { among?: readonly FolkId[]; taken?(id: FolkId): boolean }) =>
  folkGroups('', among).map((g) => (
    <optgroup key={g.label} label={g.label}>
      {g.items.map((id) => (
        <option key={id} value={id} disabled={taken?.(id)}>
          {FOLK_CATALOG[id].label}, {FOLK_CATALOG[id].title}
        </option>
      ))}
    </optgroup>
  ));

export function FolkPalette({ quest, opts, onOpts }: PaletteProps) {
  const [text, setText] = useState('');
  const groups = nearestFirst(folkGroups(text), landOfBiome(quest.biome));
  return (
    <>
      <input
        type="search"
        className="ed-input"
        placeholder={`Search ${FOLK_IDS.length} villagers…`}
        aria-label="Search the villagers by name, trade, village or land"
        value={text}
        onChange={(e) => setText(e.target.value)}
        style={{ minHeight: '1.625rem', fontSize: '0.6875rem' }}
      />
      <ScrollList>
        {groups.map((g) => (
          <Fragment key={g.label}>
            <div className="ed-section-label">{g.label}</div>
            {g.items.map((id) => (
              <PaletteCard
                key={id}
                on={opts.folkId === id}
                onClick={() => onOpts({ folkId: id })}
                picture={<FolkPortrait id={id} />}
                label={FOLK_CATALOG[id].label}
                meta={quest.folk?.some((o) => o.id === id) ? 'On the map: a click moves them' : FOLK_CATALOG[id].title}
              />
            ))}
          </Fragment>
        ))}
        {!groups.length && <div className="ed-hint" role="status">Nobody goes by that.</div>}
      </ScrollList>
      <div className="ed-hint">The heroes walk up to a villager to talk. Each stands on a map once, and nobody can stand on their tile.</div>
    </>
  );
}

export function SceneryPalette({ quest, opts, onOpts }: PaletteProps) {
  return (
    <>
      {!isOpenAir(quest.biome) && <div className="ed-hint ed-hint-warn">Scenery only shows in an open-air setting (Quest tab).</div>}
      <ScrollList>
        {nearestFirst(byLand(SCENERY, (id) => SCENERY_CATALOG[id].land), landOfBiome(quest.biome)).map((g) => (
          <Fragment key={g.land}>
            <div className="ed-section-label">{g.label}</div>
            {g.items.map((id) => {
              const s = SCENERY_CATALOG[id];
              return (
                <PaletteCard
                  key={id}
                  on={opts.sceneryKind === id}
                  onClick={() => onOpts({ sceneryKind: id, sceneryW: s.size[0], sceneryH: s.size[1], sceneryFace: 'S' })}
                  color={s.color}
                  token={<SceneryIcon kind={id} />}
                  label={s.label}
                  meta={`${s.size[0]}×${s.size[1]} · ${s.desc}`}
                />
              );
            })}
          </Fragment>
        ))}
      </ScrollList>
      <div className="ed-field-row-3">
        <NumberField label="W" min={1} max={SCENERY_MAX} value={opts.sceneryW} onChange={(sceneryW) => onOpts({ sceneryW })} />
        <NumberField label="H" min={1} max={SCENERY_MAX} value={opts.sceneryH} onChange={(sceneryH) => onOpts({ sceneryH })} />
        <div className="ed-field">
          <span className="ed-label">Front (Q)</span>
          <button type="button" className="ed-btn" style={{ height: '1.75rem' }} aria-label={`Turn: the front looks ${FACE_LABELS[opts.sceneryFace]}`} onClick={() => onOpts(turnScenery(opts))}>
            <EdIcon name="rotate" size={12} /> {FACE_LABELS[opts.sceneryFace]}
          </button>
        </div>
      </div>
      <div className="ed-hint">Scenery stands on rock. On open ground, the free floor under it becomes rock.</div>
    </>
  );
}
