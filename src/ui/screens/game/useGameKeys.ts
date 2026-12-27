// The quest's keyboard, from the key table (hud/keys.ts).
import type { RefObject } from 'react';
import { HERO_ORDER, type HeroClass } from '../../../engine/types';
import type { World } from '../../../render/scene/world';
import { useWindowKeys } from '../../components/hooks';
import type { ActId, Menu } from '../../hud/heroButtons';
import { KEYS } from '../../hud/keys';

export function useGameKeys(o: {
  /** The quest intro or the game menu is up: the board takes no keys. */
  blocked: boolean;
  world: RefObject<World | null>;
  act(id: ActId): void;
  selectHero(id: HeroClass): void;
  /** Opens or closes the spellbook or the belt. */
  toggle(list: NonNullable<Menu>): void;
  inventory(): void;
  /** Opens the level map. */
  levelMap(): void;
  nextView(): void;
  /** Escape: closes the open list, else leaves the target mode, else opens the game menu. */
  escape(): void;
  /** Safe Undo Last Move (Z key). */
  undo?(): void;
}) {
  useWindowKeys((e) => {
    if (e.repeat && !e.code.startsWith('Arrow')) {
      // a held Space that opened a question must not answer it when let go
      if (e.code === 'Space') e.preventDefault();
      return;
    }
    if (o.blocked || document.querySelector('[role="dialog"]:not([data-ask])')) return;
    const tgt = e.target as HTMLElement;
    if (tgt.tagName === 'INPUT' || tgt.tagName === 'SELECT' || tgt.tagName === 'TEXTAREA') return;
    // Space and Enter belong to ANY focused button/control (not only :focus-visible), never to "end turn"
    if (
      (e.code === 'Space' || e.code === 'Enter') &&
      document.activeElement instanceof Element &&
      document.activeElement.closest('button,a,[role="button"],[role="switch"],[role="radio"],[role="menuitem"]')
    )
      return;
    const hero = (KEYS.heroes as readonly string[]).indexOf(e.code);
    if (hero >= 0) {
      e.preventDefault();
      o.selectHero(HERO_ORDER[hero]);
      return;
    }
    const w = o.world.current;
    const [up, left, down, right] = KEYS.pan;
    const [ccw, cw] = KEYS.rotate;
    const [zoomIn, zoomOut] = KEYS.zoom;
    const map: Record<string, () => void> = {
      [KEYS.roll[0]]: () => o.act('roll'),
      [KEYS.attack[0]]: () => o.act('attack'),
      [KEYS.skill[0]]: () => o.act('skill'),
      [KEYS.guard[0]]: () => o.act('guard'),
      [KEYS.treasure[0]]: () => o.act('treasure'),
      [KEYS.traps[0]]: () => o.act('traps'),
      [KEYS.use[0]]: () => o.act('use'),
      [KEYS.trade[0]]: () => o.act('trade'),
      [KEYS.talk[0]]: () => o.act('talk'),
      [KEYS.door[0]]: () => o.act('door'),
      [KEYS.bash[0]]: () => o.act('bash'),
      [KEYS.drink[0]]: () => o.act('drink'),
      [KEYS.inventory[0]]: o.inventory,
      [KEYS.map[0]]: o.levelMap,
      [KEYS.end[0]]: () => o.act('end'),
      [KEYS.spells[0]]: () => o.toggle('spells'),
      [KEYS.belt[0]]: () => o.toggle('belt'),
      [KEYS.camera[0]]: o.nextView,
      [KEYS.cancel[0]]: o.escape,
      [left]: () => w?.pan(-1, 0),
      [right]: () => w?.pan(1, 0),
      [up]: () => w?.pan(0, 1),
      [down]: () => w?.pan(0, -1),
      [ccw]: () => w?.rotate(Math.PI / 8),
      [cw]: () => w?.rotate(-Math.PI / 8),
      [zoomIn]: () => w?.zoom(0.85),
      [zoomOut]: () => w?.zoom(1.18),
      NumpadAdd: () => w?.zoom(0.85),
      NumpadSubtract: () => w?.zoom(1.18),
    };
    if (e.code === 'KeyZ' && !e.altKey && o.undo) {
      e.preventDefault();
      o.undo();
      return;
    }
    const f = map[e.code];
    if (f && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      f();
    }
  });
}
