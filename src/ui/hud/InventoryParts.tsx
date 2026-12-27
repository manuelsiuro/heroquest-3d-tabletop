// The parts of the inventory: vitals, stats, spells, what is worn, the belt, valuables and effects.
import { MANA } from '../../content/spells';
import { manaCost, maxMana } from '../../engine/mana';
import { ManaCost } from './Mana';
import type { ReactNode } from 'react';
import { carriedSpells } from '../../content/spells';
import { valuablesWorth } from '../../engine/market';
import { heroStatParts, type StatPart } from '../../engine/stats';
import type { HeroState, ItemId, TrinketId } from '../../engine/types';
import { t } from '../../i18n';
import { SchoolIcon, schoolColor } from '../components/art';
import { itemDesc, spellDesc, trinketRule } from '../contentText';
import { Icon } from '../forge/icons';
import { ItemArt } from '../forge/itemArt';
import { Gems } from '../forge/parts';
import { spellPicture } from '../forge/spellArt';
import { StatIcon, type Stat } from '../forge/stats';
import { partText, statTotal } from '../statParts';
import type { BeltRow, InventoryUse } from './beltRows';
import { heroEffects } from './effects';

const dice = (n: number) => t(n === 1 ? 'inv.die' : 'inv.dice', { n });

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-4 first:mt-0">
      <h3 className="f-kicker mb-2">{title}</h3>
      {children}
    </section>
  );
}

function StatRow({ stat, label, value, parts }: { stat: Stat; label: string; value: ReactNode; parts: StatPart[] }) {
  return (
    <div className="f-socket flex items-center gap-2.5 px-2.5 py-2">
      <StatIcon stat={stat} size={22} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-display text-[0.86rem] font-bold text-[#e8d6b2]">{label}</span>
          <span className="f-num text-[1.15rem] leading-none text-[#f6e2bb]">{value}</span>
        </div>
        <p className="text-[0.76rem] leading-snug text-[#a8977a]">
          {/* a part that counts only in its case (a trinket's) is told, not added */}
          {parts.map((p, i) => (
            <span key={i} className={p.when ? 'text-[#d9b277] italic' : 'whitespace-nowrap'}>
              {i > 0 && ' · '}
              {partText(p, i === 0)}
            </span>
          ))}
        </p>
      </div>
    </div>
  );
}

/** The trinket worn (its rule; the ward sigil says when it is spent), or a faint ghost of one. */
function TrinketSlot({ id, spent }: { id?: TrinketId; spent: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      {id ? <ItemArt id={id} size={54} /> : <ItemArt id="wayfarer_buckle" size={54} className="[&>img]:opacity-20 [&>img]:grayscale" />}
      <div className="min-w-0">
        <p className={`font-display text-[0.88rem] leading-tight font-bold ${id ? 'text-[#f0dcb4]' : 'text-[#9c8c75]'}`}>{id ? t(`item.${id}.name`) : t('inv.empty')}</p>
        <p className="text-[0.76rem] leading-snug text-[#a8977a]">{id ? trinketRule(id) : t('inv.noTrinket')}</p>
        {spent && <p className="text-[0.72rem] leading-snug text-[#d98a5a] italic">{t('inv.sigilSpent')}</p>}
      </div>
    </div>
  );
}

/** A gear slot: the item worn, or a faint ghost of what could go there. */
function Slot({ id, slot, ghost }: { id?: ItemId; slot: string; ghost: ItemId }) {
  return (
    <div className={`flex min-w-0 items-center gap-2.5`}>
      {id ? <ItemArt id={id} size={54} /> : <ItemArt id={ghost} size={54} className="[&>img]:opacity-20 [&>img]:grayscale" />}
      <div className="min-w-0">
        <p className="f-kicker !text-[0.66rem]">{slot}</p>
        <p className={`font-display text-[0.88rem] leading-tight font-bold ${id ? 'text-[#f0dcb4]' : 'text-[#9c8c75]'}`}>{id ? t(`item.${id}.name`) : t('inv.empty')}</p>
        {id && <p className="text-[0.76rem] leading-snug text-[#a8977a]">{itemDesc(id)}</p>}
      </div>
    </div>
  );
}

export function Vitals({ h }: { h: HeroState }) {
  return (
    <Section title={t('inv.vitals')}>
      <div className="grid grid-cols-2 gap-2">
        <div className="f-socket flex flex-col gap-1 px-2.5 py-2">
          <span className="flex items-center gap-2">
            <StatIcon stat="body" size={20} />
            <span className="font-display text-[0.86rem] font-bold text-[#e8d6b2]">{t('stat.body')}</span>
            <span className="f-num ml-auto text-[1.1rem] leading-none text-[#f6e2bb]">
              {Math.max(0, h.body)}/{h.maxBody}
            </span>
          </span>
          <Gems n={Math.max(0, h.body)} max={h.maxBody} size={8} />
        </div>
        <div className="f-socket flex items-center gap-2 px-2.5 py-2">
          <StatIcon stat="mind" size={20} />
          <span className="font-display text-[0.86rem] font-bold text-[#e8d6b2]">{t('stat.mind')}</span>
          <span className="f-num ml-auto text-[1.1rem] leading-none text-[#f6e2bb]">{h.mind}</span>
        </div>
        {maxMana(h) > 0 && (
          <div className="f-socket col-span-2 flex items-center gap-2.5 px-2.5 py-2">
            <span className="font-display text-[0.86rem] font-bold text-[#e8d6b2]">{t('stat.mana')}</span>
            <Gems n={h.mana} max={maxMana(h)} size={10} mana />
            <span className="f-num ml-auto text-[1.1rem] leading-none text-[#cfe3ff]">
              {h.mana}/{maxMana(h)}
            </span>
          </div>
        )}
      </div>
    </Section>
  );
}

export function Stats({ h }: { h: HeroState }) {
  const parts = heroStatParts(h);
  return (
    <Section title={t('inv.stats')}>
      <div className="grid gap-2 min-[480px]:max-md:grid-cols-2">
        <StatRow stat="attack" label={t('stat.attack')} value={dice(statTotal(parts.attack))} parts={parts.attack} />
        <StatRow stat="defence" label={t('stat.defence')} value={dice(statTotal(parts.defence))} parts={parts.defence} />
        <StatRow stat="speed" label={t('stat.speed')} value={t('stat.speedValue', { n: statTotal(parts.speed) })} parts={parts.speed} />
        {parts.ranged.length > 0 && <StatRow stat="ranged" label={t('stat.ranged')} value={dice(statTotal(parts.ranged))} parts={parts.ranged} />}
      </div>
    </Section>
  );
}

export function Spells({ h }: { h: HeroState }) {
  if (!h.schools.length) return null;
  return (
    <Section title={t('inv.spells')}>
      <div className="grid gap-2">
        {h.schools.map((sc) => (
          <div key={sc}>
            <p className="mb-1 flex items-center gap-1.5 font-display text-[0.8rem] font-bold" style={{ color: schoolColor(sc) }}>
              <SchoolIcon school={sc} size={14} />
              {t(`school.${sc}`)}
            </p>
            <ul className="flex flex-wrap gap-1.5">
              {carriedSpells(h, sc).map((sp) => {
                const short = manaCost(h, sp.id) > h.mana;
                return (
                  <li
                    key={sp.id}
                    className={`inline-flex items-center gap-1.5 rounded-sm bg-black/35 px-2 py-1 text-[0.78rem] shadow-[inset_0_1px_2px_#000] ${short ? 'text-[#a99a80]' : 'text-[#e8d6b2]'}`}
                    title={spellDesc(sp.id)}
                  >
                    <img src={spellPicture(sp.id)} alt="" width={20} height={20} loading="lazy" decoding="async" draggable={false} className={`pointer-events-none shrink-0 select-none ${short ? 'opacity-45 grayscale' : ''}`} />
                    {t(`spell.${sp.id}.name`)}
                    <ManaCost n={manaCost(h, sp.id)} short={short} />
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        <p className="text-[0.74rem] text-[#a08f74] italic">{t('mana.how', { n: MANA.perRound })}</p>
      </div>
    </Section>
  );
}

/** The gear and the trinket. */
export function Worn({ h }: { h: HeroState }) {
  const eq = h.equipment;
  return (
    <>
      <Section title={t('inv.equipment')}>
        <div className="grid gap-2.5">
          <Slot id={eq.weapon} slot={t('inv.slot.weapon')} ghost="short_sword" />
          <Slot id={eq.helm ? 'helm' : undefined} slot={t('shop.slot.helm')} ghost="helm" />
          <Slot id={eq.shield ? 'buckler' : undefined} slot={t('shop.slot.shield')} ghost="buckler" />
          <Slot id={eq.body} slot={t('shop.slot.body')} ghost="chain_mail" />
        </div>
      </Section>

      <Section title={t('trinket.slot')}>
        <TrinketSlot id={h.trinket} spent={h.trinket === 'ward_sigil' && Boolean(h.sigilUsed)} />
      </Section>
    </>
  );
}

export function UseButton({ b, onUse }: { b: BeltRow; onUse(what: InventoryUse): void }) {
  const { use } = b;
  if (!use) return null;
  return (
    <button className={`f-btn shrink-0 !min-h-11 !px-3 !text-[0.8rem] ${b.can ? 'f-btn-ember' : ''}`} disabled={!b.can} title={b.why} onClick={() => onUse(use)}>
      {b.verb}
    </button>
  );
}

/** `mine`: it is this hero's turn; `notYet`: what is said when it is not. */
export function Belt({ belt, mine, notYet, onUse }: { belt: BeltRow[]; mine: boolean; notYet: string; onUse(what: InventoryUse): void }) {
  return (
    <Section title={t('inv.belt')}>
      <ul className="grid gap-2">
        {belt.filter((b) => b.n > 0).map((b) => (
          <li key={b.id} className="flex items-center gap-2.5">
            <ItemArt id={b.id} size={44} />
            <div className="min-w-0 flex-1">
              <p className="font-display text-[0.86rem] leading-tight font-bold text-[#f0dcb4]">
                {t(`item.${b.id}.name`)} <span className="f-num text-[#e8c27a]">×{b.n}</span>
              </p>
              <p className="text-[0.74rem] leading-snug text-[#a8977a]">{b.text}</p>
              {mine && b.why && <p className="text-[0.72rem] leading-snug text-[#d98a5a] italic">{b.why}</p>}
            </div>
            <UseButton b={b} onUse={onUse} />
          </li>
        ))}
      </ul>
      {/* what the belt could hold: the name alone (its rule is in How to play, and at the traders') */}
      <ul className={`grid grid-cols-2 gap-x-3 gap-y-1 ${belt.some((b) => b.n > 0) ? 'mt-2.5' : ''}`}>
        {belt.filter((b) => !b.n).map((b) => (
          <li key={b.id} className="flex min-w-0 items-center gap-2 text-[0.78rem] leading-tight text-[#9c8c75]" title={b.text}>
            <ItemArt id={b.id} size={30} className="[&>img]:opacity-40 [&>img]:grayscale" />
            <span className="min-w-0">
              {t(`item.${b.id}.name`)} <span className="f-num">×0</span>
            </span>
          </li>
        ))}
      </ul>
      {!mine && notYet && <p className="mt-1.5 text-[0.74rem] text-[#a08f74] italic">{notYet}</p>}
    </Section>
  );
}

export function Valuables({ h }: { h: HeroState }) {
  if (!h.valuables.length) return null;
  return (
    <Section title={t('inv.valuables')}>
      <ul className="flex flex-wrap gap-2">
        {h.valuables.map((v, i) => (
          <li key={i} className="flex items-center gap-1.5">
            <ItemArt id={v} size={40} />
            <span className="font-display text-[0.82rem] leading-tight font-bold text-[#f0dcb4]">{t(`valuable.${v}.name`)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-1.5 text-[0.74rem] leading-snug text-[#a8977a]">{t('inv.valuablesWorth', { gold: valuablesWorth(h, 'jeweller') })}</p>
    </Section>
  );
}

export function Effects({ h }: { h: HeroState }) {
  const effects = heroEffects(h);
  if (!effects.length) return null;
  // the relic first, named, then the spells' boons
  const relic = effects.find((e) => e.id === 'relic');
  const boons = effects.filter((e) => e.id !== 'relic');
  return (
    <Section title={t('inv.effects')}>
      <ul className="grid gap-1.5">
        {relic && (
          <li className="flex items-center gap-2 text-[0.84rem] text-[#e8d6b2]">
            <Icon name={relic.icon} size={16} className={relic.cls} />
            <span>
              <b className="font-display">{relic.text}</b> · {relic.label}
            </span>
          </li>
        )}
        {boons.map((e) => (
          <li key={e.label} className="flex items-center gap-2 text-[0.84rem] text-[#e8d6b2]">
            <Icon name={e.icon} size={16} className={e.cls} />
            <span>
              <b className="font-display">{e.label}</b> · {e.text}
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}
