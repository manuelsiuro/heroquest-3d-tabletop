// Left vertical tool rail + contextual sub-palette for the active tool.

import { useState, type ReactNode } from 'react';
import type { FolkId } from '../../src/content/world/folk';
import type { QuestDef } from '../../src/engine/types';
import type { Quality } from '../../src/render/types';
import type { Selection, ToolId, ToolOptions } from '../core/types';
import { resolvePreviewSpec, resolveSelectionPreviewSpec } from '../runtime/previewCatalog';
import { EdIcon } from './icons';
import { ModelPreview3D } from './ModelPreview3D';
import { ChestPalette, DoorPalette, FurniturePalette, KeyPalette, MonsterPalette, PiecePalette, PropPalette, StartPalette, TerrainPalette, TraderPalette, TrapPalette, TriggerSpawnPalette } from './ObjectPalettes';
import type { PaletteProps } from './paletteParts';
import { FolkPalette, SceneryPalette } from './PlacePalettes';
import { PaintPalette, ShapePalette } from './RoomPalettes';
import { COMMANDS, keyOf, titleOf } from './shortcuts';

/** The rail from top to bottom; names, icons and keys are in shortcuts.ts. */
const TOOLS: Array<{ id: ToolId; sepAfter?: boolean }> = [
  { id: 'select' },
  { id: 'area' },
  { id: 'paint' },
  { id: 'line' },
  { id: 'rect' },
  { id: 'shape' },
  { id: 'fill' },
  { id: 'corridor' },
  { id: 'erase' },
  { id: 'eyedropper' },
  { id: 'measure' },
  { id: 'sight', sepAfter: true },
  { id: 'door' },
  { id: 'monster' },
  { id: 'chest' },
  { id: 'trader' },
  { id: 'folk' },
  { id: 'scenery' },
  { id: 'furniture' },
  { id: 'trap' },
  { id: 'prop' },
  { id: 'terrain' },
  { id: 'piece' },
  { id: 'key', sepAfter: true },
  { id: 'start' },
  { id: 'exit' },
  { id: 'companion' },
  { id: 'triggerSpawn' },
];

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
  onTool(t: ToolId): void;
  onOpts(patch: Partial<ToolOptions>): void;
  onNewBridge(): void;
  /** What the map tools show (MapToolPanel). */
  mapPanel: ReactNode;
}

export function ToolPalette({ quest, who, selection, tool, opts, quality, cacheEpoch, hidePreview, onTool, onOpts, onNewBridge, mapPanel }: ToolPaletteProps) {
  const previewSpec = hidePreview
    ? null
    : tool === 'select'
      ? resolveSelectionPreviewSpec(quest, selection, who)
      : resolvePreviewSpec(tool, opts, quest.biome);

  return (
    <aside className="ed-left" aria-label="Editor tools">
      {/* Vertical Icon Rail */}
      <div className="ed-rail">
        {TOOLS.map((t) => (
          <div key={t.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <button
              type="button"
              className={`ed-rail-btn ${tool === t.id ? 'is-active' : ''}`}
              title={titleOf(`tool.${t.id}`)}
              aria-label={COMMANDS[`tool.${t.id}`].label}
              aria-pressed={tool === t.id}
              onClick={() => onTool(t.id)}
            >
              <EdIcon name={COMMANDS[`tool.${t.id}`].icon ?? 'select'} size={15} />
            </button>
            {t.sepAfter && <div className="ed-rail-sep" />}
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
      </div>
    </aside>
  );
}
