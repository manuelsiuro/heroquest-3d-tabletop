// Finding one's way in the editor: every tool is on the rail once, and the last place is come back to while it stands.
import { describe, expect, it } from 'vitest';
import { addChapter } from '../../editor/core/chapters';
import { createBlankScenario } from '../../editor/core/grid';
import { lastPlace } from '../../editor/core/lastPlace';
import { TOOL_IDS } from '../../editor/core/toolGroups';
import { COMMAND_IDS } from '../../editor/ui/shortcuts';

describe('editor/core/toolGroups', () => {
  it('has every tool once', () => {
    const tools = COMMAND_IDS.filter((id) => id.startsWith('tool.')).map((id) => id.slice(5));
    expect([...TOOL_IDS].sort()).toEqual(tools.sort());
  });
});

describe('editor/core/lastPlace', () => {
  const pack = addChapter(createBlankScenario());
  const start = { chapter: 0, tab: 'inspect', tool: 'select' };

  it('comes back to the chapter, the tab and the tool', () => {
    expect(lastPlace({ pack: pack.id, chapter: 1, tab: 'quest', tool: 'monster' }, pack)).toEqual({ chapter: 1, tab: 'quest', tool: 'monster' });
  });

  it('starts anew where the place is gone', () => {
    expect(lastPlace({}, pack)).toEqual(start);
    expect(lastPlace({ pack: 'another', chapter: 1 }, pack)).toEqual(start);
    for (const chapter of [2, -1, 0.5, Number.NaN]) expect(lastPlace({ pack: pack.id, chapter }, pack).chapter).toBe(0);
    expect(lastPlace({ tab: 'gone', tool: 'gone' }, pack)).toEqual(start);
    expect(lastPlace({ chapter: '1' as unknown as number, pack: pack.id }, pack).chapter).toBe(0);
  });

  it('does not come back with the eraser in hand', () => {
    expect(lastPlace({ tool: 'erase' }, pack).tool).toBe('select');
  });
});
