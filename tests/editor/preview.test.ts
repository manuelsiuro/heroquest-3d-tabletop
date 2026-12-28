import { describe, expect, it } from 'vitest';
import type { ToolId, ToolOptions } from '../../editor/core/types';
import {
  previewSpecKey,
  resolvePreviewSpec,
  resolveSelectionPreviewSpec,
} from '../../editor/runtime/previewCatalog';
import { createBlankQuest } from '../../editor/core/grid';

const BASE_OPTS: ToolOptions = {
  paintTarget: 'room',
  roomLetter: 'G',
  roomTheme: 'forge',
  brushSize: 2,
  shape: 'circle',
  shapeW: 7,
  shapeH: 7,
  shapeVariant: 1,
  doorPreset: 'locked',
  doorLock: 'brass',
  monsterType: 'orc',
  monsterBoss: true,
  monsterFixed: false,
  monsterBand: '',
  chestGold: 50,
  chestKind: 'ornate',
  chestBounty: false,
  traderType: 'jeweller',
  folkId: 'reeve',
  sceneryKind: 'inn',
  sceneryW: 5,
  sceneryH: 4,
  sceneryFace: 'E',
  furnitureType: 'table',
  furnitureW: 2,
  furnitureH: 1,
  furnitureRot: 1,
  look: 'bier',
  lookRot: 0,
  doorLook: '',
  furnitureLook: '',
  trapLook: '',
  trapType: 'spear',
  propType: 'ward_altar',
  terrainType: 'water',
  pieceType: 'barrel',
  pieceDoor: '',
  keyColor: 'bone',
  startIndex: 2,
  activeTriggerId: null,
};

const MODEL_TOOLS: ToolId[] = [
  'paint', 'rect', 'shape', 'fill', 'door', 'monster', 'chest', 'trader', 'folk', 'scenery',
  'furniture', 'trap', 'prop', 'terrain', 'piece', 'key', 'start', 'exit', 'companion', 'triggerSpawn',
];

const NON_3D_TOOLS: ToolId[] = [
  'select',
  'erase',
  'eyedropper',
];

describe('editor/runtime/previewCatalog', () => {
  it('has a named model for each tool that makes something, and none for the others', () => {
    for (const t of MODEL_TOOLS) {
      const spec = resolvePreviewSpec(t, BASE_OPTS, 'catacomb');
      expect(spec).not.toBeNull();
      expect(spec!.title.length).toBeGreaterThan(0);
      expect(spec!.badge.length).toBeGreaterThan(0);
      expect(previewSpecKey(spec!).length).toBeGreaterThan(0);
    }
    for (const t of NON_3D_TOOLS) {
      expect(resolvePreviewSpec(t, BASE_OPTS, 'catacomb')).toBeNull();
    }
  });

  it('produces biome-aware surface specs for fill, paint, and rect', () => {
    const fillRoom = resolvePreviewSpec('fill', BASE_OPTS, 'forge');
    expect(fillRoom?.kind).toBe('surface');
    expect(fillRoom?.title).toBe('Forge Room G');
    expect(previewSpecKey(fillRoom!)).toBe('surface:room:forge:forge');

    const fillHall = resolvePreviewSpec('fill', { ...BASE_OPTS, paintTarget: 'corridor' }, 'flooded');
    expect(fillHall?.kind).toBe('surface');
    expect(fillHall?.badge).toBe('HALL');
    expect(previewSpecKey(fillHall!)).toBe('surface:corridor:forge:flooded');

    const fillRock = resolvePreviewSpec('fill', { ...BASE_OPTS, paintTarget: 'rock' }, 'cavern');
    expect(fillRock?.kind).toBe('surface');
    expect(fillRock?.badge).toBe('ROCK');
    expect(previewSpecKey(fillRock!)).toBe('surface:rock:forge:cavern');

    const shape = resolvePreviewSpec('shape', BASE_OPTS, 'ruin');
    expect(shape?.kind).toBe('shape');
    expect(shape?.badge).toBe('7×7');
    expect(previewSpecKey(shape!)).toBe('shape:circle:7x7:v1:forge:ruin');
  });

  it('produces specific badges and keys reflecting current tool options', () => {
    const door = resolvePreviewSpec('door', BASE_OPTS);
    expect(door?.kind).toBe('door');
    expect(door?.badge).toBe('brass');
    expect(previewSpecKey(door!)).toBe('door:locked:brass');

    const mon = resolvePreviewSpec('monster', BASE_OPTS);
    expect(mon?.kind).toBe('monster');
    expect(mon?.badge).toBe('BOSS');
    expect(previewSpecKey(mon!)).toBe('monster:orc:1');

    expect(resolvePreviewSpec('monster', { ...BASE_OPTS, monsterType: 'trembling_ooze', monsterBoss: false })?.badge).toMatch(/^TIER [1-5]$/);
    expect(previewSpecKey(resolvePreviewSpec('trader', BASE_OPTS)!)).toBe('trader:jeweller');

    const furn = resolvePreviewSpec('furniture', BASE_OPTS);
    expect(furn?.badge).toBe('2×1');
    expect(previewSpecKey(furn!)).toBe('furniture:table:2x1:1');

    const start = resolvePreviewSpec('start', BASE_OPTS);
    expect(start?.kind === 'start' && start.hero).toBe('ranger');
    expect(start?.badge).toBe('SLOT 3');

    const terrain = resolvePreviewSpec('terrain', BASE_OPTS, 'forge');
    expect(terrain?.kind).toBe('terrain');
    expect(previewSpecKey(terrain!)).toBe('terrain:water:2:forge');

    const q = createBlankQuest();
    expect(resolveSelectionPreviewSpec(q, { kind: 'monster', index: 0 })?.kind).toBe('monster');
    expect(resolveSelectionPreviewSpec(q, { kind: 'door', index: 0 })?.kind).toBe('door');
    expect(resolveSelectionPreviewSpec(q, { kind: 'room', letter: 'A' })?.kind).toBe('surface');
    expect(resolveSelectionPreviewSpec(q, { kind: 'tile', x: 2, y: 2 })).toBeNull();
  });
});
