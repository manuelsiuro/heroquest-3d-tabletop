// A hero's inventory: vitals, fighting stats with where each point comes from, the gear worn
// (with its picture), the trinket, the belt of consumables (usable on the hero's own turn), relic,
// spells and active effects. Opened by tapping the selected hero's card again, the bag button
// or the I key. Gear itself is bought from a trader: at the camp, or on the quest's map.
import { KEYS } from './keys';
import { useState, type ReactNode } from 'react';
import { RARE_BELT_ITEMS } from '../../content/items';
import type { FindId } from '../../content/finds/finds';
import { carriedSpells } from '../../content/spells';
import { canUseFind } from '../../engine/finds/targets';
import { valuablesWorth } from '../../engine/market';
import { beltCount, canAct, canDrink, canUse, foesAwake, heroById, holyWaterTargets, onBoard } from '../../engine/queries';
import { heroStatParts, type StatPart } from '../../engine/stats';
import { BELT_ITEMS, HERO_ORDER, type BeltItem, type ConsumableId, type GameState, type HeroClass, type ItemId, type TrinketId } from '../../engine/types';
import { t, useLang } from '../../i18n';
import { Modal } from '../components/Modal';
import { SchoolIcon, schoolColor } from '../components/art';
import { BELT_UI, beltError, beltRule, heroAbility, itemDesc, spellDesc, trinketRule } from '../contentText';
import { Icon } from '../forge/icons';
import { FindArt, ItemArt } from '../forge/itemArt';
import { spellPicture } from '../forge/spellArt';
import { FramedPortrait, Gems } from '../forge/parts';
import { StatIcon, type Stat } from '../forge/stats';
import { findText } from '../findText';
import { partText, statTotal } from '../statParts';
import { heroEffects } from './effects';
import { useViewport } from '../components/hooks';
import { findRows, Finds, type FindActions } from './Finds';
import { PackGrid, PackSheet, type PackItem } from './PackGrid';
import { TalentLines } from '../camp/Talents';
import { GrowthSocket } from './Growth';

export type InventoryUse = 'drink' | 'holy' | BeltItem;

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

export function Inventory(props: {
  state: GameState;
  hero: HeroClass;
  busy: boolean;
  onSwitch(id: HeroClass): void;
  onUse(what: InventoryUse): void;
  onClose(): void;
  /** What can be done with the finds. */
  finds: FindActions & { use(id: FindId): void };
  /** A delve hero's level choice waits: open it. */
  onGrow?(id: HeroClass): void;
}) {
  useLang();
  const s = props.state;
  const h = heroById(s, props.hero);
  const parts = heroStatParts(h);
  const eq = h.equipment;
  // items are used by the hero whose turn it is, through the same rules as the action bar
  const mine = s.phase === 'heroes' && s.active === h.id && onBoard(h) && !props.busy;
  const notYet = !onBoard(h) ? '' : t('inv.onTurn', { hero: t(`hero.${h.id}.name`) });
  const belt: {
    id: ConsumableId;
    n: number;
    use?: InventoryUse;
    can: boolean;
    verb?: string;
  }[] = [
    {
      id: 'draught',
      n: h.draughts,
      use: 'drink',
      can: mine && canDrink(s, h),
      verb: t('inv.drink'),
    },
    {
      id: 'holy_water',
      n: h.holyWater,
      use: 'holy',
      can: mine && canAct(s, h) && holyWaterTargets(s, h).length > 0,
      verb: t('inv.throw'),
    },
    // fire flasks, smoke bombs, ember scrolls, lantern oil: any hero's action, with the engine's own checks
    // (the rarer ones only once carried)
    ...BELT_ITEMS.filter((id) => !(RARE_BELT_ITEMS as readonly BeltItem[]).includes(id) || beltCount(h, id) > 0).map((id) => ({
      id,
      n: beltCount(h, id),
      use: id,
      can: mine && canUse(s, h, id) == null,
      verb: t(BELT_UI[id].verb),
    })),
    { id: 'trap_kit', n: h.trapKits, can: false },
  ];
  const whyNot = (use: InventoryUse) =>
    use === 'drink' || use === 'holy' ? t(use === 'drink' ? 'err.fullBody' : !canAct(s, h) ? 'err.acted' : 'inv.noUndead') : t(beltError(use, canUse(s, h, use) ?? 'err.acted'));
  const beltText = (id: ConsumableId) => (id === 'trap_kit' ? t('inv.trapKit') : BELT_ITEMS.includes(id as BeltItem) ? beltRule(id as BeltItem) : itemDesc(id));
  const useButton = (b: (typeof belt)[number]) =>
    b.use && (
      <button
        className={`f-btn shrink-0 !min-h-11 !px-3 !text-[0.8rem] ${b.can ? 'f-btn-ember' : ''}`}
        disabled={!b.can}
        title={b.can ? undefined : mine ? whyNot(b.use) : notYet}
        onClick={() => props.onUse(b.use!)}
      >
        {b.verb}
      </button>
    );
  const finds = {
    h,
    others: foesAwake(s) ? [] : s.heroes.filter((o) => o.id !== h.id && o.alive).map((o) => o.id),
    hint: foesAwake(s) ? t('err.findFight') : undefined,
    free: s.phase === 'heroes' && h.alive && !props.busy,
    on: props.finds,
    use: { round: s.round, mine, error: (id: FindId) => canUseFind(s, h, id), use: props.finds.use },
  };
  // a phone: everything worn and carried in one grid, one of them told of at a time
  const small = useViewport((w, vh) => w < 768 || vh < 520);
  const [open, setOpen] = useState<string | null>(null);
  const gear = (slot: string, id: ItemId | undefined, ghost: ItemId): PackItem => ({
    key: `slot:${ghost}`,
    art: <ItemArt id={id ?? ghost} size={52} />,
    name: id ? t(`item.${id}.name`) : slot,
    note: id ? slot : undefined,
    rule: id ? itemDesc(id) : t('inv.empty'),
    empty: !id,
  });
  const carried: PackItem[] = !small
    ? []
    : [
        gear(t('inv.slot.weapon'), eq.weapon, 'short_sword'),
        gear(t('shop.slot.helm'), eq.helm ? 'helm' : undefined, 'helm'),
        gear(t('shop.slot.shield'), eq.shield ? 'buckler' : undefined, 'buckler'),
        gear(t('shop.slot.body'), eq.body, 'chain_mail'),
        {
          key: 'trinket',
          art: <ItemArt id={h.trinket ?? 'wayfarer_buckle'} size={52} />,
          name: h.trinket ? t(`item.${h.trinket}.name`) : t('trinket.slot'),
          note: h.trinket ? t('trinket.slot') : undefined,
          rule: h.trinket ? trinketRule(h.trinket) : t('inv.noTrinket'),
          why: h.trinket === 'ward_sigil' && h.sigilUsed ? t('inv.sigilSpent') : undefined,
          empty: !h.trinket,
        },
        ...belt
          .filter((b) => b.n > 0)
          .map((b) => ({
            key: `belt:${b.id}`,
            art: <ItemArt id={b.id} size={52} />,
            name: t(`item.${b.id}.name`),
            note: `×${b.n}`,
            badge: `×${b.n}`,
            rule: beltText(b.id),
            why: !b.use || b.can ? undefined : mine ? whyNot(b.use) : notYet,
            actions: useButton(b),
          })),
        ...findRows(finds).map((f) => ({
          key: f.key,
          art: <FindArt id={f.id} size={52} />,
          name: t(`item.${f.id}.name`),
          note: f.group === 'spare' ? `${f.note} · ${t('find.spare')}` : f.note,
          rule: findText(f.id),
          why: f.why ?? finds.hint,
          actions: f.actions,
        })),
        ...h.valuables.map((v, i) => ({
          key: `valuable:${i}`,
          art: <ItemArt id={v} size={52} />,
          name: t(`valuable.${v}.name`),
          rule: t('inv.valuablesWorth', { gold: valuablesWorth(h, 'jeweller') }),
        })),
      ];
  const told = carried.find((i) => i.key === open);
  const status = !h.alive ? t('hud.fallen') : h.escaped ? t('hud.escaped') : '';
  // the relic first, named, then the spells' boons
  const effects = heroEffects(h);
  const relic = effects.find((e) => e.id === 'relic');
  const boons = effects.filter((e) => e.id !== 'relic');

  return (
    <Modal title={t(`hero.${h.id}.name`)} kicker={t('inv.title')} onClose={props.onClose} wide closeKey={KEYS.inventory[0]} footer={told && <PackSheet item={told} />}>
      {/* the company: look at another hero's pack without changing whose turn it is */}
      <div className="mb-4 flex justify-center gap-2 [@media(max-height:520px)]:mb-2" role="tablist" aria-label={t('campaign.party')}>
        {HERO_ORDER.filter((c) => s.heroes.some((x) => x.id === c)).map((c) => (
          <button
            key={c}
            role="tab"
            aria-selected={c === h.id}
            aria-label={t(`hero.${c}.name`)}
            className={`rounded-sm transition ${c === h.id ? '' : 'opacity-60 hover:opacity-100'}`}
            onClick={() => {
              setOpen(null);
              props.onSwitch(c);
            }}
            data-autofocus={c === h.id ? true : undefined}
          >
            <FramedPortrait cls={c} size={48} hot={c === h.id} dim={!onBoard(heroById(s, c))} />
          </button>
        ))}
      </div>

      <p className="mb-3 text-[0.86rem] leading-snug text-[#cdbb98] italic">
        <span className="mr-1 font-display font-bold text-[#e8c27a] not-italic">{t(`hero.${h.id}.class`)} ·</span>
        {status && <span className="mr-1 font-bold text-[#e8574a] not-italic">{status} ·</span>}
        {heroAbility(h.cls)}
      </p>

      {/* the purse, first: what the hero can spend at a trader's */}
      <div className="f-socket mb-4 flex items-center gap-2.5 px-3 py-2">
        <StatIcon stat="gold" size={24} />
        <span className="font-display text-[0.95rem] font-bold text-[#e8d6b2]">{t('stat.gold')}</span>
        <span className="f-num ml-auto text-[1.35rem] leading-none text-[#f0c46a]">{h.gold}</span>
      </div>

      {small && (
        <div className="mb-4">
          <PackGrid items={carried} open={open} onOpen={setOpen} />
        </div>
      )}

      {/* a delve hero's level and experience */}
      <TalentLines talents={h.talents} />
      {h.growth && <GrowthSocket h={h} onChoose={props.onGrow && s.phase === 'heroes' && !props.busy ? () => props.onGrow!(h.id) : undefined} />}

      <div className="grid gap-4 md:grid-cols-2">
        <div>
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
            </div>
          </Section>

          <Section title={t('inv.stats')}>
            <div className="grid gap-2 min-[480px]:max-md:grid-cols-2">
              <StatRow stat="attack" label={t('stat.attack')} value={dice(statTotal(parts.attack))} parts={parts.attack} />
              <StatRow stat="defence" label={t('stat.defence')} value={dice(statTotal(parts.defence))} parts={parts.defence} />
              <StatRow
                stat="speed"
                label={t('stat.speed')}
                value={t('stat.speedValue', {
                  n: statTotal(parts.speed),
                })}
                parts={parts.speed}
              />
              {parts.ranged.length > 0 && <StatRow stat="ranged" label={t('stat.ranged')} value={dice(statTotal(parts.ranged))} parts={parts.ranged} />}
            </div>
          </Section>
          {h.schools.length > 0 && (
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
                        const used = h.usedSpells.includes(sp.id);
                        return (
                          <li
                            key={sp.id}
                            className={`inline-flex items-center gap-1.5 rounded-sm bg-black/35 px-2 py-1 text-[0.78rem] shadow-[inset_0_1px_2px_#000] ${used ? 'text-[#9c8c75] line-through' : 'text-[#e8d6b2]'}`}
                            title={spellDesc(sp.id)}
                          >
                            <img src={spellPicture(sp.id)} alt="" width={20} height={20} loading="lazy" decoding="async" draggable={false} className={`pointer-events-none shrink-0 select-none ${used ? 'opacity-45 grayscale' : ''}`} />
                            {t(`spell.${sp.id}.name`)}
                            {used && <span className="sr-only"> ({t('inv.used')})</span>}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
                <p className="text-[0.74rem] text-[#a08f74] italic">{t('spell.once')}</p>
              </div>
            </Section>
          )}
        </div>

        <div>
          {!small && (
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
    
              <Section title={t('inv.belt')}>
                <ul className="grid gap-2">
                  {belt.filter((b) => b.n > 0).map((b) => (
                    <li key={b.id} className="flex items-center gap-2.5">
                      <ItemArt id={b.id} size={44} />
                      <div className="min-w-0 flex-1">
                        <p className="font-display text-[0.86rem] leading-tight font-bold text-[#f0dcb4]">
                          {t(`item.${b.id}.name`)} <span className="f-num text-[#e8c27a]">×{b.n}</span>
                        </p>
                        <p className="text-[0.74rem] leading-snug text-[#a8977a]">{beltText(b.id)}</p>
                        {b.use && mine && !b.can && <p className="text-[0.72rem] leading-snug text-[#d98a5a] italic">{whyNot(b.use)}</p>}
                      </div>
                      {useButton(b)}
                    </li>
                  ))}
                </ul>
                {/* what the belt could hold: the name alone (its rule is in How to play, and at the traders') */}
                <ul className={`grid grid-cols-2 gap-x-3 gap-y-1 ${belt.some((b) => b.n > 0) ? 'mt-2.5' : ''}`}>
                  {belt.filter((b) => !b.n).map((b) => (
                    <li key={b.id} className="flex min-w-0 items-center gap-2 text-[0.78rem] leading-tight text-[#9c8c75]" title={beltText(b.id)}>
                      <ItemArt id={b.id} size={30} className="[&>img]:opacity-40 [&>img]:grayscale" />
                      <span className="min-w-0">
                        {t(`item.${b.id}.name`)} <span className="f-num">×0</span>
                      </span>
                    </li>
                  ))}
                </ul>
                {!mine && onBoard(h) && <p className="mt-1.5 text-[0.74rem] text-[#a08f74] italic">{notYet}</p>}
              </Section>
              <Finds {...finds} />
              {h.valuables.length > 0 && (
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
              )}
            </>
          )}
          {effects.length > 0 && (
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
          )}
        </div>
      </div>

      {!small && <p className="mt-4 border-t border-[#3a3029] pt-3 text-[0.74rem] text-[#a08f74] italic">{t('inv.gearNote')}</p>}
    </Modal>
  );
}
