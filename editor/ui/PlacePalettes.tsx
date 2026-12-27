// The tool palettes for the open air: villagers and scenery.

import type { ToolOptions } from '../core/types';
import { SCENERY_MAX } from '../../src/scenario/pack';
import { FOLK_CATALOG, FOLK_IDS, SCENERY_CATALOG } from '../core/catalog';
import { turned } from '../core/places';
import { SCENERY, type QuestDef, type SceneryDef } from '../../src/engine/types';
import { folkFigure, type FolkId } from '../../src/content/world/folk';
import { isOpenAir } from '../runtime/previewCatalog';
import { rem } from '../../src/ui/forge/rem';
import { EdIcon } from './icons';
import { NumberField } from './inspector/fields';
import { SceneryIcon } from './sceneryArt';

interface PaletteProps {
  quest: QuestDef;
  opts: ToolOptions;
  onOpts(patch: Partial<ToolOptions>): void;
}

export const FolkPortrait = ({ id, size = 32 }: { id: FolkId; size?: number }) => (
  <img className="ed-picture" src={`${import.meta.env.BASE_URL}traders/${folkFigure(id)}.webp`} alt="" loading="lazy" draggable={false} style={{ width: rem(size), height: rem(size), borderColor: FOLK_CATALOG[id].color }} />
);

export const FACE_LABELS: Record<NonNullable<SceneryDef['face']>, string> = { S: 'South', W: 'West', N: 'North', E: 'East' };

/** The tool's settings after a quarter turn (Q). */
export function turnScenery(o: ToolOptions): Partial<ToolOptions> {
  const t = turned({ w: o.sceneryW, h: o.sceneryH, face: o.sceneryFace });
  return { sceneryW: t.w, sceneryH: t.h, sceneryFace: t.face };
}

/** The same for furniture, whose footprint turns with it. */
export const turnFurniture = (o: ToolOptions): Partial<ToolOptions> => ({
  furnitureW: o.furnitureH,
  furnitureH: o.furnitureW,
  furnitureRot: ((o.furnitureRot + 1) % 4) as ToolOptions['furnitureRot'],
});

export function FolkPalette({ quest, opts, onOpts }: PaletteProps) {
  return (
    <div className="ed-palette-list">
      {FOLK_IDS.map((id) => {
        const f = FOLK_CATALOG[id];
        const here = quest.folk?.some((o) => o.id === id);
        return (
          <button key={id} type="button" className={`ed-palette-card ${opts.folkId === id ? 'is-on' : ''}`} aria-pressed={opts.folkId === id} onClick={() => onOpts({ folkId: id })}>
            <FolkPortrait id={id} />
            <span style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600 }}>{f.label}</div>
              <div className="ed-palette-card-meta">{here ? 'On the map: a click moves them' : `${f.title} · ${f.home}`}</div>
            </span>
          </button>
        );
      })}
      <div className="ed-hint">The heroes walk up to a villager to talk. Each stands on a map once, and nobody can stand on their tile.</div>
    </div>
  );
}

export function SceneryPalette({ quest, opts, onOpts }: PaletteProps) {
  return (
    <>
      {!isOpenAir(quest.biome) && <div className="ed-hint ed-hint-warn">Scenery only shows in an open-air setting: village, forest, peaks or streets (Quest tab).</div>}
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
      <div className="ed-palette-list">
        {SCENERY.map((id) => {
          const s = SCENERY_CATALOG[id];
          return (
            <button
              key={id}
              type="button"
              className={`ed-palette-card ${opts.sceneryKind === id ? 'is-on' : ''}`}
              aria-pressed={opts.sceneryKind === id}
              onClick={() => onOpts({ sceneryKind: id, sceneryW: s.size[0], sceneryH: s.size[1], sceneryFace: 'S' })}
            >
              <span className="ed-palette-token" style={{ background: s.color }}>
                <SceneryIcon kind={id} />
              </span>
              <span style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600 }}>{s.label}</div>
                <div className="ed-palette-card-meta">
                  {s.size[0]}×{s.size[1]} · {s.desc}
                </div>
              </span>
            </button>
          );
        })}
      </div>
      <div className="ed-hint">Scenery stands on rock. On open ground, the free floor under it becomes rock.</div>
    </>
  );
}
