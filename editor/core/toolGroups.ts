// The tools as the rail shows them, by what they are for.

import type { ToolId } from './types';

export const TOOL_GROUPS: ReadonlyArray<{ label: string; tools: readonly ToolId[] }> = [
  { label: 'Select', tools: ['select', 'area', 'eyedropper'] },
  { label: 'Draw', tools: ['paint', 'line', 'rect', 'fill', 'shape', 'corridor', 'terrain', 'door', 'erase'] },
  { label: 'Objects', tools: ['monster', 'chest', 'trader', 'folk', 'companion', 'furniture', 'decor', 'trap', 'prop', 'piece', 'key', 'scenery', 'triggerSpawn'] },
  { label: 'In and out', tools: ['start', 'exit'] },
  { label: 'Measure', tools: ['measure', 'sight'] },
];
export const TOOL_IDS: readonly ToolId[] = TOOL_GROUPS.flatMap((g) => g.tools);
