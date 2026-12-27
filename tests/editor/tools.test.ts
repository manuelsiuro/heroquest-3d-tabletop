import { describe, expect, it } from 'vitest';
import { createBlankChapter } from '../../editor/core/grid';
import { applyTool, INITIAL_OPTS } from '../../editor/core/tools';
import type { ToolId, ToolOptions } from '../../editor/core/types';

const { quest } = createBlankChapter();
const [x, y] = quest.start[0];
const use = (tool: ToolId, opts: Partial<ToolOptions> = {}, q = quest) => applyTool(q, tool, x, y, { ...INITIAL_OPTS, ...opts }, { kind: 'none' });

describe('applyTool', () => {
  it('shows the card of what it put down', () => {
    const res = use('monster', { monsterType: 'orc' });
    expect(res.placed).toEqual({ kind: 'monster', index: quest.monsters.length });
    expect(res.quest.monsters.at(-1)).toMatchObject({ type: 'orc', x, y });
  });

  it('goes on to the next start', () => {
    expect(use('start', { startIndex: 3 })).toMatchObject({ placed: { kind: 'start', index: 3 }, opts: { startIndex: 0 } });
  });

  it('puts the way out down, and takes it up again where it is', () => {
    const { exit: _, ...open } = quest;
    const down = use('exit', {}, open);
    expect(down.selection).toEqual({ kind: 'exit' });
    const up = use('exit', {}, down.quest);
    expect(up.quest.exit).toBeUndefined();
    expect(up.selection).toEqual({ kind: 'none' });
  });

  it('adds to the bridge that is selected', () => {
    const laid = use('piece', { pieceType: 'bridge' }).quest;
    const index = laid.pieces!.length - 1;
    const res = applyTool(laid, 'piece', x + 1, y, { ...INITIAL_OPTS, pieceType: 'bridge' }, { kind: 'piece', index });
    expect(res.placed).toBeUndefined();
    expect(res.quest.pieces![index].tiles).toEqual([[x, y], [x + 1, y]]);
  });

  it('says why nothing was done', () => {
    const res = use('triggerSpawn');
    expect(res.quest).toBe(quest);
    expect(res.said).toMatch(/Add a trigger/);
  });
});
