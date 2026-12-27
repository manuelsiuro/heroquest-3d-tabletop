import { useLayoutEffect, useRef } from 'react';
import { uiScale } from '../forge/rem';
import { placeTip } from '../screens/game/placeTip';
import { COLLAPSE } from '../../content/collapse';
import { moveOf } from '../../content/bosses';
import { EVENTS } from '../../content/events';
import type { FoePlan } from '../../engine/ai';
import { MONSTERS, isCreature } from '../../content/monsters';
import { previewAttack, previewSpell } from '../../engine/combatPreview';
import { attackTargets, boardOfState, canAct, folkOf, monsterVisible, terrainOf, visibleOf } from '../../engine/queries';
import type { GameState, PieceState, SpellId } from '../../engine/types';
import { hasKey, t } from '../../i18n';
import { lootList } from '../chronicle';
import { signatureText } from '../creatureText';
import { Icon } from '../forge/icons';
import { eliteRule, foeBehaviour, pieceRule } from '../contentText';
import { cap, folkName, folkTitle, monsterName, tr } from '../text';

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

/** What lies on tile `i` for the taking, by name. */
function tipLoot(s: GameState, i: number): string | null {
  const w = boardOfState(s).w;
  const pile = s.loot.find((l) => l.y * w + l.x === i);
  return pile ? tr(lootList(pile)) : null;
}

/** What the ground tip would tell about tile `i`, or null when there is nothing to tell. */
export function groundTipAt(s: GameState, i: number) {
  const w = boardOfState(s).w;
  const tip = {
    terrain: terrainOf(s, i),
    vent: s.vents?.includes(i),
    cracked: s.cracks?.includes(i),
    masonry: s.masonry?.includes(i),
    foe: tipFoe(s, i),
    piece: tipPiece(s, i),
    loot: tipLoot(s, i),
    chest: s.chests.find((c) => !c.opened && c.y * w + c.x === i),
    trader: s.traders.find((x) => x.y * w + x.x === i),
    folk: folkOf(s).find((x) => x.y * w + x.x === i),
  };
  return Object.values(tip).some(Boolean) ? tip : null;
}

/**
 * Hover or touch-tap inspector: the name, full stats, analytical Combat Preview, and rules of
 * what is on the tile (a foe, a trader, a villager, a chest, loot, a thing to use, terrain, vent, crack, falling stones).
 */
export function GroundTip({
  state: s,
  tip,
  spell,
  plans,
  onDismiss,
  onScreen,
}: {
  state: GameState;
  /** `why`: why the tap on it did nothing. */
  tip: { tile: number; x: number; y: number; touch?: boolean; why?: string };
  spell?: SpellId;
  /** What the foes in sight mean to do (none: not shown). */
  plans: readonly FoePlan[];
  onDismiss?(): void;
  /** Where a tile stands on the screen. */
  onScreen?(x: number, y: number): { x: number; y: number } | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const w = boardOfState(s).w;
  // a finger's tip stays open: it stands beside what it tells of, clear of the panels
  useLayoutEffect(() => {
    const el = ref.current;
    const root = el?.offsetParent;
    if (!el || !root || !tip.touch) return;
    const [x, y] = [tip.tile % w, Math.floor(tip.tile / w)];
    const at = onScreen?.(x, y) ?? tip;
    const next = onScreen?.(x + 1, y);
    const tile = next ? Math.hypot(next.x - at.x, next.y - at.y) : 50;
    const o = root.getBoundingClientRect();
    const keepOff = [...root.querySelectorAll('.coach, .hero-cards, [role="toolbar"], .dice-caption')].map((k) => {
      const r = k.getBoundingClientRect();
      return { left: r.left - o.left, right: r.right - o.left, top: r.top - o.top, bottom: r.bottom - o.top };
    });
    const about = { left: at.x - tile * 0.6, right: at.x + tile * 0.6, top: at.y - tile * 1.5, bottom: at.y + tile * 0.5 };
    const p = placeTip(about, { w: el.offsetWidth, h: el.offsetHeight }, { w: o.width, h: o.height }, keepOff);
    el.style.left = `${p.left}px`;
    el.style.top = `${p.top}px`;
  });
  const at = groundTipAt(s, tip.tile);
  if (!at) return null;
  const { terrain, vent, cracked, masonry, foe, piece, loot, chest, trader, folk } = at;
  const folkWho = folk && folkTitle(s.questId, folk.id);
  const ways = foe && (!foe.boss || isCreature(foe.type)) ? foeBehaviour(foe.type) : null;
  const move = foe?.boss && !isCreature(foe.type) ? moveOf(foe) : undefined;
  const plan = foe && plans.find((p) => p.id === foe.id);
  const active = s.phase === 'heroes' ? s.heroes.find((h) => h.id === s.active) : undefined;
  const spellPrev = foe && active && spell ? previewSpell(s, active.id, spell, foe.id) : null;
  const atkPrev =
    foe && active && !spell && canAct(s, active) && attackTargets(s, active).some((m) => m.id === foe.id)
      ? previewAttack(s, active.id, foe.id)
      : null;
  const speed = foe ? MONSTERS[foe.type].speed : 0;
  const scale = uiScale();
  const W = 264 * scale;
  const left = Math.max(8, Math.min(tip.x + (tip.touch ? -W / 2 : 18), window.innerWidth - W - 8));
  const top = Math.max(8, Math.min(tip.y + (tip.touch ? -160 : 20), window.innerHeight - (foe || piece ? 250 : 150) * scale));
  return (
    <div
      ref={ref}
      className={`forge-ui f-plate anim-fade absolute z-20 px-3.5 py-2 text-[0.84rem] leading-snug text-[#e6d6b8] ${tip.touch ? 'pointer-events-auto' : 'pointer-events-none'}`}
      style={{ left, top, width: W }}
      role="tooltip"
    >
      {foe && (
        <span className="mb-1 block">
          <span className="flex items-baseline gap-2">
            <span className="f-title min-w-0 flex-1 text-[0.82rem]">{cap(tr(monsterName(foe)))}</span>
            <span className="f-num shrink-0 text-[0.78rem] text-[#e8c27a]">{t('stat.bodyShort', { n: Math.max(0, foe.body), max: foe.maxBody })}</span>
          </span>
          <span className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 border-y border-white/10 py-1 font-display text-[0.6875rem] tracking-[0.04em] text-[#d6c4a1]">
            <span>{t('stat.abbr.attack')} {foe.atk}</span>
            <span>{t('stat.abbr.defence')} {foe.def}</span>
            <span>{t('stat.abbr.mind')} {foe.mind}</span>
            <span>{t('stat.abbr.speed')} {speed}</span>
          </span>
          {atkPrev && (
            <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-sm bg-[#2d1a0e]/90 px-2 py-1 text-[0.74rem] text-[#ffe1a6] shadow-[0_0_0_1px_rgba(201,166,107,0.35)]">
              <span className="font-bold">{atkPrev.atkDice}⚔ vs {atkPrev.defDice}⛨</span>
              <span>{t('preview.avg', { n: atkPrev.avgDamage.toFixed(1) })}</span>
              <span>{t('preview.crit', { n: Math.round(atkPrev.critChance * 100) })}</span>
              <span>{t('preview.kill', { n: Math.round(atkPrev.killChance * 100) })}</span>
            </span>
          )}
          {spellPrev && (
            <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-sm bg-[#1b1530]/90 px-2 py-1 text-[0.74rem] text-[#e2d4ff] shadow-[0_0_0_1px_rgba(180,140,255,0.4)]">
              {spellPrev.atkDice != null ? (
                <>
                  <span className="font-bold">{spellPrev.atkDice}⚔ vs {spellPrev.defDice}⛨</span>
                  <span>{t('preview.avg', { n: spellPrev.avgDamage.toFixed(1) })}</span>
                  <span>{t('preview.kill', { n: Math.round(spellPrev.killChance * 100) })}</span>
                </>
              ) : (
                <span>{t('preview.save', { n: Math.round(spellPrev.landChance * 100) })}</span>
              )}
            </span>
          )}
          {tip.why && <span className="mt-1 block text-[#ffd9a0]">{t(tip.why)}</span>}
          {plan && (
            <span className="mt-1 flex items-center gap-1.5 text-[#ffb08c]">
              <Icon name="eye" size={13} className="shrink-0" />
              {t(plan.kind === 'power' && !plan.hero ? 'plan.powerAll' : `plan.${plan.kind}`, { hero: plan.hero ? t(`hero.${plan.hero}.name`) : '' })}
            </span>
          )}
          {foe.elite && (
            <span className="mt-1 block">
              <span className="mr-1.5 inline-block rounded-sm bg-[#5a1e0c] px-1.5 py-px font-display text-[0.6875rem] font-bold tracking-[0.08em] text-[#ffd29a] uppercase shadow-[0_0_0_1px_#a0522d]">
                {t('elite.name')} · {t(`elite.${foe.elite}`)}
              </span>
              {eliteRule(foe.elite)}
            </span>
          )}
          {move && <span className="mt-0.5 block text-[#d6c6a8] italic">{signatureText(move)}</span>}
          {ways && <span className="mt-0.5 block text-[#d6c6a8] italic">{ways}</span>}
        </span>
      )}
      {piece && !foe && (
        <span className="mb-1 block">
          <span className="f-title block text-[0.82rem]">{t(`piece.${piece.type}`)}</span>
          <span className="block">{pieceRule(piece.type)}</span>
          {piece.type === 'lever' && <span className="block text-[#d6c6a8] italic">{t(piece.on ? 'hud.lever.on' : 'hud.lever.off')}</span>}
        </span>
      )}
      {trader && (
        <span className="mb-1 block">
          <span className="f-title block text-[0.82rem]">{t(`trader.${trader.trader}.name`)}</span>
          <span className="block">{t('tip.trader', { title: t(`trader.${trader.trader}.title`) })}</span>
        </span>
      )}
      {folk && (
        <span className="mb-1 block">
          <span className="f-title block text-[0.82rem]">{tr(folkName(s.questId, folk.id))}</span>
          <span className="block">{folkWho ? t('tip.folk', { title: tr(folkWho) }) : t('tip.folkPlain')}</span>
        </span>
      )}
      {/* a trapped chest looks like a plain one: it has no name of its own */}
      {chest && (
        <span className="mb-1 block">
          <span className="f-title block text-[0.82rem]">{t(hasKey(`chest.${chest.kind}`) ? `chest.${chest.kind}` : 'hud.obj.chest')}</span>
          <span className="block">{t(chest.locked ? 'tip.chest.locked' : 'tip.chest')}</span>
        </span>
      )}
      {loot && !foe && (
        <span className="mb-1 block">
          <span className="f-title block text-[0.82rem]">{t('tip.loot')}</span>
          <span className="block">{cap(loot)}</span>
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
      {tip.touch && onDismiss && (
        <button className="mt-1.5 w-full rounded-sm bg-white/10 py-1 text-center font-display text-[0.7rem] tracking-[0.06em] text-[#ffd9a0] uppercase" onClick={onDismiss}>
          {t('hud.dismiss')}
        </button>
      )}
    </div>
  );
}
