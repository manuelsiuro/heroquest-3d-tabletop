// The wider work on the map: many objects at once, the piece in hand and the clipboard, turning, locks,
// and the versions kept before anything drastic. The core does each edit; here is when, and what is said.

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { QuestDef } from '../../src/engine/types';
import { digWay, doorsToNeighbours, joinRooms, paintLine, wallOff } from '../core/digging';
import { copyOf, pieceSummary, type Fragment } from '../core/fragment';
import { autoCropMap, mapSize, relayMap, resizeSides, resolveChar } from '../core/grid';
import { duplicate, lay } from '../core/laying';
import { countObjects, inTurn, isObject, mirrored, quarterTurn, refKey, shiftBy, type Tile, type Turn } from '../core/objects';
import { rotateFurniture } from '../core/ops';
import { rotateScenery } from '../core/places';
import { allAlike, boundsOf, clearObjects, moveObjects, objectsIn, objectsInRoom, objectsOf, objectsWhere, removeSelected, selectionOf, turnArea, turnedArea } from '../core/selecting';
import { takeSnapshot } from '../core/snapshots';
import type { Area, LayerFlags, ObjectKind, Selection, ToolId, ToolOptions } from '../core/types';
import type { ScenarioChapter, ScenarioPack } from '../../src/scenario/pack';
import type { BlueprintHandle, MapWork } from './BlueprintCanvas';
import { useHeldPiece } from './useHeldPiece';
import { useLocks } from './useLocks';

interface StudioDeps {
  pack: ScenarioPack;
  chapter: ScenarioChapter;
  selection: Selection;
  tool: ToolId;
  opts: ToolOptions;
  layers: LayerFlags;
  prefs: { hidden?: unknown; locked?: unknown; minimap?: unknown };
  blueprint: RefObject<BlueprintHandle | null>;
  editChapter(change: (c: ScenarioChapter) => ScenarioChapter, coalesceKey?: string): boolean;
  editQuest(change: (q: QuestDef) => QuestDef, coalesceKey?: string): boolean;
  /** Selects, and shows the card. */
  onSelect(sel: Selection): void;
  /** Selects what an edit put down, with the inspector left on its tab. */
  onLaid(sel: Selection): void;
  /** On a phone: the map comes in front. */
  onShowMap(): void;
  onToast(msg: string): void;
}

export interface MenuAt {
  x: number;
  y: number;
  tile: Tile;
}

/** What was copied last; it outlives a change of chapter or scenario. */
let clipboard: Fragment | null = null;

/** Losing more than this many objects at once is worth a version. */
const MANY = 12;
const AUTOMATIC_MS = 5 * 60_000;

/** A turn of what lies in an area about its middle. */
function aboutMiddle(a: Area, how: 'right' | 'mirror'): Turn {
  const turn = how === 'right' ? quarterTurn(a.h) : mirrored(a.w);
  const [dx, dy] = how === 'right' ? [Math.floor((a.w - a.h) / 2), Math.floor((a.h - a.w) / 2)] : [0, 0];
  return inTurn(shiftBy(-a.x, -a.y), turn, shiftBy(a.x + dx, a.y + dy));
}

export function useMapStudio(deps: StudioDeps) {
  const { pack, chapter, selection, prefs } = deps;
  const live = useRef(deps);
  live.current = deps;

  const hand = useHeldPiece(chapter.quest, deps.blueprint);
  const locks = useLocks(prefs, deps.layers, deps.onToast);
  const { held } = hand;
  const { shut } = locks;
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const [minimap, setMinimap] = useState(prefs.minimap !== false);
  const [doorsOpen, setDoorsOpen] = useState(false);

  // A version now and then, while the work goes on
  useEffect(() => {
    const t = setInterval(() => takeSnapshot(live.current.pack, 'Every five minutes', true), AUTOMATIC_MS);
    return () => clearInterval(t);
  }, []);

  /** Keeps the scenario as it is before something drastic. */
  const keepVersion = (name: string) => {
    const res = takeSnapshot(pack, name, true);
    if (!res.ok) deps.onToast(`No version was kept: ${res.reason}.`);
  };

  /** One edit that may be refused; what it gives is selected. */
  const tryEdit = (change: (c: ScenarioChapter) => { chapter?: ScenarioChapter; quest?: QuestDef; selection?: Selection; reason?: string }, coalesceKey?: string): boolean => {
    let res: ReturnType<typeof change> = {};
    const done = deps.editChapter((c) => {
      res = change(c);
      return res.chapter ?? (res.quest && res.quest !== c.quest ? { ...c, quest: res.quest } : c);
    }, coalesceKey);
    if (res.reason) deps.onToast(res.reason);
    if (done && res.selection) deps.onLaid(res.selection);
    return done;
  };

  /** True (and said) when the floors that are selected are locked. */
  const heldFast = () => (selection.kind === 'area' || selection.kind === 'room') && locks.floorsRefused();

  /** An area, or a room that fills its rectangle, as a piece of the map to move. */
  const pieceArea = (): Area | null => {
    if (selection.kind === 'area') return selection;
    if (selection.kind !== 'room') return null;
    return boundsOf(chapter.quest, selection);
  };

  /**
   * Moves objects a step further in one sweep (a drag, or arrow keys in a row), always from where it began:
   * scenery takes the ground it stands on, and what it only passes over must stay as it was.
   */
  const sweep = useRef<{ key: string; from: QuestDef; to: QuestDef; dx: number; dy: number } | null>(null);
  const moveOn = (q: QuestDef, key: string, dx: number, dy: number) => {
    const was = sweep.current?.key === key && sweep.current.to === q ? sweep.current : { from: q, dx: 0, dy: 0 };
    const [sx, sy] = [was.dx + dx, was.dy + dy];
    const res = moveObjects(was.from, objectsOf(was.from, selection), shiftBy(sx, sy));
    if (res.quest) sweep.current = { key, from: was.from, to: res.quest, dx: sx, dy: sy };
    return res;
  };

  /** Moves or turns what is selected. */
  const relocate = (t: Turn, coalesceKey?: string): boolean => {
    if (heldFast()) return true;
    const area = pieceArea();
    if (area)
      return tryEdit((c) => ({ ...turnArea(c.quest, area, t), selection: selection.kind === 'area' ? { kind: 'area', ...turnedArea(area, t) } : undefined }), coalesceKey);
    return tryEdit((c) => moveObjects(c.quest, objectsOf(c.quest, selection), t), coalesceKey);
  };

  /** Takes a piece in hand: over the pointer, or a tile. */
  const hold = (fragment: Fragment, at?: Tile) => {
    hand.take(fragment, at);
    deps.onShowMap();
  };

  const turn = (how: 'right' | 'mirror'): boolean => {
    if (held) {
      hand.turn(how);
      return true;
    }
    if (selection.kind === 'furniture' && how === 'right') return deps.editQuest((q) => rotateFurniture(q, selection.index)) || true;
    if (selection.kind === 'scenery' && how === 'right') {
      if (!deps.editQuest((q) => rotateScenery(q, selection.index))) deps.onToast('There is no room to turn it.');
      return true;
    }
    const box = boundsOf(chapter.quest, selection);
    if (!box || !(selection.kind === 'many' || selection.kind === 'area' || selection.kind === 'room' || isObject(selection))) return false;
    relocate(aboutMiddle(box, how));
    return true;
  };

  const copySelection = (): boolean => {
    const f = copyOf(chapter, selection);
    if (!f) {
      deps.onToast('Select something on the map first.');
      return false;
    }
    clipboard = f;
    deps.onToast(`Copied ${pieceSummary(f)}`);
    return true;
  };

  const drop = () => {
    if (heldFast()) return;
    const lost = objectsOf(chapter.quest, selection).length;
    if (lost > MANY) keepVersion(`Before deleting ${lost} objects`);
    if (deps.editQuest((q) => removeSelected(q, selection))) deps.onSelect({ kind: 'none' });
    else if (selection.kind === 'start' || selection.kind === 'many') deps.onToast('The heroes’ starts stay: a quest needs its four.');
  };

  const actions = {
    hold,
    turn,
    copy: copySelection,
    cut: () => {
      if (!copySelection()) return false;
      drop();
      return true;
    },
    paste: (at?: Tile) => {
      if (clipboard) hold(clipboard, at);
      else deps.onToast('Nothing was copied yet.');
    },
    duplicate: () => {
      if (selection.kind === 'none' || selection.kind === 'tile') return false;
      let notes: string[] = [];
      const done = tryEdit((c) => {
        const res = duplicate(c, selection);
        notes = res.notes ?? [];
        return res;
      });
      if (done) deps.onToast(['Duplicated', ...notes].join('; '));
      return true;
    },
    remove: () => {
      if (selection.kind === 'none' || selection.kind === 'tile') return false;
      drop();
      return true;
    },
    /** What is selected as a piece to keep, or null. */
    piece: () => copyOf(chapter, selection),
    nudge: (dx: number, dy: number): void => {
      if (held) hand.moveBy(dx, dy);
      else if (selection.kind === 'none' || selection.kind === 'tile') deps.blueprint.current?.pan(dx, dy);
      else {
        const key = `nudge:${selection.kind}:${'index' in selection ? selection.index : selection.kind === 'many' ? selection.items.map(refKey).join() : ''}`;
        if (pieceArea()) relocate(shiftBy(dx, dy), key);
        else tryEdit((c) => moveOn(c.quest, key, dx, dy), key);
      }
    },
    putDown: (keep = false): boolean => {
      const piece = hand.current();
      if (!piece) return false;
      if (piece.fragment.quest.map.some((r) => /[^ ]/.test(r)) && locks.floorsRefused()) return true;
      let notes: string[] = [];
      const done = tryEdit((c) => {
        const res = lay(c, piece.fragment, piece.x, piece.y, piece);
        notes = res.notes ?? [];
        return res;
      });
      if (!done) return true;
      if (notes.length) deps.onToast(`Placed: ${notes.join('; ')}.`);
      if (!keep) hand.letGo();
      return true;
    },
    dropHeld: (): boolean => {
      if (held) hand.letGo();
      return Boolean(held);
    },
    selectAll: () => deps.onSelect(selectionOf(objectsWhere(chapter.quest, () => true, shut))),
    selectAlike: () => {
      if (!isObject(selection)) return false;
      deps.onSelect(selectionOf(allAlike(chapter.quest, selection)));
      return true;
    },
    selectKind: (kind: ObjectKind) => deps.onSelect(selectionOf(objectsWhere(chapter.quest, () => true, (k) => k !== kind))),
    selectInside: () => {
      const q = chapter.quest;
      if (selection.kind === 'area') return deps.onSelect(selectionOf(objectsIn(q, selection, shut)));
      const box = boundsOf(q, selection);
      const at = selection.kind === 'room' ? selection.letter : box && q.map[box.y]?.[box.x];
      if (!at || at === '#' || at === '.' || at === ',') return deps.onToast('Select a room, or something in it, first.');
      deps.onSelect(selectionOf(objectsInRoom(q, at, shut)));
    },
    turnMap: (how: 'right' | 'mirror') => {
      deps.editQuest((q) => {
        const { w, h } = mapSize(q);
        return how === 'right' ? relayMap(q, quarterTurn(h), h, w) : relayMap(q, mirrored(w), w, h);
      });
      deps.onSelect({ kind: 'none' });
    },
    crop: () => {
      if (!deps.editQuest((q) => autoCropMap(q, 1))) deps.onToast('There is nothing to crop.');
    },
    wallOff: () => {
      if (selection.kind !== 'area') return deps.onToast('Select an area first (A).');
      tryEdit((c) => {
        const res = wallOff(c.quest, selection);
        return 'reason' in res ? res : { quest: res.quest, selection: { kind: 'room', letter: res.letter } };
      });
    },
    doorsRound: () => {
      if (selection.kind !== 'room') return deps.onToast('Select a room first.');
      if (!deps.editQuest((q) => doorsToNeighbours(q, selection.letter))) deps.onToast('It has a door to every neighbour already.');
    },
    joinRooms: (from: string, into: string) => {
      if (deps.editQuest((q) => joinRooms(q, from, into))) deps.onSelect({ kind: 'room', letter: into });
    },
    clearObjects: () => {
      if (selection.kind !== 'area') return deps.onToast('Select an area first (A).');
      keepVersion('Before clearing an area');
      deps.editQuest((q) => clearObjects(q, selection));
    },
  };

  const work: MapWork = {
    held,
    hidden: locks.hidden as ReadonlySet<ObjectKind>,
    doorsOpen,
    minimap,
    shut,
    onMoveMany: (dx, dy, stroke) => {
      let moved = false;
      deps.editQuest((q) => {
        const res = moveOn(q, stroke, dx, dy);
        moved = Boolean(res.quest);
        return res.quest ?? q;
      }, stroke);
      return moved;
    },
    onMoveArea: (dx, dy) => relocate(shiftBy(dx, dy)),
    onHeldAt: hand.moveTo,
    onPutDown: actions.putDown,
    onDropHeld: hand.letGo,
    onLine: (from, to) => {
      const { opts } = deps;
      if (locks.refuses('line')) return;
      deps.editQuest((q) => paintLine(q, ...from, ...to, resolveChar(opts.paintTarget, opts.roomLetter), opts.brushSize, opts.paintTarget === 'room' ? opts.roomTheme : undefined));
    },
    onCorridor: (way) => {
      if (locks.refuses('corridor')) return;
      if (way.path) deps.editQuest((q) => digWay(q, way.path));
      else deps.onToast(way.reason);
    },
    onSides: (sides) => {
      if (locks.floorsRefused()) return;
      const lost = countObjects(chapter.quest) - countObjects(resizeSides(chapter.quest, sides));
      if (lost > MANY) keepVersion(`Before cutting ${lost} objects off`);
      if (deps.editQuest((q) => resizeSides(q, sides)) && lost > 0) deps.onToast(`${lost} object${lost > 1 ? 's' : ''} went with the edge; undo brings them back.`);
      deps.onSelect({ kind: 'none' });
    },
    onMenu: (x, y, tile) => setMenu({ x, y, tile }),
  };

  return {
    ...actions,
    work,
    held,
    setHeldOption: hand.setOption,
    menu,
    closeMenu: useCallback(() => setMenu(null), []),
    hidden: locks.hidden,
    locked: locks.locked,
    toggleHidden: locks.toggleHidden,
    toggleLocked: locks.toggleLocked,
    refuses: locks.refuses,
    minimap,
    toggleMinimap: () => setMinimap((v) => !v),
    doorsOpen,
    setDoorsOpen,
    keepVersion,
  };
}
export type MapStudio = ReturnType<typeof useMapStudio>;
