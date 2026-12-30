// The pages of Help, each a few screens of a phone at most: what is long lies folded in a list. The
// numbers are the rules' own.
import type { ReactElement } from 'react';
import { BLESSING_IDS } from '../../../content/blessings';
import { BOSS } from '../../../content/bosses';
import { HABITATS, HABITAT_IDS, LORD_IDS, NAMED } from '../../../content/bestiary/habitats';
import { LESSONS } from '../../../content/difficulty';
import { DOWNED } from '../../../content/downed';
import { DREAD } from '../../../content/dread';
import { ELITE } from '../../../content/elites';
import { EVENT_CARDS, EVENTS, ROOM, ROOM_WEIGHTS } from '../../../content/events';
import { FIND_IDS } from '../../../content/finds/finds';
import { GRADES } from '../../../content/finds/grades';
import { RELIC_IDS } from '../../../content/finds/legends';
import { SET_IDS, setRule } from '../../../content/finds/sets';
import { CAMPAIGN, CAPSTONE_NEEDS, MAX_LEVEL, TALENT_PATHS } from '../../../content/growth';
import { GUARD, TOGETHER } from '../../../content/guard';
import { HEROES } from '../../../content/heroes';
import { BELT_NUMBERS } from '../../../content/items';
import { CRIT_BONUS, dropChance, LOOT } from '../../../content/loot';
import { MONSTERS } from '../../../content/monsters';
import { ORDER_IDS } from '../../../content/orders';
import { QUESTS } from '../../../content/quests';
import { OATH_IDS, RECKONING } from '../../../content/reckoning';
import { MANA, SCHOOLS, spellsOfSchool } from '../../../content/spells';
import { TRADER_IDS } from '../../../content/traders';
import { CACHE_GOLD, CARDS } from '../../../content/treasure';
import { TRINKET } from '../../../content/trinkets';
import { fittingsOf, PART_IDS, TROPHY } from '../../../content/trophies';
import { VALE } from '../../../content/world/places';
import { REGION_IDS } from '../../../content/world/region';
import { MASTER_TROPHIES } from '../../../engine/gear';
import { BELT_ITEMS, type Biome, ELITE_TRAITS, HERO_ORDER, MONSTER_TYPES, PIECE_TYPES, type PieceType, type Terrain, TERRAINS, TOOL_TYPES, TRAP_TYPES, TRINKETS } from '../../../engine/types';
import { useSettings } from '../../../game/settings';
import { keyLabel, t } from '../../../i18n';
import { useLang } from '../../useLang';
import { BondRules } from '../../camp/BondRules';
import { blessingRule } from '../../camp/Road';
import { TalentList } from '../../camp/Talents';
import { RuneFace, SchoolIcon } from '../../components/art';
import { beltRule, eliteRule, eventIsGood, heroAbility, percent, pieceRule, placeRule, roomRule, skillDesc, spellDesc, terrainRule, trapRule, trinketRule } from '../../contentText';
import { GradeTag } from '../../forge/grade';
import { Icon } from '../../forge/icons';
import { PartArt } from '../../forge/itemArt';
import { FramedPortrait } from '../../forge/parts';
import { SpellArt } from '../../forge/spellArt';
import { heroBaseStats, StatIcon } from '../../forge/stats';
import { KEYS, type KeyId } from '../../hud/keys';
import { ManaCost } from '../../hud/Mana';
import { LAND_LOOK, landName } from '../../lands';
import { TraderPortrait, tradesOf } from '../../market/Trader';
import { partName } from '../../orders/parts';
import { OathWords } from '../../reckoning/oaths';
import { questT, tr } from '../../text';
import { TIDE_COLORS, TIDE_EFFECTS, TIDE_FALLS, tideRises } from '../../tide';
import { Card, Cards, EventItem, FoeTable, Goods, List, Pictured, PicturedItem, Rules, Topic } from './parts';

/** The kinds of place beyond the vaults (0.9), each with a rule of its own. */
export const PLACES: Biome[] = ['graveyard', 'cavern', 'sunken', 'ruin'];

/** Chances in the player's language. */
function usePercent() {
  const lang = useLang();
  return (p: number) => percent(p, lang);
}

function Basics() {
  return (
    <>
      <Topic title={t('help.turn.title')} body={t('help.turn.body')} />
      <Topic title={t('help.move.title')} body={t('help.move.body')} />
      <Topic title={t('help.travel.title')} body={t('help.travel.body')} />
      <Topic title={t('help.doors.title')} body={t('help.doors.body')} />
      <Topic title={t('help.search.title')} body={t('help.search.body')} />
    </>
  );
}

function Combat() {
  const { shapes } = useSettings();
  return (
    <>
      <Topic title={t('help.dice.title')} body={t('help.dice.body')}>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:gap-3">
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
      </Topic>
      <Topic title={t('help.melee.title')} body={t('help.melee.body')} />
      <Topic title={t('help.together.title')} body={t('help.together.body', { n: TOGETHER.dice, max: TOGETHER.most })} />
      <Topic title={t('help.guard.title')} body={t('help.guard.body', { n: GUARD.range })} />
      <Topic title={t('help.body.title')} body={t('help.body.body', { n: DOWNED.body })} />
      <Topic title={t('help.crit.title')} body={t('help.crit.body', { n: CRIT_BONUS })} />
    </>
  );
}

function Heroes() {
  return (
    <>
      <ul className="mb-5 grid gap-3 sm:grid-cols-2">
        {HERO_ORDER.map((cls) => {
          const h = HEROES[cls];
          return (
            <li key={cls} data-topic className="f-socket flex gap-3 p-3">
              <FramedPortrait cls={cls} size={56} />
              <div data-words className="min-w-0">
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
      <Topic title={t('help.talents.title')} body={t('help.talents.body', { max: MAX_LEVEL, levels: CAMPAIGN.talentLevels.filter((l) => l <= MAX_LEVEL).join(', '), needs: CAPSTONE_NEEDS, waits: CAMPAIGN.waits })}>
        {HERO_ORDER.map((cls) => (
          <List key={cls} title={t('help.fold.talents', { hero: t(`hero.${cls}.name`) })}>
            <div className="grid gap-3 sm:grid-cols-2">
              {TALENT_PATHS[cls].map(({ id: path, talents }) => (
                <section key={path} data-entry>
                  <h4 className="font-display text-[0.9rem] font-bold text-[#e8c27a]">{t(`path.${path}`)}</h4>
                  <p className="mb-1 text-[0.8rem] text-[#a8977a] italic">{t(`path.${path}.desc`)}</p>
                  <TalentList talents={talents} />
                </section>
              ))}
            </div>
          </List>
        ))}
      </Topic>
    </>
  );
}

function Magic() {
  return (
    <>
      <Topic title={t('stat.mana')} body={t('help.magic.body', { n: MANA.perRound, vial: BELT_NUMBERS.vialMana, shrine: ROOM.shrineMana })}>
        {SCHOOLS.map((sc) => (
          <List key={sc} title={t(`school.${sc}`)} n={spellsOfSchool(sc).length}>
            <ul className="grid gap-2 sm:grid-cols-2">
              {spellsOfSchool(sc).map((sp) => (
                <li key={sp.id} data-entry className="flex items-center gap-2.5 text-[0.9rem]">
                  <SpellArt id={sp.id} size={38} />
                  <span className="min-w-0">
                    <span className="font-bold text-[#f0dcb4]">{t(`spell.${sp.id}.name`)}</span> <ManaCost n={sp.mana} className="mx-1" /> <span className="text-[#cdbb98]">{spellDesc(sp.id)}</span>
                  </span>
                  <SchoolIcon school={sc} />
                </li>
              ))}
            </ul>
          </List>
        ))}
      </Topic>
    </>
  );
}

function Camp() {
  return (
    <>
      <Topic title={t('help.camp.title')} body={t('help.camp.body')} />
      <Topic title={t('logbook.title')} body={t('help.logbook.body')} />
      <Topic title={t('help.traders.title')} body={t('help.traders.body')}>
        <div className="mt-3">
          <Pictured>
            {TRADER_IDS.map((id) => {
              const trades = tradesOf(id);
              return (
                <PicturedItem
                  key={id}
                  art={<TraderPortrait id={id} size={48} />}
                  name={
                    <>
                      {t(`trader.${id}.title`)} <span className="font-normal text-[#a8977a]">· {t(`trader.${id}.name`)}</span>
                    </>
                  }
                >
                  {trades ? t('help.trader.deals', { trades }) : t('help.trader.all')}
                </PicturedItem>
              );
            })}
          </Pictured>
        </div>
      </Topic>
      <Topic title={t('help.bonds.title')} body={t('help.bonds.body')}>
        <List title={t('help.fold.bonds')}>
          <BondRules />
        </List>
      </Topic>
      <Topic title={t('help.road.title')} body={t('help.road.body')} />
      <Topic title={t('help.lessons.title')} body={t('help.lessons.body', { ease: LESSONS.ease * 100, max: LESSONS.most })} />
      <Topic title={t('help.blessings.title')} body={t('help.blessings.body')}>
        <List title={t('help.fold.blessings', { n: BLESSING_IDS.length })}>
          <Cards>
            {BLESSING_IDS.map((id) => (
              <Card key={id} name={t(`blessing.${id}`)} tone={id === 'omen' ? 'text-[#ff9c86]' : undefined}>
                {blessingRule(id)}
              </Card>
            ))}
          </Cards>
        </List>
      </Topic>
      <Topic title={t('daily.title')} body={t('help.daily.body')} />
      <Topic title={t('journal.title')} body={t('help.journal.body')} />
    </>
  );
}

/** Once the story has ended. */
function Again() {
  return (
    <>
      <Topic title={t('help.reckoning.title')} body={t('help.reckoning.body', { purse: RECKONING.purse, level: MAX_LEVEL, max: CAMPAIGN.maxLevel })} />
      <Topic title={t('help.oaths.title')} body={t('help.oaths.body')}>
        <List title={t('help.fold.oaths', { n: OATH_IDS.length })}>
          <ul className="grid gap-2 sm:grid-cols-2">
            {OATH_IDS.map((id) => (
              <li key={id} data-entry className="f-socket px-3 py-2">
                <OathWords id={id} />
              </li>
            ))}
          </ul>
        </List>
      </Topic>
    </>
  );
}

function Loot() {
  const pct = usePercent();
  return (
    <>
      <Topic
        title={t('help.drops.title')}
        body={t('help.drops.body', {
          item: Math.round(LOOT.itemChance * 100),
          per: LOOT.goldPerBody,
          extra: LOOT.goldStep * LOOT.goldSteps,
          pity: LOOT.pity,
          boss: LOOT.bossGold,
        })}
      >
        <List title={t('help.drops.chance')}>
          <ul className="flex flex-wrap gap-1.5">
            {MONSTER_TYPES.map((m) => (
              <li key={m} data-entry className="rounded-sm bg-black/35 px-2 py-1 text-[0.8rem] text-[#e3d3b4] shadow-[inset_0_1px_2px_#000]">
                {t(`monster.${m}`)} <span className="f-num text-[#e8c27a]">{pct(dropChance(m, MONSTERS[m].body))}</span>
              </li>
            ))}
          </ul>
        </List>
      </Topic>
      <Topic title={t('help.belt.title')} body={t('help.belt.body')}>
        <List title={t('help.fold.belt', { n: BELT_ITEMS.length })}>
          <Goods of={BELT_ITEMS} rule={beltRule} />
        </List>
      </Topic>
      <Topic title={t('help.trinkets.title')} body={t('help.trinkets.body', { n: TRINKET.offer })}>
        <List title={t('help.fold.trinkets', { n: TRINKETS.length })}>
          <Goods of={TRINKETS} rule={trinketRule} />
        </List>
      </Topic>
      <Topic title={t('help.deck.title')} body={t('help.deck.body', { cards: CARDS.length, gold: CACHE_GOLD })} />
    </>
  );
}

function Finds() {
  return (
    <>
      <Topic title={t('help.finds.title')} body={t('help.finds.body', { n: FIND_IDS.length })} />
      <Topic title={t('help.grades.title')} body={t('help.grades.body')}>
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">
          {GRADES.map((g) => (
            <li key={g}>
              <GradeTag grade={g} />
            </li>
          ))}
        </ul>
      </Topic>
      <Topic title={t('help.wear.title')} body={t('help.wear.body')} />
      <Topic title={t('help.relics.title')} body={t('help.relics.body', { n: RELIC_IDS.length })} />
      <Topic title={t('help.sets.title')} body={t('help.sets.body', { n: SET_IDS.length, shared: SET_IDS.filter((id) => setRule(id).shared).map((id) => t(`set.${id}.name`)).join(', ') })} />
      <Topic title={t('help.gems.title')} body={t('help.gems.body')} />
      <Topic title={t('help.runes.title')} body={t('help.runes.body', { n: MASTER_TROPHIES })} />
      <Topic
        title={t('help.orders.title')}
        body={t('help.orders.body', { chance: Math.round(TROPHY.chance * 100), common: TROPHY.common, n: ORDER_IDS.length, fittings: GRADES.map(fittingsOf).join(', ') })}
      >
        <p data-entry className="mt-2 text-[0.88rem] leading-relaxed text-[#cdbb98]">
          {t('help.orders.again', { delve: TROPHY.delve, road: TROPHY.road })}
        </p>
        <List title={t('help.fold.trophies')}>
          <Pictured>
            {PART_IDS.map((id) => (
              <PicturedItem key={id} art={<PartArt id={id} size={44} />} name={partName(id)}>
                {t(`trophy.${id}.from`)}
              </PicturedItem>
            ))}
          </Pictured>
        </List>
      </Topic>
    </>
  );
}

function Foes() {
  const pct = usePercent();
  return (
    <>
      <Topic title={t('help.tab.foes')} body={t('help.foes.body')} />
      <Topic title={t('help.plans.title')} body={t('help.plans.body')} />
      <Topic title={t('help.bosses.title')} body={t('help.bosses.body')} />
      <Topic title={t('help.holds.title')} body={t('help.holds.body', { n: BOSS.steadyRounds })} />
      <Topic
        title={t('help.elites.title')}
        body={t('help.elites.body', { body: ELITE.body, tide: -ELITE.tide, max: pct(Math.max(...ELITE.chance)), wander: pct(ELITE.tideChance) })}
      >
        <List title={t('help.fold.elites', { n: ELITE_TRAITS.length })}>
          <Cards>
            {ELITE_TRAITS.map((k) => (
              <Card key={k} name={t(`elite.${k}`)}>
                {eliteRule(k)}
              </Card>
            ))}
          </Cards>
        </List>
      </Topic>
      <Topic title={t('help.foes.habitats')}>
        <List title={t('help.fold.story')} n={MONSTER_TYPES.length}>
          <FoeTable types={MONSTER_TYPES} lore />
        </List>
        {HABITAT_IDS.map((id) => (
          <List key={id} title={t(`habitat.${id}`)} n={HABITATS[id].kinds.length}>
            <FoeTable types={HABITATS[id].kinds} />
          </List>
        ))}
        <List title={t('help.foes.named')} n={NAMED.length}>
          <FoeTable types={NAMED} />
        </List>
        <List title={t('help.foes.lords')} n={LORD_IDS.length}>
          <FoeTable types={LORD_IDS} />
        </List>
      </Topic>
    </>
  );
}

/** The grounds and the tools met less often, folded away. */
const RARE_GROUND: ReadonlySet<Terrain> = new Set<Terrain>(['mud', 'ice', 'brambles', 'web', 'bones', 'acid', 'grass', 'oil']);
const TOOLS: ReadonlySet<PieceType> = new Set<PieceType>(TOOL_TYPES);

function Dungeon() {
  const pct = usePercent();
  const weight = ROOM_WEIGHTS.reduce((a, [, x]) => a + x, 0);
  return (
    <>
      <Topic title={t('help.terrain.title')} body={t('help.terrain.body')}>
        <Rules of={TERRAINS.filter((k) => !RARE_GROUND.has(k))} name={(k) => t(`terrain.${k}`)} rule={terrainRule} />
        <List title={t('help.fold.rare')} n={RARE_GROUND.size}>
          <Rules of={[...RARE_GROUND]} name={(k) => t(`terrain.${k}`)} rule={terrainRule} />
        </List>
      </Topic>
      <Topic title={t('help.pieces.title')} body={t('help.pieces.body')}>
        <Rules of={PIECE_TYPES.filter((k) => !TOOLS.has(k))} name={(k) => t(`piece.${k}`)} rule={pieceRule} />
        <List title={t('help.fold.rare')} n={TOOL_TYPES.length}>
          <Rules of={TOOL_TYPES} name={(k) => t(`piece.${k}`)} rule={pieceRule} />
        </List>
      </Topic>
      <Topic title={t('help.traps.title')} body={t('help.traps.body')}>
        <List title={t('help.fold.traps')} n={TRAP_TYPES.length}>
          <Rules of={TRAP_TYPES} name={(k) => t('hud.trapLabel', { type: t(`trap.${k}`) })} rule={trapRule} />
        </List>
      </Topic>
      <Topic title={t('help.rooms.title')} body={t('help.rooms.body')}>
        <ul className="mt-2 flex flex-col gap-1 text-[0.9rem]">
          {ROOM_WEIGHTS.map(([k, w]) => (
            <li key={k} data-entry>
              <span className="font-bold text-[#f0dcb4]">{t(`help.room.${k}`)}</span> <span className="f-num text-[#e8c27a]">{pct(w / weight)}</span>{' '}
              <span className="text-[#cdbb98]">{roomRule(k)}</span>
            </li>
          ))}
        </ul>
      </Topic>
    </>
  );
}

function Tide() {
  const cards = EVENT_CARDS.filter((c) => !c.biome);
  return (
    <>
      <Topic title={t('help.tide.title')} body={t('help.tide.body', { max: DREAD.max })}>
        <p data-entry className="mt-2 text-[0.92rem] text-[#cdbb98]">
          {tr(tideRises())}
        </p>
        <h4 className="f-kicker mt-3 mb-1.5">{t('help.tide.levels')}</h4>
        <ul className="flex flex-col gap-1 text-[0.9rem]">
          {[0, ...DREAD.levels].map((from, level) => {
            const effect = TIDE_EFFECTS.find((e) => e.level === level);
            return (
              <li key={level} data-entry className="flex flex-wrap items-baseline gap-x-2">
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
        <h4 className="f-kicker mt-3 mb-1.5">{t('hud.tide.falls')}</h4>
        <ul className="flex flex-wrap gap-1.5">
          {TIDE_FALLS.map((f) => (
            <li key={f.key} data-entry className="rounded-sm bg-black/35 px-2 py-1 text-[0.8rem] text-[#e3d3b4] shadow-[inset_0_1px_2px_#000]">
              {t(f.key)} <span className="f-num text-[#9fd0ff]">−{f.n}</span>
            </li>
          ))}
        </ul>
      </Topic>
      <Topic title={t('help.light.title')} body={t('help.light.body', { kindle: -DREAD.kindle, r: DREAD.kindleLight, heal: ROOM.shrineHeal, shrine: -DREAD.shrine })} />
      <Topic title={t('help.events.title')} body={t('help.events.body', { from: EVENTS.fromRound, n: cards.length })}>
        <List title={t('help.fold.cards', { n: cards.length })}>
          <Cards>
            {cards.map((c) => (
              <EventItem key={c.id} card={c} good={eventIsGood(c.id)} />
            ))}
          </Cards>
        </List>
      </Topic>
    </>
  );
}

function Places() {
  return (
    <>
      <Topic title={t('help.vale.title')} body={t('help.vale.body', { watches: VALE.watches })} />
      <Topic title={t('help.vale.peopleTitle')} body={t('help.vale.people')} />
      <Topic title={t('help.lands.title')} body={t('help.lands.body')}>
        <ul className="mt-2 flex flex-col gap-2">
          {REGION_IDS.map((id) => (
            <li key={id} data-entry className="f-socket flex items-start gap-3 px-3 py-2.5">
              <span className="mt-0.5" style={{ color: LAND_LOOK[id].tint }}>
                <Icon name={LAND_LOOK[id].icon} size={24} />
              </span>
              <span className="min-w-0 text-[0.92rem] leading-snug text-[#cdbb98]">
                <b className="block font-display text-[#f0dcb4]">{landName(id)}</b>
                {t(`region.${id}.rule`)}
              </span>
            </li>
          ))}
        </ul>
      </Topic>
      <Topic title={t('help.places.title')} body={t('help.places.body')} />
      {PLACES.map((k) => {
        const quest = QUESTS.find((q) => q.biome === k);
        const cards = EVENT_CARDS.filter((c) => c.biome === k);
        return (
          <section key={k} data-topic className="mb-5">
            <div data-words>
              <h4 className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-bold text-[#f0dcb4]">{t(`help.place.${k}`)}</span>
                {quest && <span className="text-[0.8rem] text-[#a8977a] italic">{questT(quest.id, 'title')}</span>}
              </h4>
              <p className="text-[0.9rem] leading-relaxed text-[#cdbb98]">{placeRule(k)}</p>
            </div>
            <List title={t('help.fold.placeCards', { n: cards.length })}>
              <Cards>
                {cards.map((c) => (
                  <EventItem key={c.id} card={c} />
                ))}
              </Cards>
            </List>
          </section>
        );
      })}
    </>
  );
}

function Controls() {
  return (
    <>
      <Topic title={t('help.controls.title')} body={t('help.controls.mouse')} />
      <Topic title={t('help.controls.keys')}>
        <dl className="mt-1 grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1.5 text-[0.92rem] text-[#e3d3b4]">
          {(Object.entries(KEYS) as Array<[KeyId, readonly string[]]>).map(([id, codes]) => (
            <div key={id} data-entry className="contents">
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
      </Topic>
    </>
  );
}

export const PAGES = {
  basics: Basics,
  combat: Combat,
  foes: Foes,
  heroes: Heroes,
  magic: Magic,
  loot: Loot,
  finds: Finds,
  camp: Camp,
  dungeon: Dungeon,
  tide: Tide,
  places: Places,
  again: Again,
  controls: Controls,
} satisfies Record<string, () => ReactElement>;
