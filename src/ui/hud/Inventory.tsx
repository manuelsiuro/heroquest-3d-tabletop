// A hero's inventory: vitals, fighting stats with where each point comes from, the gear worn
// (with its picture), the trinket, the belt of consumables (usable on the hero's own turn), relic,
// spells and active effects. Opened by tapping the selected hero's card again, the bag button
// or the I key. Gear itself is bought from a trader: at the camp, or on the quest's map.
import { useState } from 'react';
import type { FindId } from '../../content/finds/finds';
import { newFinds } from '../../engine/finds/carry';
import { canUseFind } from '../../engine/finds/targets';
import { foesAwake, heroById, onBoard } from '../../engine/queries';
import { HERO_ORDER, type GameState, type HeroClass } from '../../engine/types';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { HeroLevel } from '../camp/LevelUp';
import { useViewport } from '../components/hooks';
import { Modal } from '../components/Modal';
import { heroAbility } from '../contentText';
import { FramedPortrait } from '../forge/parts';
import { StatIcon } from '../forge/stats';
import { beltRows, type InventoryUse } from './beltRows';
import { useFindOrder } from '../finds/FindOrderBar';
import { NewDot } from '../forge/grade';
import { Finds, type FindActions } from './Finds';
import { GrowthSocket } from './Growth';
import { Belt, Effects, Spells, Stats, Valuables, Vitals, Worn } from './InventoryParts';
import { KEYS } from './keys';
import { PackGrid, PackSheet } from './PackGrid';
import { packItems } from './packItems';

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
  // items are used by the hero whose turn it is, through the same rules as the action bar
  const mine = s.phase === 'heroes' && s.active === h.id && onBoard(h) && !props.busy;
  const notYet = !onBoard(h) ? '' : t('inv.onTurn', { hero: t(`hero.${h.id}.name`) });
  const belt = beltRows(s, h, mine, notYet);
  const finds = {
    h,
    party: s.heroes.filter((o) => o.alive),
    others: foesAwake(s) ? [] : s.heroes.filter((o) => o.id !== h.id && o.alive).map((o) => o.id),
    hint: foesAwake(s) ? t('err.findFight') : undefined,
    free: s.phase === 'heroes' && h.alive && !props.busy,
    on: props.finds,
    use: { round: s.round, mine, error: (id: FindId) => canUseFind(s, h, id), use: props.finds.use },
  };
  // a phone: everything worn and carried in one grid, one of them told of at a time
  const small = useViewport((w, vh) => w < 768 || vh < 520);
  const [open, setOpen] = useState<string | null>(null);
  const { order, bar } = useFindOrder(h);
  const carried = small ? packItems(h, belt, finds, props.onUse, order) : [];
  const told = carried.find((i) => i.key === open);
  const newCount = (c: HeroClass) => {
    const n = newFinds(heroById(s, c)).length;
    return n ? t('find.newCount', { n }) : '';
  };
  const status = !h.alive ? t('hud.fallen') : h.escaped ? t('hud.escaped') : '';

  return (
    <Modal title={t(`hero.${h.id}.name`)} kicker={t('inv.title')} onClose={props.onClose} wide closeKey={KEYS.inventory[0]} footer={told && <PackSheet item={told} />}>
      {/* the company: look at another hero's pack without changing whose turn it is */}
      <div className="mb-4 flex justify-center gap-2 [@media(max-height:520px)]:mb-2" role="tablist" aria-label={t('campaign.party')}>
        {HERO_ORDER.filter((c) => s.heroes.some((x) => x.id === c)).map((c) => (
          <button
            key={c}
            role="tab"
            aria-selected={c === h.id}
            aria-label={[t(`hero.${c}.name`), newCount(c)].filter(Boolean).join(', ')}
            className={`relative rounded-sm transition ${c === h.id ? '' : 'opacity-60 hover:opacity-100'}`}
            onClick={() => {
              setOpen(null);
              props.onSwitch(c);
            }}
            data-autofocus={c === h.id ? true : undefined}
          >
            <FramedPortrait cls={c} size={48} hot={c === h.id} dim={!onBoard(heroById(s, c))} />
            {newCount(c) && <NewDot />}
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
          {bar}
          <PackGrid
            items={carried}
            open={open}
            onOpen={(key) => {
              setOpen(key);
              const item = carried.find((i) => i.key === key);
              if (item?.fresh) props.finds.look(h.id, [item.find!]);
            }}
          />
        </div>
      )}

      {/* the campaign's level and talents; then a delve hero's level and experience */}
      <HeroLevel h={h} />
      {h.growth && <GrowthSocket h={h} onChoose={props.onGrow && s.phase === 'heroes' && !props.busy ? () => props.onGrow!(h.id) : undefined} />}

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <Vitals h={h} />
          <Stats h={h} />
          <Spells h={h} />
        </div>

        <div>
          {!small && (
            <>
              <Worn h={h} />
              <Belt belt={belt} mine={mine} notYet={notYet} onUse={props.onUse} />
              <Finds {...finds} />
              <Valuables h={h} />
            </>
          )}
          <Effects h={h} />
        </div>
      </div>

      {!small && <p className="mt-4 border-t border-[#3a3029] pt-3 text-[0.74rem] text-[#a08f74] italic">{t('inv.gearNote')}</p>}
    </Modal>
  );
}
