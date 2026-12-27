// Two doors, two stuck doors or two things to use beside the hero: each is offered by name and side.
import { describe, expect, it } from 'vitest';
import { heroById } from '../src/engine/queries';
import type { DoorState } from '../src/engine/types';
import { t } from '../src/i18n';
import { bashChoices, doorChoices, interactChoices } from '../src/ui/screens/game/disambiguate';
import { BELLFIELD } from './fixtures/quests';
import { sandbox } from './helpers';

describe('which of two', () => {
  const sides = [t('hud.dir.E'), t('hud.dir.S')];
  /** The first hero in the corner of two shut doors, east and south. */
  const cornered = (o: Partial<DoorState> = {}) => {
    const s = sandbox(BELLFIELD);
    const h = heroById(s, s.active);
    for (const [k, d] of [1, 2].entries()) Object.assign(s.doors[k], { x: h.x, y: h.y, d, open: false, secret: false, portcullis: false, ...o });
    return { s, h, ids: [s.doors[0].id, s.doors[1].id] };
  };

  it('doors to open', () => {
    const { s, h, ids } = cornered();
    const doors = doorChoices(s, h);
    expect(doors.map((c) => c.action)).toEqual(ids.map((id) => ({ a: 'door', id })));
    expect(doors.map((c) => c.dir)).toEqual(sides);
  });

  it('stuck doors to break down', () => {
    const { s, h, ids } = cornered({ stuck: true });
    const doors = bashChoices(s, h);
    expect(doors.map((c) => c.action)).toEqual(ids.map((id) => ({ a: 'bash', id })));
    expect(doors.map((c) => c.dir)).toEqual(sides);
  });

  it('chests to open', () => {
    const s = sandbox(BELLFIELD);
    const h = heroById(s, s.active);
    // the middle of room A: open floor on both sides
    [h.x, h.y] = [3, 11];
    for (const [k, x] of [2, 4].entries()) Object.assign(s.chests[k], { x, y: 11, opened: false });
    const uses = interactChoices(s, h);
    expect(uses.map((c) => c.action)).toEqual([0, 1].map((k) => ({ a: 'interact', id: s.chests[k].id })));
    expect(uses.map((c) => c.dir)).toEqual([t('hud.dir.W'), t('hud.dir.E')]);
  });
});
