import { cap, monsterName, tr } from '../text';
import { inVaults } from '../../content/world/openAir';
import { memo, useRef, useState, type CSSProperties } from 'react';
import { previewSpell } from '../../engine/combatPreview';
import { activeHero, beltCount } from '../../engine/queries';
import { BELT_ITEMS, type BeltItem, type GameState, type SpellId } from '../../engine/types';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { useCssVarHeight } from '../components/hooks';
import { Icon } from '../forge/icons';
import { modePicksTile, type Mode } from '../screens/game/modes';
import { ActionButton } from './ActionButton';
import { BeltList, SpellList } from './ActionLists';
import { manaCost } from '../../engine/mana';
import { spellDesc } from '../contentText';
import { SpellArt } from '../forge/spellArt';
import { ManaCost } from './Mana';
import { SpellOdds } from './GroundTip';
import { heroButtons, type ActId, type Btn, type Menu } from './heroButtons';

export const ActionBar = memo(function ActionBar(props: {
  state: GameState;
  busy: boolean;
  /** The foes' turn is playing. */
  foes: boolean;
  mode: Mode;
  /** What the target mode can pick. */
  targets: readonly string[];
  canUndo?: boolean;
  onAct(id: ActId): void;
  onCast(spell: SpellId): void;
  onBelt(item: BeltItem): void;
  onCancel(): void;
  /** Casts the spell picked on its only target. */
  onConfirm(target: string): void;
  /** An action that cannot be done now was pressed: say why (a finger sees no tooltip). */
  onRefused(reason: string): void;
  /** The list open above the row, kept by the game (the keyboard opens and closes it too). */
  menu: Menu;
  setMenu(m: Menu | ((v: Menu) => Menu)): void;
}) {
  useLang();
  const { menu, setMenu } = props;
  const spellsOpen = menu === 'spells';
  const beltOpen = menu === 'belt';
  /** The button just pressed: its tooltip stays away until the mouse comes back to it (it would cover the tip or the question the press brings). */
  const [pressedId, setPressedId] = useState<Btn['id'] | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const tools = useRef<HTMLDivElement>(null);
  const s = props.state;
  const heroesTurn = s.phase === 'heroes';
  const foesTurn = inVaults(s.questId) ? 'hud.enemyTurn' : 'hud.enemyTurn.open';
  const h = heroesTurn ? activeHero(s) : null;
  const live = Boolean(h && h.alive && !h.escaped && !props.busy);

  // publish the bar height so the dice tray, toasts and chronicle sit above it.
  // --actionbar-h: the whole bar, spell list included; --toolbar-h: the row of actions alone,
  // which is what the spell list measures its own room against (no feedback loop)
  useCssVarHeight(bar, '--actionbar-h', 12);
  useCssVarHeight(tools, '--toolbar-h');

  const belt = h ? BELT_ITEMS.filter((it) => beltCount(h, it) > 0) : [];
  const spell = props.mode?.kind === 'spell' ? props.mode.spell : null;
  /** The one figure the picked spell can go to: a button casts it. */
  const sole = spell && props.mode && !modePicksTile(props.mode) && props.targets.length === 1 ? props.targets[0] : null;
  const soleFoe = sole ? s.monsters.find((m) => m.id === sole) : undefined;
  const soleName = soleFoe ? cap(tr(monsterName(soleFoe))) : sole && sole !== h?.id ? t(`hero.${sole}.name`) : null;
  const odds = h && spell && soleFoe ? previewSpell(s, h.id, spell, soleFoe.id) : null;
  const pickText = props.mode && modePicksTile(props.mode) ? t('hud.pickTile') : t('hud.pick');
  const shown = h ? heroButtons(s, h, Boolean(props.canUndo)) : [];

  return (
    <div
      ref={bar}
      className="action-bar forge-ui pointer-events-none absolute inset-x-0 bottom-0 z-30 flex flex-col items-center gap-2 px-2"
      style={{ paddingBottom: 'calc(var(--safe-bottom) + 8px)' }}
    >
      {props.mode && (
        <div className={`f-plate pointer-events-auto anim-rise flex max-w-full items-center gap-3 py-1.5 pr-1.5 pl-4 ${spell ? 'flex-wrap justify-end gap-y-2 !pt-2.5 sm:!pt-1.5' : ''}`}>
          {spell && h ? (
            <span className="flex min-w-0 flex-1 basis-full items-center sm:basis-52 gap-2.5 sm:max-w-[26rem]">
              <SpellArt id={spell} size={40} />
              <span className="min-w-0 text-[0.85rem] leading-snug text-[#cdbb98]">
                <span className="flex items-center gap-2 font-display font-bold text-[#f0dcb4]">
                  {t(`spell.${spell}.name`)} <ManaCost n={manaCost(h, spell)} />
                </span>
                {spellDesc(spell)}
                {odds && <SpellOdds p={odds} />}
                {!sole && <span className="block text-[#ffcf8a] italic">{pickText}</span>}
              </span>
            </span>
          ) : (
            <span className="text-[#e6d6b8] italic">{pickText}</span>
          )}
          {sole && (
            <button className="f-btn f-btn-ember !min-h-11 !px-3 !text-[0.8rem]" onClick={() => props.onConfirm(sole)} autoFocus>
              {soleName ? t('hud.castOn', { who: soleName }) : t('hud.cast')}
            </button>
          )}
          <button className="f-btn !min-h-11 !px-3 !text-[0.8rem]" onClick={props.onCancel}>
            <Icon name="close" size={14} /> {t('hud.cancel')} <span className="f-key">Esc</span>
          </button>
        </div>
      )}

      {spellsOpen && h && (
        <SpellList
          s={s}
          h={h}
          onCast={(spell) => {
            setMenu(null);
            props.onCast(spell);
          }}
        />
      )}

      {beltOpen && h && belt.length > 0 && (
        <BeltList
          s={s}
          h={h}
          belt={belt}
          live={live}
          onBelt={(item) => {
            setMenu(null);
            props.onBelt(item);
          }}
        />
      )}

      {/* phones: a balanced grid, one row up to six actions and two rows past that, so every
          label keeps room for its longest word (French "Attaquer", English "Treasure") */}
      <div
        ref={tools}
        className="action-tools f-panel pointer-events-auto grid w-full max-w-full grid-cols-[repeat(var(--cols),minmax(0,1fr))] items-stretch gap-0.5 px-1.5 py-2.5 min-[400px]:gap-1 [--fw:20px] min-[400px]:px-3 sm:flex sm:w-auto sm:flex-wrap sm:justify-center"
        style={{ '--cols': shown.length > 6 ? Math.ceil(shown.length / 2) : Math.max(1, shown.length) } as CSSProperties}
        role="toolbar"
        aria-label={t('hud.yourTurn')}
      >
        {!heroesTurn && <p className="f-title col-span-full px-6 py-3 text-center text-[#ffcf8a]">{s.phase === 'enemies' ? t(foesTurn) : ''}</p>}
        {/* over the greyed row rather than in its place: the bar keeps its size, and nothing jumps */}
        {props.foes && heroesTurn && (
          <p className="f-title anim-fade pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-[radial-gradient(ellipse_at_center,rgba(10,7,5,0.9),rgba(10,7,5,0.55))] px-4 text-center text-[1.05rem] text-[#ffb08a]">
            {t(foesTurn)}
          </p>
        )}
        {shown.map((b) => {
          const on = live && b.enabled;
          const reason = !on && b.reason ? t(b.reason) : '';
          const pressed =
            (b.id === 'attack' && props.mode?.kind === 'attack') || (b.id === 'skill' && props.mode?.kind === 'skill') || (b.id === 'spells' && spellsOpen) || (b.id === 'belt' && (beltOpen || props.mode?.kind === 'belt'));
          return (
            <ActionButton
              key={b.id}
              b={b}
              live={live}
              on={on}
              reason={reason}
              pressed={pressed}
              quiet={pressedId === b.id}
              onHover={() => setPressedId(null)}
              onClick={(e) => {
                if (e.detail > 0) setPressedId(b.id);
                if (!on) {
                  props.onRefused(reason);
                  // a click leaves the keys to the board (Space ends the turn)
                  if (e.detail > 0) e.currentTarget.blur();
                } else if (b.id === 'spells' || b.id === 'belt') {
                  const id = b.id;
                  if (props.mode) props.onCancel();
                  setMenu((v) => (v === id ? null : id));
                } else props.onAct(b.id);
              }}
            />
          );
        })}
      </div>
    </div>
  );
});
