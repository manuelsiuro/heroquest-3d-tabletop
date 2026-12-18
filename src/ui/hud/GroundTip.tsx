import { COLLAPSE } from '../../content/collapse';
import { EVENTS } from '../../content/events';
import { boardOfState, monsterVisible, terrainOf, visibleOf } from '../../engine/queries';
import type { GameState, PieceState } from '../../engine/types';
import { t } from '../../i18n';
import { eliteRule, foeBehaviour, pieceRule } from '../contentText';
import { cap, monsterName, tr } from '../text';

/** A monster the party sees on tile `i`. */
function tipFoe(s: GameState, i: number) {
  const w = boardOfState(s).w;
  const m = s.monsters.find((mm) => mm.alive && mm.y * w + mm.x === i);
  return m && monsterVisible(s, visibleOf(s), m) ? m : null;
}

/** A thing to use on tile `i` (a bridge on any of its tiles). */
function tipPiece(s: GameState, i: number): PieceState | null {
  const w = boardOfState(s).w;
  return s.pieces?.find((p) => !p.gone && (p.y * w + p.x === i || p.tiles?.includes(i))) ?? null;
}

/** What the ground tip would tell about tile `i`, or null when there is nothing to tell. */
export function groundTipAt(s: GameState, i: number) {
  const tip = {
    terrain: terrainOf(s, i),
    vent: s.vents?.includes(i),
    cracked: s.cracks?.includes(i),
    masonry: s.masonry?.includes(i),
    foe: tipFoe(s, i),
    piece: tipPiece(s, i),
  };
  return tip.terrain || tip.vent || tip.cracked || tip.masonry || tip.foe || tip.piece ? tip : null;
}

/**
 * Desktop hover: the name and rule of what is under the mouse: a foe (an elite's trait, a
 * monster's own ways), a thing to use, the ground (terrain, a vent about to erupt, a crack about
 * to give way in a collapse, stones about to fall).
 */
export function GroundTip({ state: s, tip }: { state: GameState; tip: { tile: number; x: number; y: number } }) {
  const at = groundTipAt(s, tip.tile);
  if (!at) return null;
  const { terrain, vent, cracked, masonry, foe, piece } = at;
  const ways = foe && !foe.boss ? foeBehaviour(foe.type) : null;
  const W = 256;
  const left = Math.max(8, Math.min(tip.x + 18, window.innerWidth - W - 8));
  const top = Math.max(8, Math.min(tip.y + 20, window.innerHeight - (foe || piece ? 220 : 140)));
  return (
    <div
      className="forge-ui f-plate anim-fade pointer-events-none absolute z-20 px-3.5 py-2 text-[0.84rem] leading-snug text-[#e6d6b8]"
      style={{ left, top, width: W }}
      role="tooltip"
    >
      {foe && (
        <span className="mb-1 block">
          <span className="flex items-baseline gap-2">
            <span className="f-title min-w-0 flex-1 text-[0.82rem]">{cap(tr(monsterName(foe)))}</span>
            <span className="f-num shrink-0 text-[0.78rem] text-[#e8c27a]">{t('stat.bodyShort', { n: Math.max(0, foe.body), max: foe.maxBody })}</span>
          </span>
          {foe.elite && (
            <span className="mt-0.5 block">
              <span className="mr-1.5 inline-block rounded-sm bg-[#5a1e0c] px-1.5 py-px font-display text-[0.66rem] font-bold tracking-[0.08em] text-[#ffd29a] uppercase shadow-[0_0_0_1px_#a0522d]">
                {t('elite.name')} · {t(`elite.${foe.elite}`)}
              </span>
              {eliteRule(foe.elite)}
            </span>
          )}
          {ways && <span className="mt-0.5 block text-[#cdbb98] italic">{ways}</span>}
        </span>
      )}
      {piece && !foe && (
        <span className="mb-1 block">
          <span className="f-title block text-[0.82rem]">{t(`piece.${piece.type}`)}</span>
          <span className="block">{pieceRule(piece.type)}</span>
          {piece.type === 'lever' && <span className="block text-[#cdbb98] italic">{t(piece.on ? 'hud.lever.on' : 'hud.lever.off')}</span>}
        </span>
      )}
      {vent && (
        <>
          <span className="f-title block text-[0.82rem] text-[#ff9a6a]">{t('hud.vent')}</span>
          <span className="block">{t('hud.vent.desc', { n: EVENTS.ventDamage })}</span>
        </>
      )}
      {cracked && (
        <span className="mb-1 block">
          <span className="f-title block text-[0.82rem] text-[#ff7a5a]">{t('tip.cracked')}</span>
          <span className="block">{t('tip.cracked.desc', { n: COLLAPSE.tumbleDamage })}</span>
        </span>
      )}
      {masonry && (
        <span className="mb-1 block">
          <span className="f-title block text-[0.82rem] text-[#ff9a6a]">{t('tip.masonry')}</span>
          <span className="block">{t('tip.masonry.desc', { n: EVENTS.masonryDamage })}</span>
        </span>
      )}
      {terrain && piece?.type !== 'bridge' && (
        <>
          <span className={`f-title block text-[0.82rem] ${vent ? 'mt-1' : ''}`}>{t(`terrain.${terrain}`)}</span>
          <span className="block">{t(`terrain.${terrain}.desc`)}</span>
        </>
      )}
    </div>
  );
}
