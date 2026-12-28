// Where the author was when the editor was last closed: the chapter, the inspector's tab, the tool in hand.

import type { ScenarioPack } from '../../src/scenario/pack';
import type { EditorPrefs } from './storage';
import { TOOL_IDS } from './toolGroups';
import type { ToolId } from './types';

export const INSPECTOR_TABS = ['inspect', 'outline', 'quest', 'events', 'cast', 'scenario'] as const;
export type InspectorTab = (typeof INSPECTOR_TABS)[number];

const one = <T extends string>(list: readonly T[], v: unknown, otherwise: T): T => list.find((x) => x === v) ?? otherwise;

/** The place kept in the preferences, as far as it still stands. The chapter belongs to one scenario; nobody comes back with the eraser in hand. */
export function lastPlace(prefs: Partial<EditorPrefs>, pack: ScenarioPack): { chapter: number; tab: InspectorTab; tool: ToolId } {
  const { chapter } = prefs;
  const stands = prefs.pack === pack.id && Number.isInteger(chapter) && chapter! >= 0 && chapter! < pack.chapters.length;
  const tool = one(TOOL_IDS, prefs.tool, 'select');
  return { chapter: stands ? chapter! : 0, tab: one(INSPECTOR_TABS, prefs.tab, 'inspect'), tool: tool === 'erase' ? 'select' : tool };
}
