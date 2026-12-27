// The pointer over the board: the tips of the ground under it, and what a tap does (pick.ts says what
// it means; a tap to confirm or one that could hurt the company asks first).
import { useCallback, useRef, type Dispatch, type PointerEvent, type RefObject, type SetStateAction } from 'react';
import { devBridge } from '../../../dev/bridge';
import { activeHero, boardOfState, questOf } from '../../../engine/queries';
import { disarmer, trapInWay } from '../../../engine/travel';
import type { Action, GameState, PieceState } from '../../../engine/types';
import { audio } from '../../../game/audio';
import type { Settings } from '../../../game/settings';
import { t } from '../../../i18n';
import type { PickResult } from '../../../render/scene/world';
import { interactKind } from '../../hud/heroButtons';
import { groundTipAt } from '../../hud/GroundTip';
import { captiveName, tr } from '../../text';
import { interactChoices, type DisambigOption } from './disambiguate';
import type { Mode } from './modes';
import { pickOutcome, whyNothing, type Met } from './pick';
import type { QuestTable } from './useQuestPlay';

/** Hover or touch tap inspector: tile, screen coords, and whether it was opened by touch. */
export interface GroundTipAt {
  tile: number;
  x: number;
  y: number;
  touch?: boolean;
  /** Opened from a button, not from the board: it may cover the tile, never a panel. */
  panel?: boolean;
  /** Why the tap on it did nothing, in words. */
  why?: string;
  /** The blow a second tap on the same foe strikes. */
  strike?: Strike;
}

type Strike = Extract<Action, { a: 'attack' }>;

/** Tap to confirm: the walk (its tile) waiting for a yes, and whoever stands at its end. */
export interface PendingMove {
  tile: number;
  action: Action;
  met?: Met;
}

/** A tap's word for the player; those about the exit name what must be brought out, those about a trap in the way to `tile` who can disarm it. */
const tapWord = (s: GameState, key: string, tile: number | null) => {
  const o = questOf(s).objective;
  const trap = tile != null && trapInWay(s, activeHero(s), tile);
  const who = trap && disarmer(s);
  return t(key, {
    relic: o.kind === 'retrieve' ? t(`relic.${o.relic}`) : '',
    name: o.kind === 'rescue' ? tr(captiveName(s)) : '',
    trap: trap ? t('hud.trapLabel', { type: t(`trap.${trap.type}`) }) : '',
    hero: who ? t(`hero.${who.id}.name`) : '',
  });
};

export function usePicking(
  table: QuestTable,
  o: {
    root: RefObject<HTMLElement | null>;
    settings: RefObject<Settings>;
    mode: Mode;
    /** What the target mode can pick. */
    targets: string[];
    /** The quest intro or the game menu is up: the board takes no taps. */
    blocked: boolean;
    pendingMove: PendingMove | null;
    groundTip: GroundTipAt | null;
    setHover(tile: number | null): void;
    setGroundTip: Dispatch<SetStateAction<GroundTipAt | null>>;
    setPendingMove(m: PendingMove | null): void;
    setChoices(c: DisambigOption[]): void;
    leaveMode(): void;
    /** Deals with someone beside the hero. */
    meet(met: Met): void;
  }
) {
  const { dispatch, showToast } = table;
  const pointer = useRef({ x: 0, y: 0 });
  const pointerType = useRef<string>('mouse');
  const armed = useRef<{ id: string; at: number } | null>(null);

  const tipShown = useRef(o.groundTip);
  tipShown.current = o.groundTip;
  const { settings, setGroundTip } = o;

  /** Strikes a foe. A finger sees the odds first, and strikes with a second tap: a mouse has seen them already. */
  const strike = useCallback(
    (a: Strike, shown = tipShown.current?.strike) => {
      const s = table.state();
      const foe = s.monsters.find((m) => m.id === a.target);
      if (!foe || pointerType.current === 'mouse' || !settings.current.strikeConfirm || shown?.target === a.target) return void dispatch(a);
      audio.play('click');
      setGroundTip({ tile: foe.y * boardOfState(s).w + foe.x, ...pointer.current, touch: true, strike: a });
    },
    [dispatch, setGroundTip, settings, table]
  );

  /** Carries out a tap's action; a walk to someone's side ends in dealing with them. */
  const walk = async (a: Action, met?: Met) => {
    if (a.a === 'travel') await table.travel(a);
    else await dispatch(a);
    if (met) o.meet(met);
  };

  /**
   * A tap that could hurt or strand the company (a chandelier, a bridge, a barrel with a hero in its
   * blast): the first tap says what a second one would do.
   */
  const confirmTap = (piece: PieceState, action: Action) => {
    const a = armed.current;
    if (a && a.id === piece.id && Date.now() - a.at < 4000) {
      armed.current = null;
      void dispatch(action);
      return;
    }
    armed.current = { id: piece.id, at: Date.now() };
    const label = piece.type === 'barrel' ? t('act.attack') : t(`act.${interactKind(table.state(), { id: piece.id, kind: piece.type })}`);
    showToast(t('hud.confirmTap', { act: label }));
  };

  /** Ground with a rule of its own, on a tile the party has seen: its name and rule by the pointer. */
  const onHover = (tile: number | null) => {
    const s = table.state();
    o.setHover(tile);
    const ruled = tile != null && s.explored[tile] === 1 && groundTipAt(s, tile) != null;
    o.setGroundTip((g) => (!ruled ? null : g && g.tile === tile ? g : { tile, ...pointer.current }));
  };

  /** A tap that does nothing says why; a finger on a tile with something to tell opens its tip. */
  const onNothing = (s: GameState, p: PickResult) => {
    const about = pointerType.current !== 'mouse' && p.tile != null && s.explored[p.tile] === 1 ? groundTipAt(s, p.tile) : null;
    if (about) {
      const why = whyNothing(s, o.mode, about.foe ? { ...p, figure: `monster:${about.foe.id}` } : p);
      // the tip is about this one foe, not about any
      o.setGroundTip({ tile: p.tile!, ...pointer.current, touch: true, why: why ? tapWord(s, why === 'err.noTarget' ? 'err.badTarget' : why, p.tile) : undefined });
      return;
    }
    o.setGroundTip(null);
    const why = whyNothing(s, o.mode, p);
    if (why) showToast(tapWord(s, why, p.tile));
  };

  const onTap = (p: PickResult) => {
    const s = table.state();
    if (import.meta.env.DEV && devBridge.pick?.(p)) return;
    if (table.travelling()) return table.stopTravel();
    if (table.busy() || s.phase !== 'heroes' || o.blocked) return;
    const out = pickOutcome(s, o.mode, o.targets, p);
    // a finger's tip closes with the next tap, whatever that one does
    const shown = o.groundTip?.strike;
    if (pointerType.current !== 'mouse') o.setGroundTip(null);
    if (!out) onNothing(s, p);
    else if ('dispatch' in out) {
      if ((out.dispatch.a === 'move' || out.dispatch.a === 'travel') && o.settings.current.tapToConfirm) {
        const tile = out.dispatch.y * boardOfState(s).w + out.dispatch.x;
        if (o.pendingMove?.tile !== tile) {
          o.setPendingMove({ tile, action: out.dispatch, met: out.met });
          audio.play('click');
          return;
        }
        o.setPendingMove(null);
      }
      if (out.say) showToast(tapWord(s, out.say, p.tile));
      if (out.dispatch.a === 'attack') strike(out.dispatch, shown);
      else void walk(out.dispatch, out.met);
    } else if ('met' in out) {
      audio.play('click');
      o.meet(out.met);
    } else if ('tip' in out) o.setGroundTip({ tile: out.tip, ...pointer.current, touch: true });
    else if ('choose' in out) {
      const list = interactChoices(s, activeHero(s)).filter((c) => out.choose.includes(c.id));
      if (list.length === 1) void dispatch(list[0].action);
      else if (list.length > 1) {
        o.setChoices(list);
        audio.play('click');
      }
    } else if ('confirm' in out) confirmTap(out.confirm, out.action);
    else if ('cancelMode' in out) o.leaveMode();
    else {
      showToast(tapWord(s, out.toast, p.tile));
      if (out.error) audio.play('error');
    }
  };

  const track = (e: PointerEvent) => {
    pointerType.current = e.pointerType;
    const r = o.root.current!.getBoundingClientRect();
    pointer.current = { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  return {
    onPick: (p: PickResult, kind: 'hover' | 'click') => (kind === 'hover' ? onHover(p.tile) : onTap(p)),
    walk,
    strike,
    /** For the element round the board: they run before the board's own listeners, so a hover knows where the pointer is. */
    pointerProps: {
      onPointerDownCapture: track,
      onPointerMoveCapture: (e: PointerEvent) => {
        if (e.pointerType === 'mouse') track(e);
      },
    },
  };
}
