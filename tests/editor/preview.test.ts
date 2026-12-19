import { describe, expect, it } from 'vitest';
import type { ToolId, ToolOptions } from '../../editor/core/types';
import {
  hasModelPreview,
  MODEL_PREVIEW_TOOLS,
  previewSpecKey,
  resolvePreviewSpec,
} from '../../editor/runtime/previewCatalog';

const BASE_OPTS: ToolOptions = {
  paintTarget: 'room',
  roomLetter: 'A',
  roomTheme: 'hall',
  brushSize: 1,
  shape: 'circle',
  shapeW: 7,
  shapeH: 7,
  shapeVariant: 0,
  doorPreset: 'locked',
  doorLock: 'brass',
  monsterType: 'orc',
  monsterBoss: true,
  chestGold: 50,
  chestKind: 'ornate',
  furnitureType: 'table',
  furnitureW: 2,
  furnitureH: 1,
  furnitureRot: 1,
  trapType: 'spear',
  propType: 'ward_altar',
  terrainType: 'water',
  pieceType: 'barrel',
  pieceDoor: '',
  keyColor: 'bone',
  startIndex: 2,
  activeTriggerId: null,
};

const NON_3D_TOOLS: ToolId[] = [
  'select',
  'paint',
  'rect',
  'shape',
  'fill',
  'erase',
  'eyedropper',
  'triggerSpawn',
];

describe('editor/runtime/previewCatalog', () => {
  it('identifies all 12 3D-model tools and excludes 8 non-3D tools', () => {
    expect(MODEL_PREVIEW_TOOLS).toHaveLength(12);
    for (const t of MODEL_PREVIEW_TOOLS) {
      expect(hasModelPreview(t)).toBe(true);
      const spec = resolvePreviewSpec(t, BASE_OPTS);
      expect(spec).not.toBeNull();
      expect(spec!.title.length).toBeGreaterThan(0);
      expect(spec!.badge.length).toBeGreaterThan(0);
      expect(previewSpecKey(spec!).length).toBeGreaterThan(0);
    }
    for (const t of NON_3D_TOOLS) {
      expect(hasModelPreview(t)).toBe(false);
      expect(resolvePreviewSpec(t, BASE_OPTS)).toBeNull();
    }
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

    const furn = resolvePreviewSpec('furniture', BASE_OPTS);
    expect(furn?.badge).toBe('2×1');
    expect(previewSpecKey(furn!)).toBe('furniture:table:2x1:1');

    const start = resolvePreviewSpec('start', BASE_OPTS);
    expect(start?.kind === 'start' && start.hero).toBe('ranger');
    expect(start?.badge).toBe('SLOT 3');
  });
});
