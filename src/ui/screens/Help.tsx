import { ManaCost } from '../hud/Mana';
import { useEffect, useRef, useState, type ReactElement, type RefObject } from 'react';
import { BLESSING_IDS } from '../../content/blessings';
import { BOSS } from '../../content/bosses';
import { LESSONS } from '../../content/difficulty';
import { CAMPAIGN, CAPSTONE_NEEDS, MAX_LEVEL, TALENT_PATHS } from '../../content/growth';
import { GUARD, TOGETHER } from '../../content/guard';
import { DOWNED } from '../../content/downed';
import { HEROES } from '../../content/heroes';
import { BELT_NUMBERS } from '../../content/items';
import { CRIT_BONUS, dropChance, LOOT } from '../../content/loot';
import { HABITATS, HABITAT_IDS, LORD_IDS, NAMED } from '../../content/bestiary/habitats';
import { FIND_IDS } from '../../content/finds/finds';
import { GRADES } from '../../content/finds/grades';
import { RELIC_IDS } from '../../content/finds/legends';
import { SET_IDS, setRule } from '../../content/finds/sets';
import { MONSTERS } from '../../content/monsters';
import { ORDER_IDS } from '../../content/orders';
import { TRADER_IDS } from '../../content/traders';
import { VALE } from '../../content/world/places';
import { MASTER_TROPHIES } from '../../engine/gear';
import { MONSTER_TYPES } from '../../engine/types';
import { MANA, SCHOOLS, spellsOfSchool } from '../../content/spells';
import { CACHE_GOLD, CARDS } from '../../content/treasure';
import { DREAD } from '../../content/dread';
import { QUESTS } from '../../content/quests';
import { OATH_IDS, RECKONING } from '../../content/reckoning';
import { EVENT_CARDS, EVENTS, ROOM, ROOM_WEIGHTS, type EventCardDef } from '../../content/events';
import { TRINKET } from '../../content/trinkets';
import { fittingsOf, PART_IDS, TROPHY } from '../../content/trophies';
import { ELITE } from '../../content/elites';
import { BELT_ITEMS, type BeltItem, type Biome, ELITE_TRAITS, HERO_ORDER, type MonsterType, PIECE_TYPES, TERRAINS, TRINKETS, type TrinketId } from '../../engine/types';
import { useSettings } from '../../game/settings';
import { keyLabel, t, useLang } from '../../i18n';
import { Modal } from '../components/Modal';
import { BondRules } from '../camp/BondRules';
import { blessingRule } from '../camp/Road';
import { TalentList } from '../camp/Talents';
import { OathWords } from '../reckoning/oaths';
import { RuneFace, SchoolIcon } from '../components/art';
import { heroBaseStats, StatIcon } from '../forge/stats';
import { Icon } from '../forge/icons';
import { FramedPortrait } from '../forge/parts';
import { TraderPortrait, tradesOf } from '../market/Trader';
import { GradeTag } from '../forge/grade';
import { ItemArt, PartArt } from '../forge/itemArt';
import { partName } from '../orders/parts';
import { SpellArt } from '../forge/spellArt';
import { beltRule, eliteRule, eventDesc, eventIsGood, foeBehaviour, heroAbility, percent, pieceRule, placeRule, roomRule, skillDesc, spellDesc, terrainRule, trinketRule } from '../contentText';
import { tr, questT } from '../text';
import { KEYS, type KeyId } from '../hud/keys';
import { TIDE_COLORS, TIDE_EFFECTS, TIDE_FALLS, tideRises } from '../tide';

/** One event card in a list: its name and copies (a boon's name in gold), then what it does. */
function EventItem({ card, good = false }: { card: EventCardDef; good?: boolean }) {
  return (
    <li className="f-socket px-3 py-2 text-[0.86rem] leading-snug">
      <span className={`block font-bold ${good ? 'text-[#ffd59a]' : 'text-[#f0dcb4]'}`}>
        {t(`event.${card.id}`)} <span className="f-num text-[0.78rem] font-normal text-[#a8977a]">×{card.copies}</span>
      </span>
      <span className="text-[#cdbb98]">{eventDesc(card.id)}</span>
    </li>
  );
}

function Section({ title, body }: { title: string; body: string }) {
  return (
    <section className="mb-4">
      <h3 className="f-title mb-1 text-[1.02rem]">{title}</h3>
      <p className="text-[0.95rem] leading-relaxed text-[#e3d3b4]">{body}</p>
    </section>
  );
}

/** The kinds of place beyond the vaults (0.9), each with a rule of its own. */
export const PLACES: Biome[] = ['graveyard', 'cavern', 'sunken', 'ruin'];

/** A table of foes: their dice, and how each fights. `lore`: a line on each (the catalogue's creatures have none). */
function FoeTable({ types, lore }: { types: readonly MonsterType[]; lore?: boolean }) {
  return (
    <table className="w-full text-left text-[0.9rem] text-[#e3d3b4]">
      <thead className="f-kicker !text-[0.66rem] !tracking-[0.08em]">
        <tr>
          <th className="py-1 font-normal">{t('help.foe')}</th>
          {(['body', 'attack', 'defence', 'mind', 'speed'] as const).map((k) => (
            <th key={k} className="px-1 py-1 text-center font-normal" title={t(`stat.${k}`)}>
              <StatIcon stat={k} size={15} label={t(`stat.${k}`)} className="justify-center" />
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {types.map((m) => {
          const d = MONSTERS[m];
          const ways = foeBehaviour(m);
          return (
            <tr key={m} className="border-t border-[rgba(200,160,110,0.14)]">
              <td className="py-1.5">
                <span className="font-bold text-[#f0dcb4]">{t(`monster.${m}`)}</span>
                {lore && <span className="block text-[0.75rem] text-[#a8977a]">{t(`monster.${m}.lore`)}</span>}
                {ways && <span className="mt-0.5 block text-[0.8rem] leading-snug text-[#d9b277]">{ways}</span>}
              </td>
              <td className="f-num text-center">{d.body}</td>
              <td className="f-num text-center">{d.atk}</td>
              <td className="f-num text-center">{d.def}</td>
              <td className="f-num text-center">{d.mind}</td>
              <td className="f-num text-center">{d.speed}+</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Creatures that live together, folded away until asked for (their table is made only then). */
function FoeGroup({ title, types }: { title: string; types: readonly MonsterType[] }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="border-t border-[rgba(200,160,110,0.14)]" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-bold text-[#f0dcb4]">
        <Icon name="forward" size={14} className={`shrink-0 text-[#d9a35a] transition-transform ${open ? 'rotate-90' : ''}`} />
        <span className="min-w-0 flex-1">{title}</span>
        <span className="f-num text-[0.8rem] font-normal text-[#a8977a]">{types.length}</span>
      </summary>
      {open && (
        <div className="pb-3">
          <FoeTable types={types} />
        </div>
      )}
    </details>
  );
}

/** Chances in the player's language. */
function usePercent() {
  const lang = useLang();
  return (p: number) => percent(p, lang);
}

/** Each thing's name and its rule. */
function Rules<K extends string>({ of, name, rule }: { of: readonly K[]; name(k: K): string; rule(k: K): string }) {
  return (
    <dl className="mb-5 grid gap-x-3 gap-y-1.5 text-[0.9rem] sm:grid-cols-[auto_1fr]">
      {of.map((k) => (
        <div key={k} className="contents">
          <dt className="font-bold text-[#f0dcb4]">{name(k)}</dt>
          <dd className="mb-1 text-[#cdbb98] sm:mb-0">{rule(k)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The same with a picture of each. */
function Goods<K extends BeltItem | TrinketId>({ of, rule }: { of: readonly K[]; rule(id: K): string }) {
  return (
    <ul className="mb-5 grid gap-2.5 sm:grid-cols-2">
      {of.map((id) => (
        <li key={id} className="flex items-start gap-2.5">
          <ItemArt id={id} size={48} />
          <p className="min-w-0 text-[0.88rem] leading-snug text-[#cdbb98]">
            <span className="block font-bold text-[#f0dcb4]">{t(`item.${id}.name`)}</span>
            {rule(id)}
          </p>
        </li>
      ))}
    </ul>
  );
}

function Basics() {
  return (
    <>
      <Section title={t('help.turn.title')} body={t('help.turn.body')} />
      <Section title={t('help.move.title')} body={t('help.move.body')} />
      <Section title={t('help.travel.title')} body={t('help.travel.body')} />
      <Section title={t('help.doors.title')} body={t('help.doors.body')} />
      <Section title={t('help.search.title')} body={t('help.search.body')} />
      <Section title={t('help.camp.title')} body={t('help.camp.body')} />
    </>
  );
}

function Combat() {
  const { shapes } = useSettings();
  return (
    <>
      <Section title={t('help.dice.title')} body={t('help.dice.body')} />
      <div className="mb-4 flex flex-wrap gap-3">
        {(['blade', 'sun', 'moon', 'star'] as const).map((f) => (
          <figure key={f} className="f-socket flex items-center gap-2 px-3 py-2">
            <RuneFace face={f} size={30} shapes={shapes} />
            <figcaption className="text-[0.92rem] text-[#e3d3b4]">
              {t(`face.${f}`)}
              <span className="block text-[0.75rem] text-[#a8977a]">
                {f === 'blade' ? '×3 · ' + t('dice.attack') : f === 'sun' ? t('help.face.hero') : f === 'moon' ? t('help.face.foe') : t('help.face.both')}
              </span>
            </figcaption>
          </figure>
        ))}
      </div>
      <Section title={t('help.melee.title')} body={t('help.melee.body')} />
      <Section title={t('help.together.title')} body={t('help.together.body', { n: TOGETHER.dice, max: TOGETHER.most })} />
      <Section title={t('help.guard.title')} body={t('help.guard.body', { n: GUARD.range })} />
      <Section title={t('help.plans.title')} body={t('help.plans.body')} />
      <Section title={t('help.bosses.title')} body={t('help.bosses.body')} />
      <Section title={t('help.holds.title')} body={t('help.holds.body', { n: BOSS.steadyRounds })} />
      <Section title={t('help.body.title')} body={t('help.body.body', { n: DOWNED.body })} />
      <Section title={t('help.crit.title')} body={t('help.crit.body', { n: CRIT_BONUS })} />
    </>
  );
}

function Heroes() {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {HERO_ORDER.map((cls) => {
        const h = HEROES[cls];
        return (
          <li key={cls} className="f-socket flex gap-3 p-3">
            <FramedPortrait cls={cls} size={56} />
            <div className="min-w-0">
              <p className="f-title text-[1rem]">
                {t(`hero.${cls}.name`)} <span className="font-book text-[0.85rem] font-normal tracking-normal text-[#a8977a]">· {t(`hero.${cls}.class`)}</span>
              </p>
              <p className="mt-0.5 flex flex-wrap gap-x-3 gap-y-1 text-[0.8rem] text-[#cdbb98]">
                {heroBaseStats(h).map(([k, v]) => (
                  <span key={k} className="inline-flex items-center gap-1" title={t(`stat.${k}`)}>
                    <StatIcon stat={k} size={14} label={t(`stat.${k}`)} />
                    <span className="f-num">{k === 'speed' ? t('stat.speedValue', { n: v }) : v}</span>
                  </span>
                ))}
              </p>
              <p className="mt-1 text-[0.92rem] text-[#e3d3b4]">{heroAbility(cls)}</p>
              <p className="mt-1 text-[0.84rem] text-[#ffd9a0]">
                <span className="font-bold">{t(`skill.${h.skill}.name`)}:</span> {skillDesc(h.skill)}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Company() {
  return (
    <>
      <Section title={t('logbook.title')} body={t('help.logbook.body')} />
      <Section title={t('help.talents.title')} body={t('help.talents.body', { max: MAX_LEVEL, levels: CAMPAIGN.talentLevels.filter((l) => l <= MAX_LEVEL).join(', '), needs: CAPSTONE_NEEDS, waits: CAMPAIGN.waits })} />
      <Section title={t('help.lessons.title')} body={t('help.lessons.body', { ease: LESSONS.ease * 100, max: LESSONS.most })} />
      <div className="mb-4 grid gap-2 sm:grid-cols-2">
        {HERO_ORDER.map((cls) => (
          <section key={cls} className="f-socket p-3">
            <h4 className="f-title mb-1 text-[0.92rem]">{t(`hero.${cls}.name`)}</h4>
            {TALENT_PATHS[cls].map(({ id: path, talents }) => (
              <div key={path} className="mt-2">
                <h5 className="font-display text-[0.86rem] font-bold text-[#e8c27a]">{t(`path.${path}`)}</h5>
                <p className="mb-1 text-[0.8rem] text-[#a8977a] italic">{t(`path.${path}.desc`)}</p>
                <TalentList talents={talents} />
              </div>
            ))}
          </section>
        ))}
      </div>
      <Section title={t('help.bonds.title')} body={t('help.bonds.body')} />
      <div className="mb-4">
        <BondRules />
      </div>
      <Section title={t('help.road.title')} body={t('help.road.body')} />
      <Section title={t('help.blessings.title')} body={t('help.blessings.body')} />
      <ul className="mb-4 grid gap-2 sm:grid-cols-2">
        {BLESSING_IDS.map((id) => (
          <li key={id} className="f-socket px-3 py-2 text-[0.86rem] leading-snug text-[#cdbb98]">
            <b className={id === 'omen' ? 'text-[#ff9c86]' : 'text-[#ffd59a]'}>{t(`blessing.${id}`)}</b> {blessingRule(id)}
          </li>
        ))}
      </ul>
      <Section title={t('help.runes.title')} body={t('help.runes.body', { n: MASTER_TROPHIES })} />
      <Section title={t('journal.title')} body={t('help.journal.body')} />
      <Section title={t('daily.title')} body={t('help.daily.body')} />
      <Section title={t('help.reckoning.title')} body={t('help.reckoning.body', { purse: RECKONING.purse, level: MAX_LEVEL, every: RECKONING.levelEvery, max: CAMPAIGN.maxLevel })} />
      <Section title={t('help.oaths.title')} body={t('help.oaths.body')} />
      <ul className="mb-4 grid gap-2 sm:grid-cols-2">
        {OATH_IDS.map((id) => (
          <li key={id} className="f-socket px-3 py-2">
            <OathWords id={id} />
          </li>
        ))}
      </ul>
    </>
  );
}

function Magic() {
  return (
    <>
      <p className="mb-3 text-[0.95rem] leading-relaxed text-[#e3d3b4]">{t('help.magic.body', { n: MANA.perRound, vial: BELT_NUMBERS.vialMana, shrine: ROOM.shrineMana })}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {SCHOOLS.map((sc) => (
          <section key={sc} className="f-socket p-3">
            <h3 className="f-title mb-1 flex items-center gap-2 text-[1rem]">
              <SchoolIcon school={sc} /> {t(`school.${sc}`)}
            </h3>
            <ul className="flex flex-col gap-2">
              {spellsOfSchool(sc).map((sp) => (
                <li key={sp.id} className="flex items-center gap-2.5 text-[0.9rem]">
                  <SpellArt id={sp.id} size={38} />
                  <span className="min-w-0">
                    <span className="font-bold text-[#f0dcb4]">{t(`spell.${sp.id}.name`)}</span> <ManaCost n={sp.mana} className="mx-1" /> <span className="text-[#cdbb98]">{spellDesc(sp.id)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

function Loot() {
  const pct = usePercent();
  return (
    <>
      <Section
        title={t('help.drops.title')}
        body={t('help.drops.body', {
          item: Math.round(LOOT.itemChance * 100),
          per: LOOT.goldPerBody,
          extra: LOOT.goldStep * LOOT.goldSteps,
          pity: LOOT.pity,
          boss: LOOT.bossGold,
        })}
      />
      <h4 className="f-kicker mb-1.5">{t('help.drops.chance')}</h4>
      <ul className="mb-5 flex flex-wrap gap-1.5">
        {MONSTER_TYPES.map((m) => (
          <li key={m} className="rounded-sm bg-black/35 px-2 py-1 text-[0.8rem] text-[#e3d3b4] shadow-[inset_0_1px_2px_#000]">
            {t(`monster.${m}`)} <span className="f-num text-[#e8c27a]">{pct(dropChance(m, MONSTERS[m].body))}</span>
          </li>
        ))}
      </ul>
      <Section title={t('help.belt.title')} body={t('help.belt.body')} />
      <Goods of={BELT_ITEMS} rule={beltRule} />
      <Section title={t('help.trinkets.title')} body={t('help.trinkets.body', { n: TRINKET.offer })} />
      <Goods of={TRINKETS} rule={trinketRule} />
      <Section title={t('help.deck.title')} body={t('help.deck.body', { cards: CARDS.length, gold: CACHE_GOLD })} />
    </>
  );
}

function Finds() {
  return (
    <>
      <Section title={t('help.finds.title')} body={t('help.finds.body', { n: FIND_IDS.length })} />
      <Section title={t('help.grades.title')} body={t('help.grades.body')} />
      <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1.5">
        {GRADES.map((g) => (
          <li key={g}>
            <GradeTag grade={g} />
          </li>
        ))}
      </ul>
      <Section title={t('help.wear.title')} body={t('help.wear.body')} />
      <Section title={t('help.relics.title')} body={t('help.relics.body', { n: RELIC_IDS.length })} />
      <Section title={t('help.sets.title')} body={t('help.sets.body', { n: SET_IDS.length, shared: SET_IDS.filter((id) => setRule(id).shared).map((id) => t(`set.${id}.name`)).join(', ') })} />
      <Section title={t('help.gems.title')} body={t('help.gems.body')} />
      <Section
        title={t('help.orders.title')}
        body={t('help.orders.body', {
          chance: Math.round(TROPHY.chance * 100),
          common: TROPHY.common,
          delve: TROPHY.delve,
          road: TROPHY.road,
          n: ORDER_IDS.length,
          fittings: GRADES.map(fittingsOf).join(', '),
        })}
      />
      <ul className="mb-5 grid gap-2.5 sm:grid-cols-2">
        {PART_IDS.map((id) => (
          <li key={id} className="flex items-start gap-2.5">
            <PartArt id={id} size={44} />
            <p className="min-w-0 text-[0.88rem] leading-snug text-[#cdbb98]">
              <span className="block font-bold text-[#f0dcb4]">{partName(id)}</span>
              {t(`trophy.${id}.from`)}
            </p>
          </li>
        ))}
      </ul>
      <Section title={t('help.traders.title')} body={t('help.traders.body')} />
      <ul className="grid gap-2.5 sm:grid-cols-2">
        {TRADER_IDS.map((id) => {
          const trades = tradesOf(id);
          return (
            <li key={id} className="flex items-start gap-2.5">
              <TraderPortrait id={id} size={48} />
              <p className="min-w-0 text-[0.88rem] leading-snug text-[#cdbb98]">
                <span className="block font-bold text-[#f0dcb4]">
                  {t(`trader.${id}.title`)} <span className="font-normal text-[#a8977a]">· {t(`trader.${id}.name`)}</span>
                </span>
                {trades ? t('help.trader.deals', { trades }) : t('help.trader.all')}
              </p>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Foes() {
  const pct = usePercent();
  return (
    <>
      <p className="mb-3 text-[0.95rem] text-[#e3d3b4]">{t('help.foes.body')}</p>
      <FoeTable types={MONSTER_TYPES} lore />
      <h3 className="f-title mt-6 mb-2 text-[1.02rem]">{t('help.foes.habitats')}</h3>
      {HABITAT_IDS.map((id) => (
        <FoeGroup key={id} title={t(`habitat.${id}`)} types={HABITATS[id].kinds} />
      ))}
      <div className="mt-4">
        <FoeGroup title={t('help.foes.named')} types={NAMED} />
        <FoeGroup title={t('help.foes.lords')} types={LORD_IDS} />
      </div>
      <div className="mt-5">
        <Section
          title={t('help.elites.title')}
          body={t('help.elites.body', { body: ELITE.body, tide: -ELITE.tide, max: pct(Math.max(...ELITE.chance)), wander: pct(ELITE.tideChance) })}
        />
      </div>
      <ul className="mb-2 grid gap-1.5 sm:grid-cols-2">
        {ELITE_TRAITS.map((k) => (
          <li key={k} className="f-socket px-3 py-2 text-[0.86rem] leading-snug">
            <span className="block font-bold text-[#ffd29a]">{t(`elite.${k}`)}</span>
            <span className="text-[#cdbb98]">{eliteRule(k)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

function Dungeon() {
  const pct = usePercent();
  return (
    <>
      <Section title={t('help.terrain.title')} body={t('help.terrain.body')} />
      <Rules of={TERRAINS} name={(k) => t(`terrain.${k}`)} rule={terrainRule} />

      <Section title={t('help.pieces.title')} body={t('help.pieces.body')} />
      <Rules of={PIECE_TYPES} name={(k) => t(`piece.${k}`)} rule={pieceRule} />

      <Section title={t('help.tide.title')} body={t('help.tide.body', { max: DREAD.max })} />
      <p className="mb-3 -mt-2 text-[0.92rem] text-[#cdbb98]">{tr(tideRises())}</p>
      <h4 className="f-kicker mb-1.5">{t('help.tide.levels')}</h4>
      <ul className="mb-3 flex flex-col gap-1 text-[0.9rem]">
        {[0, ...DREAD.levels].map((from, level) => {
          const effect = TIDE_EFFECTS.find((e) => e.level === level);
          return (
            <li key={level} className="flex flex-wrap items-baseline gap-x-2">
              <span className="f-num w-5 text-right" style={{ color: TIDE_COLORS[level] }}>
                {level}
              </span>
              <span className="font-bold" style={{ color: TIDE_COLORS[level] }}>
                {t(`dread.level${level}`)}
              </span>
              <span className="text-[0.8rem] text-[#a8977a]">{t('help.tide.from', { n: from })}</span>
              <span className="basis-full pl-7 text-[#cdbb98] sm:basis-auto sm:pl-0">{effect ? tr(effect.text) : t('help.tide.none')}</span>
            </li>
          );
        })}
      </ul>
      <h4 className="f-kicker mb-1.5">{t('hud.tide.falls')}</h4>
      <ul className="mb-5 flex flex-wrap gap-1.5">
        {TIDE_FALLS.map((f) => (
          <li key={f.key} className="rounded-sm bg-black/35 px-2 py-1 text-[0.8rem] text-[#e3d3b4] shadow-[inset_0_1px_2px_#000]">
            {t(f.key)} <span className="f-num text-[#9fd0ff]">−{f.n}</span>
          </li>
        ))}
      </ul>

      <Section title={t('help.light.title')} body={t('help.light.body', { kindle: -DREAD.kindle, r: DREAD.kindleLight, heal: ROOM.shrineHeal, shrine: -DREAD.shrine })} />

      <Section title={t('help.events.title')} body={t('help.events.body', { from: EVENTS.fromRound, n: EVENT_CARDS.filter((c) => !c.biome).length })} />
      <ul className="mb-5 grid gap-1.5 sm:grid-cols-2">
        {EVENT_CARDS.filter((c) => !c.biome).map((c) => (
          <EventItem key={c.id} card={c} good={eventIsGood(c.id)} />
        ))}
      </ul>

      <Section title={t('help.vale.title')} body={t('help.vale.body', { watches: VALE.watches })} />
      <Section title={t('help.places.title')} body={t('help.places.body')} />
      <div className="mb-5 flex flex-col gap-4">
        {PLACES.map((k) => {
          const quest = QUESTS.find((q) => q.biome === k);
          return (
            <section key={k}>
              <h4 className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-bold text-[#f0dcb4]">{t(`help.place.${k}`)}</span>
                {quest && <span className="text-[0.8rem] text-[#a8977a] italic">{questT(quest.id, 'title')}</span>}
              </h4>
              <p className="mb-1.5 text-[0.9rem] leading-relaxed text-[#cdbb98]">{placeRule(k)}</p>
              <ul className="grid gap-1.5 sm:grid-cols-2">
                {EVENT_CARDS.filter((c) => c.biome === k).map((c) => (
                  <EventItem key={c.id} card={c} />
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      <Section title={t('help.rooms.title')} body={t('help.rooms.body')} />
      <ul className="mb-2 flex flex-col gap-1 text-[0.9rem]">
        {ROOM_WEIGHTS.map(([k, w]) => (
          <li key={k}>
            <span className="font-bold text-[#f0dcb4]">{t(`help.room.${k}`)}</span>{' '}
            <span className="f-num text-[#e8c27a]">{pct(w / ROOM_WEIGHTS.reduce((a, [, x]) => a + x, 0))}</span>{' '}
            <span className="text-[#cdbb98]">{roomRule(k)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

function Controls() {
  return (
    <>
      <p className="mb-3 text-[0.95rem] leading-relaxed text-[#e3d3b4]">{t('help.controls.mouse')}</p>
      <h3 className="f-title mb-2 text-[1.02rem]">{t('help.controls.keys')}</h3>
      <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1.5 text-[0.92rem] text-[#e3d3b4]">
        {(Object.entries(KEYS) as Array<[KeyId, readonly string[]]>).map(([id, codes]) => (
          <div key={id} className="contents">
            <dt className="flex gap-1">
              {codes.map((c) => (
                <span key={c} className="f-key !h-[1.9em] !min-w-[1.9em] !px-[0.45em] !text-[0.78rem]">
                  {keyLabel(c)}
                </span>
              ))}
            </dt>
            <dd>{t(`help.key.${id}`)}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

const PAGES = {
  basics: Basics,
  combat: Combat,
  heroes: Heroes,
  company: Company,
  magic: Magic,
  loot: Loot,
  finds: Finds,
  foes: Foes,
  dungeon: Dungeon,
  controls: Controls,
} satisfies Record<string, () => ReactElement>;
type Tab = keyof typeof PAGES;
const TAB_IDS = Object.keys(PAGES) as Tab[];

/** The tab chosen comes into sight in the row (it slides sideways on phones). */
const showTab = (el: HTMLElement | null) => {
  const row = el?.parentElement;
  if (row) row.scrollLeft = el.offsetLeft - row.offsetLeft - (row.clientWidth - el.offsetWidth) / 2;
};

/** The parts of a long page, to go straight to one: a phone shows an eighth of the longest. */
function Parts({ page }: { page: RefObject<HTMLDivElement | null> }) {
  const [parts, setParts] = useState<HTMLElement[]>([]);
  useEffect(() => setParts([...page.current!.querySelectorAll<HTMLElement>('h3.f-title')]), [page]);
  if (parts.length < 5) return null;
  return (
    <nav className="mb-4 flex flex-wrap gap-1.5" aria-label={t('help.on')}>
      {parts.map((h, i) => (
        <button
          key={i}
          className="f-choice min-h-11 px-3 text-[0.82rem]"
          onClick={() => {
            h.tabIndex = -1;
            h.focus({ preventScroll: true });
            h.scrollIntoView({ block: 'start' });
          }}
        >
          {h.textContent}
        </button>
      ))}
    </nav>
  );
}

export function Help({ onClose }: { onClose(): void }) {
  useLang();
  const [tab, setTab] = useState<Tab>('basics');
  const Page = PAGES[tab];
  const page = useRef<HTMLDivElement>(null);
  return (
    <Modal title={t('help.title')} onClose={onClose} wide>
      <div role="tablist" aria-label={t('help.title')} className="scroll-x mb-4 flex gap-1.5 sm:flex-wrap [@media(max-height:520px)]:flex-nowrap">
        {TAB_IDS.map((k) => (
          <button
            key={k}
            role="tab"
            id={`tab-${k}`}
            aria-selected={tab === k}
            aria-controls={`panel-${k}`}
            ref={tab === k ? showTab : undefined}
            className={`f-choice min-h-11 shrink-0 px-3 font-display text-[0.8rem] font-bold tracking-wide ${tab === k ? 'is-on' : ''}`}
            onClick={() => setTab(k)}
          >
            {t(`help.tab.${k}`)}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        <Parts key={tab} page={page} />
        <div ref={page} className="[&_h3]:scroll-mt-3 [&_h3]:outline-none">
          <Page />
        </div>
      </div>
    </Modal>
  );
}
