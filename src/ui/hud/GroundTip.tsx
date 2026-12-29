import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { uiScale } from '../forge/rem';
import type { GroundTipAt } from '../screens/game/usePicking';
import { placeTip } from '../screens/game/placeTip';
import { COLLAPSE } from '../../content/collapse';
import { moveKey, moveOf } from '../../content/bosses';
import { EVENTS } from '../../content/events';
import { TOGETHER } from '../../content/guard';
import { unheardFrom } from '../../engine/talk';
import type { FoePlan } from '../../engine/ai';
import { MONSTERS, isCreature } from '../../content/monsters';
import { previewAttack, previewMet, previewSpell, type SpellPreview } from '../../engine/combatPreview';
import { attackTargets, boardOfState, canAct, folkOf, monsterVisible, steady, terrainOf, visibleOf } from '../../engine/queries';
import { omens, omenTiles } from '../../engine/traits/omens';
import type { GameState, MonsterState, PieceState, SpellId, Terrain } from '../../engine/types';
import { hasKey, t } from '../../i18n';
import { lootList } from '../chronicle';
import { markText, signatureText, stepsText } from '../creatureText';
import { FolkMark } from './FolkNames';
import { Icon } from '../forge/icons';
import { eliteRule, foeBehaviour, pieceRule } from '../contentText';
import { cap, folkName, folkTitle, monsterName, tr } from '../text';

/** A monster the party sees on tile `i`. */
function tipFoe(s: GameState, i: number) {
  const w = boardOfState(s).w;
  const m = s.monsters.find((mm) => mm.alive && mm.y * w + mm.x === i);
  return m && monsterVisible(s, visibleOf(s), m) ? m : null;
}

/** A ground's name, or the one it has on this quest (`terrain.<kind>.<quest>`): what cracks there may be ice. */
const groundKey = (questId: string, kind: Terrain) => (hasKey(`terrain.${kind}.${questId}`) ? `terrain.${kind}.${questId}` : `terrain.${kind}`);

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
    omen: s.explored[i] === 1 ? omens(s).find((m) => omenTiles(s, m).includes(i)) : undefined,
    piece: tipPiece(s, i),
    loot: tipLoot(s, i),
    chest: s.chests.find((c) => !c.opened && c.y * w + c.x === i),
    trader: s.traders.find((x) => x.y * w + x.x === i),
    folk: folkOf(s).find((x) => x.y * w + x.x === i),
  };
  return Object.values(tip).some(Boolean) ? tip : null;
}

/** One thing on the tile: its name and what it does. */
function Entry({ title, tint = '', children }: { title: string; tint?: string; children: ReactNode }) {
  return (
    <span className="mb-1 block">
      <span className={`f-title block text-[0.82rem] ${tint}`}>{title}</span>
      {children}
    </span>
  );
}

/** A boss's announced move in words: what it does, when it falls, how to answer it, what breaks it. */
function OmenLines({ s, m }: { s: GameState; m: MonsterState }) {
  const { due, hero, left } = m.omen!;
  const sg = moveOf(m)!;
  return (
    <>
      <span className="block">{cap(stepsText(sg))}.</span>
      <span className="block text-[#ffb08c]">
        {t('omen.when', { n: due - s.round + 1 })}
        {hero && ` ${t('omen.target', { hero: t(`hero.${hero}.name`) })}`}
      </span>
      <span className="block">{markText(sg.mark!)}</span>
      <span className="block">{t('omen.break', { n: left })}</span>
    </>
  );
}

/** What a spell does to a foe on average, or how often it takes hold. */
export function SpellOdds({ p }: { p: SpellPreview }) {
  return (
    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-sm bg-[#1b1530]/90 px-2 py-1 text-[0.74rem] text-[#e2d4ff] shadow-[0_0_0_1px_rgba(180,140,255,0.4)]">
      {p.atkDice != null ? (
        <>
          <span className="font-bold">{p.atkDice}⚔ vs {p.defDice}⛨</span>
          <span>{t('preview.avg', { n: p.avgDamage.toFixed(1) })}</span>
          <span>{t('preview.kill', { n: Math.round(p.killChance * 100) })}</span>
        </>
      ) : (
        <span>{p.steady ? t('preview.steady') : t('preview.save', { n: Math.round(p.landChance * 100) })}</span>
      )}
      {p.atkDice == null && p.takes && <span>{t(`preview.${p.takes}`)}</span>}
    </span>
  );
}

/**
 * Hover or touch-tap inspector: the name, full stats, analytical Combat Preview, and rules of
 * what is on the tile (a boss's move about to fall, a foe, a trader, a villager, a chest, loot, a thing to use, terrain, vent, crack, falling stones).
 */
export function GroundTip({
  state: s,
  tip,
  spell,
  plans,
  onStrike,
  onDismiss,
  onScreen,
}: {
  state: GameState;
  tip: GroundTipAt;
  spell?: SpellId;
  /** What the foes in sight mean to do (none: not shown). */
  plans: readonly FoePlan[];
  onStrike(a: NonNullable<GroundTipAt['strike']>): void;
  onDismiss(): void;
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
    const keepOff = [...root.querySelectorAll('.coach, .hero-cards, .omen-bar, [role="toolbar"], .dice-caption')].map((k) => {
      const r = k.getBoundingClientRect();
      return { left: r.left - o.left, right: r.right - o.left, top: r.top - o.top, bottom: r.bottom - o.top };
    });
    const about = tip.panel ? { left: tip.x, right: tip.x, top: tip.y, bottom: tip.y } : { left: at.x - tile * 0.6, right: at.x + tile * 0.6, top: at.y - tile * 1.5, bottom: at.y + tile * 0.5 };
    const p = placeTip(about, { w: el.offsetWidth, h: el.offsetHeight }, { w: o.width, h: o.height }, keepOff);
    el.style.left = `${p.left}px`;
    el.style.top = `${p.top}px`;
  });
  const at = groundTipAt(s, tip.tile);
  if (!at) return null;
  const { terrain, vent, cracked, masonry, omen, foe, piece, loot, chest, trader, folk } = at;
  const told = folk && unheardFrom(s, folk.id);
  const folkWho = folk && folkTitle(s.questId, folk.id);
  const ways = foe && (!foe.boss || isCreature(foe.type)) ? foeBehaviour(foe.type, !foe.boss) : null;
  const move = foe?.boss ? moveOf(foe) : undefined;
  const braced = foe && steady(s, foe);
  const plan = foe && plans.find((p) => p.id === foe.id);
  const active = s.phase === 'heroes' ? s.heroes.find((h) => h.id === s.active) : undefined;
  const spellPrev = foe && active && spell ? previewSpell(s, active.id, spell, foe.id) : null;
  const atkPrev =
    foe && active && !spell && canAct(s, active) && attackTargets(s, active).some((m) => m.id === foe.id)
      ? previewAttack(s, active.id, foe.id)
      : null;
  const metOdds = foe && plan?.met ? previewMet(s, foe.id, plan.met) : null;
  const strike = atkPrev && tip.strike;
  const speed = foe ? MONSTERS[foe.type].speed : 0;
  const scale = uiScale();
  // (a foe has much to tell: on a phone on its side it is told in fewer lines, over the action bar, and what is left scrolls)
  const short = Boolean(tip.touch) && window.innerHeight <= 520;
  const W = (short && foe ? 420 : 264) * scale;
  const left = Math.max(8, Math.min(tip.x + (tip.touch ? -W / 2 : 18), window.innerWidth - W - 8));
  const top = Math.max(8, Math.min(tip.y + (tip.touch ? -160 : 20), window.innerHeight - (foe || piece || omen ? 250 : 150) * scale));
  return (
    <div
      ref={ref}
      className={`forge-ui f-plate anim-fade absolute ${short ? 'z-[31]' : 'z-20'} px-3.5 py-2 text-[0.84rem] leading-snug text-[#e6d6b8] ${tip.touch ? 'pointer-events-auto' : 'pointer-events-none'} ${short ? 'scroll-y' : ''}`}
      style={{ left, top, width: W, maxHeight: short ? 'calc(100% - 16px)' : undefined }}
      // (a question about a blow leaves the board its keys, like the ones over the action bar)
      {...(strike ? { role: 'dialog', 'data-ask': '', 'aria-label': t('hud.strikeAsk', { foe: tr(monsterName(foe!)) }) } : { role: 'tooltip' })}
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
              {atkPrev.beside && <span className="font-bold text-[#a6efaf]">{t('preview.together', { n: TOGETHER.dice, hero: t(`hero.${atkPrev.beside}.name`) })}</span>}
              <span>{t('preview.avg', { n: atkPrev.avgDamage.toFixed(1) })}</span>
              <span>{t('preview.crit', { n: Math.round(atkPrev.critChance * 100) })}</span>
              <span>{t('preview.kill', { n: Math.round(atkPrev.killChance * 100) })}</span>
            </span>
          )}
          {spellPrev && <SpellOdds p={spellPrev} />}
          {plan && plan.kind !== 'omen' && (
            <span className="mt-1 flex items-center gap-1.5 text-[#ffb08c]">
              <Icon name="eye" size={13} className="shrink-0" />
              {t(plan.kind === 'power' && !plan.hero ? 'plan.powerAll' : `plan.${plan.kind}`, { hero: plan.hero ? t(`hero.${plan.hero}.name`) : '' })}
            </span>
          )}
          {plan?.met && (
            <span className="mt-1 flex items-start gap-1.5 text-[#a8d4ff]">
              <Icon name="guard" size={13} className="mt-0.5 shrink-0" />
              <span>
                {t(plan.met.ranged ? 'plan.met.shoots' : plan.met.stops ? 'plan.met.stops' : 'plan.met.strikes', { hero: t(`hero.${plan.met.by}.name`) })}
                {metOdds && ` ${metOdds.atkDice}⚔ vs ${metOdds.defDice}⛨ · ${t('preview.kill', { n: Math.round(metOdds.killChance * 100) })}`}
              </span>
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
          {foe.omen && (
            <span className="mt-1 block border-l-2 border-[#ff3b52] pl-2">
              <span className="f-title block text-[0.8rem] text-[#ff9a8a]">{t(moveKey(foe)!)}</span>
              <OmenLines s={s} m={foe} />
            </span>
          )}
          {braced && <span className="mt-1 block text-[#a9e4ff]">{t('omen.steady', { n: foe.steady! - s.round + 1 })}</span>}
          {foe.boss && (
            <span className="mt-0.5 block text-[#d6c6a8]">
              {foe.phase === 1 && foe.phase2At !== undefined && `${t('omen.next', { n: foe.phase2At })} `}
              {!braced && t('omen.hold')}
            </span>
          )}
          {move && !foe.omen && <span className="mt-0.5 block text-[#d6c6a8] italic">{signatureText(move)}</span>}
          {ways && <span className="mt-0.5 block text-[#d6c6a8] italic">{ways}</span>}
        </span>
      )}
      {omen && omen !== foe && (
        <Entry title={t(moveKey(omen)!)} tint="text-[#ff7a7a]">
          <span className="block text-[#d6c6a8]">{cap(tr(monsterName(omen)))}</span>
          <OmenLines s={s} m={omen} />
        </Entry>
      )}
      {piece && !foe && (
        <Entry title={t(`piece.${piece.type}`)}>
          <span className="block">{pieceRule(piece.type)}</span>
          {piece.type === 'lever' && <span className="block text-[#d6c6a8] italic">{t(piece.on ? 'hud.lever.on' : 'hud.lever.off')}</span>}
        </Entry>
      )}
      {trader && (
        <Entry title={t(`trader.${trader.trader}.name`)}>
          <span className="block">{t('tip.trader', { title: t(`trader.${trader.trader}.title`) })}</span>
        </Entry>
      )}
      {folk && (
        <Entry title={tr(folkName(s.questId, folk.id))}>
          <span className="block">{folkWho ? t('tip.folk', { title: tr(folkWho) }) : t('tip.folkPlain')}</span>
          {told && (
            <span className="mt-0.5 flex items-center gap-1.5 text-[#ffd9a0]">
              <FolkMark kind={told} size={14} />
              {cap(t(`folk.mark.${told}`))}
            </span>
          )}
        </Entry>
      )}
      {/* a trapped chest looks like a plain one: it has no name of its own */}
      {chest && (
        <Entry title={t(hasKey(`chest.${chest.kind}`) ? `chest.${chest.kind}` : 'hud.obj.chest')}>
          <span className="block">{t(chest.locked ? 'tip.chest.locked' : 'tip.chest')}</span>
        </Entry>
      )}
      {loot && !foe && (
        <Entry title={t('tip.loot')}>
          <span className="block">{cap(loot)}</span>
        </Entry>
      )}
      {vent && (
        <>
          <span className="f-title block text-[0.82rem] text-[#ff9a6a]">{t('hud.vent')}</span>
          <span className="block">{t('hud.vent.desc', { n: EVENTS.ventDamage })}</span>
        </>
      )}
      {cracked && (
        <Entry title={t('tip.cracked')} tint="text-[#ff7a5a]">
          <span className="block">{t('tip.cracked.desc', { n: COLLAPSE.tumbleDamage })}</span>
        </Entry>
      )}
      {masonry && (
        <Entry title={t('tip.masonry')} tint="text-[#ff9a6a]">
          <span className="block">{t('tip.masonry.desc', { n: EVENTS.masonryDamage })}</span>
        </Entry>
      )}
      {terrain && piece?.type !== 'bridge' && (
        <>
          <span className={`f-title block text-[0.82rem] ${vent ? 'mt-1' : ''}`}>{t(groundKey(s.questId, terrain))}</span>
          <span className="block">{t(`${groundKey(s.questId, terrain)}.desc`)}</span>
        </>
      )}
      {tip.why && <span className="mt-1 block text-[#ffd9a0]">{tip.why}</span>}
      {tip.touch && (
        <span className="mt-2 flex gap-2">
          <button className="f-btn !min-h-11 flex-1 !px-2 !text-[0.8rem]" onClick={onDismiss}>
            {t(strike ? 'hud.cancel' : 'hud.dismiss')}
          </button>
          {strike && (
            <button className="f-btn f-btn-ember !min-h-11 flex-1 !px-2 !text-[0.8rem]" onClick={() => onStrike(strike)} autoFocus>
              {t(atkPrev.ranged ? 'hud.shoot' : 'hud.strike')}
            </button>
          )}
        </span>
      )}
    </div>
  );
}
