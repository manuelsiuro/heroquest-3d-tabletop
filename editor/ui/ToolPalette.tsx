// Left vertical tool rail + contextual sub-palette for the active tool.

import { useState, type ReactNode } from 'react';
import type { FolkId } from '../../src/content/world/folk';
import type { QuestDef } from '../../src/engine/types';
import type { Quality } from '../../src/render/types';
import { TOOL_GROUPS } from '../core/toolGroups';
import type { Selection, ToolId, ToolOptions } from '../core/types';
import { resolvePreviewSpec, resolveSelectionPreviewSpec } from '../runtime/previewCatalog';
import { EdIcon } from './icons';
import { ModelPreview3D } from './ModelPreview3D';
import { EVERY_LOOK, LookPalette } from './LookPalette';
import { ChestPalette, DoorPalette, FurniturePalette, KeyPalette, MonsterPalette, PiecePalette, PropPalette, StartPalette, TerrainPalette, TraderPalette, TrapPalette, TriggerSpawnPalette } from './ObjectPalettes';
import type { PaletteProps } from './paletteParts';
import { FolkPalette, SceneryPalette } from './PlacePalettes';
import { PaintPalette, ShapePalette } from './RoomPalettes';
import { COMMANDS, keyOf, titleOf } from './shortcuts';

/** For the tools without settings. */
const TOOL_HINTS: Partial<Record<ToolId, string>> = {
  erase: 'Click or drag across tiles to remove entities, furniture, traps, or terrain.',
  eyedropper: 'Click any tile or object (or Alt+Click anytime) to sample its type, theme, or preset.',
  exit: 'Click a floor tile to place or move the exit stair. Clicking it again removes it.',
  companion: 'Click a floor tile to place or move the quest companion / prisoner. Clicking it again removes it.',
};

function Palette({ tool, onNewBridge, ...p }: PaletteProps & { tool: ToolId; onNewBridge(): void }) {
  // Kept here, so that it is still there when the tool is taken up again
  const [furnitureSearch, setFurnitureSearch] = useState('');
  const [lookSearch, setLookSearch] = useState(EVERY_LOOK);
  switch (tool) {
    case 'paint':
    case 'line':
      return <PaintPalette {...p} brush />;
    case 'rect':
    case 'fill':
      return <PaintPalette {...p} brush={false} />;
    case 'shape':
      return <ShapePalette {...p} />;
    case 'door':
      return <DoorPalette {...p} />;
    case 'monster':
      return <MonsterPalette {...p} />;
    case 'chest':
      return <ChestPalette {...p} />;
    case 'trader':
      return <TraderPalette {...p} />;
    case 'folk':
      return <FolkPalette {...p} />;
    case 'scenery':
      return <SceneryPalette {...p} />;
    case 'furniture':
      return <FurniturePalette {...p} search={furnitureSearch} onSearch={setFurnitureSearch} />;
    case 'decor':
      return <LookPalette {...p} search={lookSearch} onSearch={setLookSearch} />;
    case 'trap':
      return <TrapPalette {...p} />;
    case 'prop':
      return <PropPalette {...p} />;
    case 'terrain':
      return <TerrainPalette {...p} />;
    case 'piece':
      return <PiecePalette {...p} onNewBridge={onNewBridge} />;
    case 'key':
      return <KeyPalette {...p} />;
    case 'start':
      return <StartPalette {...p} />;
    case 'triggerSpawn':
      return <TriggerSpawnPalette {...p} />;
    default:
      return null;
  }
}

interface ToolPaletteProps {
  quest: QuestDef;
  /** What this chapter calls a villager. */
  who(folk: FolkId): string;
  selection: Selection | null;
  tool: ToolId;
  opts: ToolOptions;
  quality: Quality;
  cacheEpoch: number;
  hidePreview?: boolean;
  /** The tools' names beside their icons. */
  names: boolean;
  onNames(): void;
  /** Back to the map, on a narrow screen. */
  onUseOnMap(): void;
  onTool(t: ToolId): void;
  onOpts(patch: Partial<ToolOptions>): void;
  onNewBridge(): void;
  /** What the map tools show (MapToolPanel). */
  mapPanel: ReactNode;
}

export function ToolPalette({ quest, who, selection, tool, opts, quality, cacheEpoch, hidePreview, names, onNames, onUseOnMap, onTool, onOpts, onNewBridge, mapPanel }: ToolPaletteProps) {
  const previewSpec = hidePreview
    ? null
    : tool === 'select'
      ? resolveSelectionPreviewSpec(quest, selection, who)
      : resolvePreviewSpec(tool, opts, quest.biome);

  return (
    <aside className="ed-left" aria-label="Editor tools">
      <div className={`ed-rail ${names ? 'has-names' : ''}`}>
        <button type="button" className="ed-rail-names" aria-pressed={names} title={names ? 'Icons only' : 'Show the tools’ names'} onClick={onNames}>
          {names ? 'Icons only' : 'Names'}
        </button>
        {TOOL_GROUPS.map((g) => (
          <div key={g.label} className="ed-rail-group" role="group" aria-label={g.label}>
            <div className="ed-rail-label" aria-hidden="true">{g.label}</div>
            {g.tools.map((t) => {
              const { label, icon } = COMMANDS[`tool.${t}`];
              return (
                <button key={t} type="button" className={`ed-rail-btn ${tool === t ? 'is-active' : ''}`} title={titleOf(`tool.${t}`)} aria-label={label} aria-pressed={tool === t} onClick={() => onTool(t)}>
                  <EdIcon name={icon ?? 'select'} size={15} />
                  {names && (
                    <>
                      <span>{label}</span>
                      <kbd>{keyOf(`tool.${t}`)}</kbd>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* Contextual Sub-palette */}
      <div className="ed-subpalette">
        <div className="ed-subpalette-head">
          <span className="ed-subpalette-title">{COMMANDS[`tool.${tool}`].label}</span>
          <span className="ed-mono" style={{ fontSize: '0.625rem', color: 'var(--ed-text-3)' }}>
            {keyOf(`tool.${tool}`)}
          </span>
        </div>
        {previewSpec && (
          <ModelPreview3D
            spec={previewSpec}
            opts={opts}
            quality={quality}
            cacheEpoch={cacheEpoch}
            onOpts={onOpts}
          />
        )}
        <div className="ed-subpalette-body">
          <Palette tool={tool} quest={quest} opts={opts} onOpts={onOpts} onNewBridge={onNewBridge} />
          {mapPanel}

          {TOOL_HINTS[tool] && <div style={{ fontSize: '0.71875rem', color: 'var(--ed-text-2)', lineHeight: 1.5 }}>{TOOL_HINTS[tool]}</div>}
        </div>
        <button type="button" className="ed-btn ed-btn-primary ed-use-on-map" onClick={onUseOnMap}>
          <EdIcon name={COMMANDS[`tool.${tool}`].icon ?? 'fit'} size={16} /> Use on the map
        </button>
      </div>
    </aside>
  );
}
