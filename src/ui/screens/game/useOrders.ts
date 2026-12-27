// What the action bar, the keys and the inventory ask of the active hero: done at once when there is
// one way to do it, else a target mode or a list to choose from.
import { useCallback, useRef, type Dispatch, type SetStateAction } from 'react';
import type { FindId } from '../../../content/finds/finds';
import { HEROES } from '../../../content/heroes';
import { SKILLS } from '../../../content/skills';
import { canUseFind, findTargets, useRule } from '../../../engine/finds/targets';
import { activeHero, attackTargets, beltTargets, canAct, canUse, holyWaterTargets, pieceById, pieceTargets } from '../../../engine/queries';
import { guardBlock } from '../../../engine/guard';
import { skillTargets } from '../../../engine/skills';
import type { Action, BeltItem, SpellId } from '../../../engine/types';
import { audio } from '../../../game/audio';
import { t } from '../../../i18n';
import { BELT_UI, beltError } from '../../contentText';
import type { ActId } from '../../hud/heroButtons';
import { bashChoices, doorChoices, interactChoices, type DisambigOption } from './disambiguate';
import { leftUndone, mayGuard } from './leftUndone';
import type { Mode } from './modes';
import type { QuestTable } from './useQuestPlay';

export function useOrders(
  table: QuestTable,
  o: {
    setMode: Dispatch<SetStateAction<Mode>>;
    setChoices(c: DisambigOption[]): void;
    /** The question before the turn ends (an i18n key), if it is up. */
    endConfirm: string | null;
    setEndConfirm(key: string | null): void;
    /** Standing guard waits for a yes, its tiles lit. */
    guarding: boolean;
    setGuarding(on: boolean): void;
    openTrade(): void;
    openTalk(): void;
    /** Strikes a foe (a finger sees the odds first). */
    strike(a: Extract<Action, { a: 'attack' }>): void;
  }
) {
  const { dispatch, showToast } = table;
  const { setMode, setChoices, endConfirm, setEndConfirm, guarding, setGuarding, openTrade, openTalk, strike } = o;
  /** Guard was offered to a hero ending their turn with nothing to strike: once a quest, no more. */
  const offered = useRef(false);

  /** An order that cannot be carried out: why (in words), and the error's sound. */
  const refused = useCallback(
    (reason: string) => {
      if (reason) showToast(reason);
      audio.play('error');
    },
    [showToast]
  );

  const act = useCallback(
    (name: ActId) => {
      const s = table.state();
      if (table.busy() || table.travelling() || s.phase !== 'heroes') return;
      const h = activeHero(s);
      // a key pressed for what is not possible now (its button is greyed out, or not there)
      const refuse = (err: string) => refused(t(err));
      /** The only option at once, or the list to choose from. */
      const oneOf = (opts: DisambigOption[], none: string) => {
        if (opts.length === 1) void dispatch(opts[0].action);
        else if (opts.length > 1) setChoices(opts);
        else refuse(none);
      };
      audio.play('click');
      switch (name) {
        case 'roll':
          void dispatch({ a: 'roll' });
          break;
        case 'attack': {
          // a lone foe is struck at once; a barrel is always picked on the board (its blast is wide)
          const tg = [...attackTargets(s, h).map((m) => m.id), ...pieceTargets(s, h)];
          if (!canAct(s, h)) refuse('err.acted');
          else if (!tg.length) refuse('err.noTarget');
          else if (tg.length === 1 && !pieceById(s, tg[0])) strike({ a: 'attack', target: tg[0] });
          else setMode((m) => (m?.kind === 'attack' ? null : { kind: 'attack' }));
          break;
        }
        case 'skill': {
          const { skill } = HEROES[h.cls];
          if (SKILLS[skill].target === 'self') void dispatch({ a: 'skill' });
          else if (!skillTargets(s, h).length) refuse(h.usedSkill ? 'err.skillUsed' : 'err.noTarget');
          else setMode((m) => (m?.kind === 'skill' ? null : { kind: 'skill', skill }));
          break;
        }
        case 'guard': {
          const err = guardBlock(s, h);
          if (err) return refuse(err);
          setEndConfirm(null);
          if (guarding) void dispatch({ a: 'guard' });
          else {
            setMode(null);
            setGuarding(true);
          }
          break;
        }
        case 'undo':
          table.undoMove();
          break;
        case 'trade':
          openTrade();
          break;
        case 'talk':
          openTalk();
          break;
        case 'depart':
          void dispatch({ a: 'depart' });
          break;
        case 'treasure':
          void dispatch({ a: 'searchTreasure' });
          break;
        case 'traps':
          void dispatch({ a: 'searchTraps' });
          break;
        case 'use':
          oneOf(interactChoices(s, h), 'err.cannotInteract');
          break;
        case 'door':
          oneOf(doorChoices(s, h), 'err.doorFar');
          break;
        case 'bash':
          oneOf(bashChoices(s, h), 'err.noBash');
          break;
        case 'drink':
          void dispatch({ a: 'drink' });
          break;
        case 'holy': {
          const tg = holyWaterTargets(s, h);
          if (tg.length === 1) void dispatch({ a: 'holyWater', target: tg[0] });
          else setMode({ kind: 'holy' });
          break;
        }
        case 'end': {
          setGuarding(false);
          const left = leftUndone(s, h) ?? (!offered.current && mayGuard(s, h) ? 'hud.endConfirm.guard' : null);
          if (left && !endConfirm) {
            offered.current ||= mayGuard(s, h);
            setEndConfirm(left);
            return;
          }
          setEndConfirm(null);
          void dispatch({ a: 'end' });
          break;
        }
      }
    },
    [dispatch, endConfirm, guarding, openTalk, openTrade, refused, setChoices, setEndConfirm, setGuarding, setMode, strike, table]
  );

  /** A spell picked in the book: always shown first (its effect, its price, its targets), cast by a second tap. */
  const cast = useCallback(
    (spell: SpellId) => {
      audio.play('click');
      setMode({ kind: 'spell', spell });
    },
    [setMode]
  );

  /** A belt item: one used on the hero acts at once, the others ask for a target (a lone foe is taken at once). */
  const applyBelt = useCallback(
    (item: BeltItem) => {
      const s = table.state();
      if (table.busy() || s.phase !== 'heroes') return;
      const h = activeHero(s);
      audio.play('click');
      const err = canUse(s, h, item);
      if (err) return refused(t(beltError(item, err)));
      const { aim } = BELT_UI[item];
      const tg = aim === 'foe' || aim === 'ally' ? beltTargets(s, h, item) : [];
      if (aim === 'self') void dispatch({ a: 'use', item });
      else if (tg.length === 1) void dispatch({ a: 'use', item, target: tg[0] });
      else setMode({ kind: 'belt', item });
    },
    [dispatch, refused, setMode, table]
  );

  /** A find of the pack: used on the hero at once, or aimed (a lone foe is taken at once). */
  const applyFind = useCallback(
    (find: FindId) => {
      const s = table.state();
      if (table.busy() || s.phase !== 'heroes') return;
      const h = activeHero(s);
      const err = canUseFind(s, h, find);
      if (err) return refused(t(err));
      audio.play('click');
      const aim = useRule(find)!.aim;
      const tg = findTargets(s, h, find);
      if (aim === 'self') void dispatch({ a: 'useFind', find });
      else if (aim === 'foe' && tg.length === 1) void dispatch({ a: 'useFind', find, target: tg[0] });
      else setMode({ kind: 'find', find });
    },
    [dispatch, refused, setMode, table]
  );

  return { act, cast, applyBelt, applyFind, refused };
}
