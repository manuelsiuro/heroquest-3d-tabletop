// Harrow Vale: the land as a map on the table (render/vale), the company walking its roads, and what
// there is to do where it stands. Rules: engine/vale.ts and engine/journey.ts.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { paidReward } from '../../content/difficulty';
import { questById, QUESTS } from '../../content/quests';
import { PLACE_IDS, PLACES, VALE, type PlaceId } from '../../content/world/places';
import { weatherOf } from '../../content/world/weather';
import { companyGold, type Campaign } from '../../engine/campaign';
import { boardId, buyFood, canBuyFood, canSleep, doDeed, flee, makeCamp, questHere, sleepAtInn, walkTo, worldOf } from '../../engine/journey';
import { promises } from '../../engine/talk';
import type { GameState } from '../../engine/types';
import { deedReady, isNight, tripOf, wayTo } from '../../engine/vale';
import { audio } from '../../game/audio';
import { useSettings } from '../../game/settings';
import { t, useLang } from '../../i18n';
import { createValeMap, type ValeMap } from '../../render/vale/valeMap';
import { blessingRule } from '../camp/Road';
import { useTransient, useViewport } from '../components/hooks';
import { Modal } from '../components/Modal';
import { Icon, type IconName } from '../forge/icons';
import { ScreenHeader } from '../forge/screen';
import { TraderPortrait } from '../market/Trader';
import { useShort } from '../stage/menuStage';
import { questT } from '../text';

const WATCH_ICON: readonly IconName[] = ['flame', 'flame', 'candle', 'eye'];

/** One thing to do here: its name, what it brings, and why not. */
function Deed(props: { icon: IconName; label: string; note?: string; cost?: number; main?: boolean; disabled?: boolean; onClick(): void }) {
  return (
    <button
      className={`f-btn w-full !justify-start gap-3 !px-4 text-left ${props.main ? 'f-btn-ember !min-h-[52px]' : '!min-h-12'}`}
      disabled={props.disabled}
      onClick={props.onClick}
    >
      <Icon name={props.icon} size={18} className="shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block text-[0.95rem] leading-tight">{props.label}</span>
        {props.note && <span className="block font-[family-name:var(--font-book)] text-[0.82rem] leading-snug font-normal tracking-normal normal-case opacity-85">{props.note}</span>}
      </span>
      {props.cost !== undefined && (
        <span className="f-num flex shrink-0 items-center gap-1 text-[0.86rem]">
          <Icon name="coin" size={13} />
          {props.cost}
        </span>
      )}
    </button>
  );
}

export function ValeScreen(props: {
  campaign: Campaign;
  /** A quest left half way (any quest of the campaign): the vale waits for it. */
  away: GameState | null;
  onCampaign(c: Campaign): void;
  onPlay(questId: string): void;
  onResume(): void;
  onDrop(): void;
  onCamp(): void;
  onBack(): void;
  onHelp(): void;
  onSettings(): void;
}) {
  useLang();
  const settings = useSettings();
  const c = props.campaign;
  const w = useMemo(() => worldOf(c), [c]);
  const [sel, setSel] = useState<PlaceId>(w.ambush?.to ?? w.at);
  const [walking, setWalking] = useState(false);
  const [failed, setFailed] = useState(false);
  const [note, setNote] = useTransient<string>(5200);
  const tall = useViewport((vw, vh) => vw / Math.max(1, vh) < 0.9);
  const short = useShort();

  const canvas = useRef<HTMLCanvasElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const map = useRef<ValeMap | null>(null);
  const labels = useRef(new Map<PlaceId, HTMLElement>());
  const alive = useRef(true);
  const pick = (p: PlaceId) => {
    if (walking || w.ambush) return;
    if (p !== sel) audio.play('page');
    setSel(p);
    map.current?.focus(p);
  };
  const pickRef = useRef(pick);
  pickRef.current = pick;

  // ---------------------------------------------------------------- the map
  const { quality, reducedMotion } = settings;
  useEffect(() => {
    alive.current = true;
    if (!canvas.current) return;
    try {
      map.current = createValeMap(canvas.current, {
        quality: quality === 'auto' ? (matchMedia('(pointer: coarse)').matches ? 'medium' : 'high') : quality,
        reducedMotion,
        onPick: (p) => pickRef.current(p),
        onLabel: (p, x, y) => {
          const el = labels.current.get(p);
          if (el) el.style.transform = `translate(calc(${x.toFixed(1)}px - 50%), ${(y + 16).toFixed(1)}px)`;
        },
      });
      if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__vale = map.current;
    } catch (e) {
      console.warn('vale map', e);
      setFailed(true);
    }
    const ro = new ResizeObserver(() => {
      map.current?.resize();
      layRef.current();
    });
    ro.observe(canvas.current);
    if (panel.current) ro.observe(panel.current);
    return () => {
      alive.current = false;
      ro.disconnect();
      map.current?.dispose();
      map.current = null;
    };
    // a fresh map per quality only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quality]);
  useEffect(() => map.current?.setReducedMotion(reducedMotion), [reducedMotion]);
  const lay = () => {
    const el = panel.current;
    if (el) map.current?.inset(tall ? 0 : el.offsetWidth, tall ? el.offsetHeight : 0);
  };
  const layRef = useRef(lay);
  layRef.current = lay;

  const way = useMemo(() => (sel === w.at || w.ambush ? [] : wayTo(w, sel)), [w, sel]);
  useEffect(() => {
    lay();
    map.current?.show({ at: w.at, seen: w.seen, watch: w.watch, weather: weatherOf(w.day), beacon: w.facts.includes('won:crown'), won: c.completed, way: walking ? [] : way, barred: w.ambush?.to });
    // `lay` reads the layout as it is
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, c.completed, way, walking, tall, quality]);

  // ---------------------------------------------------------------- doing things
  const change = (next: Campaign, words: string, sound = 'select') => {
    audio.play(sound);
    props.onCampaign(next);
    const hungry = next.blessing === 'omen' && c.blessing !== 'omen';
    setNote(hungry ? `${words} ${t('vale.hungry')}` : words);
  };
  const setOut = async () => {
    if (walking || !way.length) return;
    audio.play('select');
    setWalking(true);
    let now = c;
    for (const p of way) {
      const next = walkTo(now, p);
      const barred = Boolean(worldOf(next).ambush);
      await map.current?.walk(worldOf(now).at, p, barred);
      if (!alive.current) return;
      if (next.blessing === 'omen' && now.blessing !== 'omen') setNote(t('vale.hungry'));
      now = next;
      props.onCampaign(now);
      if (barred) {
        audio.play('error');
        break;
      }
    }
    setWalking(false);
  };

  // ---------------------------------------------------------------- the panel
  const here = sel === w.at;
  const place = PLACES[sel];
  const wonAt = (p: PlaceId) => w.facts.includes(`won:${PLACES[p].story ?? PLACES[p].quest}`);
  const won = wonAt(sel);
  const quest = won ? null : place.story ? questById(place.story) : place.quest ? questById(boardId(c, place.quest)) : null;
  /** The next chapter of the campaign, and the ruin over it. */
  const next = QUESTS.find((q) => !c.completed.includes(q.id));
  const nextAt = PLACE_IDS.find((p) => next && PLACES[p].story === next.id);
  const chapter = (order: number) => (order ? t('campaign.chapter', { n: order }) : t('campaign.prologue'));
  const gold = companyGold(c);
  const dug = place.deed && here && !deedReady(w);
  const trip = way.length ? tripOf(w, way) : null;
  const board = questHere(c);

  const deed = place.deed && here && (
    <Deed
      icon={place.deed.id === 'forage' ? 'bag' : place.deed.id === 'pray' ? 'candle' : 'search'}
      label={t(`vale.deed.${place.deed.id}`)}
      note={
        dug
          ? place.deed.days
            ? t('vale.deed.wait', { n: place.deed.days - (w.day - w.deeds[w.at]!) })
            : t('vale.deed.over')
          : place.deed.id === 'forage'
            ? t('vale.deed.forage.desc', { n: VALE.forage })
            : place.deed.id === 'pray'
              ? t('vale.deed.pray.desc', { name: t('blessing.calm'), rule: blessingRule('calm') })
              : t('vale.deed.dig.desc')
      }
      disabled={dug || walking}
      onClick={() => change(doDeed(c), t(`vale.done.${place.deed!.id}`, { n: VALE.dig }), place.deed!.id === 'dig' ? 'gold' : 'select')}
    />
  );

  const doings: ReactNode = here ? (
    <>
      {board && !place.village && <Deed main icon="swords" label={t('vale.quest')} disabled={walking} onClick={() => props.onPlay(board)} />}
      {place.village && (
        <>
          <Deed main icon="speech" label={t('vale.visit')} disabled={walking} onClick={() => props.onPlay(board!)} />
          <Deed icon="candle" label={t('vale.inn')} note={t('vale.inn.desc')} cost={VALE.inn} disabled={walking || canSleep(c) !== null} onClick={() => change(sleepAtInn(c), t('vale.done.inn'))} />
          <Deed icon="bag" label={t('vale.buyFood')} note={w.food >= VALE.maxFood ? t('vale.foodFull') : undefined} cost={VALE.foodCost} disabled={walking || canBuyFood(c) !== null} onClick={() => change(buyFood(c), t('vale.food', { n: w.food + 1, max: VALE.maxFood }), 'buy')} />
        </>
      )}
      {deed}
      {!place.village && <Deed icon="flame" label={t('vale.rest')} note={t('vale.rest.desc')} disabled={walking} onClick={() => change(makeCamp(c), t('vale.done.rest'))} />}
    </>
  ) : (
    <Deed main icon="boots" label={walking ? t('vale.walking') : t('vale.go')} note={trip ? undefined : t('vale.noRoad')} disabled={walking || !trip} onClick={() => void setOut()} />
  );

  const owed = promises(w.facts);
  const promised = (
    <section>
      <h3 className="f-kicker mb-1 !text-[0.62rem]">{t('vale.promises')}</h3>
      {owed.length ? (
        <ul className="flex flex-col gap-1">
          {owed.map((x) => {
            const to = x.due ? VALE.start : PLACE_IDS.find((p) => PLACES[p].quest === x.quest)!;
            return (
              <li key={x.quest}>
                <button className="f-choice flex min-h-11 w-full items-center gap-2.5 px-2 py-1 text-left" onClick={() => pick(to)}>
                  <TraderPortrait id={x.folk} size={34} />
                  <span className="min-w-0 flex-1 text-[0.86rem] leading-tight">
                    <span className="block font-bold text-[#f0dcb4]">{t(`quest.vale.${x.quest}.title`)}</span>
                    <span className={`block text-[0.78rem] ${x.due ? 'text-[#ffcf7a]' : 'text-[#a8977a]'}`}>{t(x.due ? 'vale.promise.pay' : 'vale.promise.open', { folk: t(`folk.${x.folk}.name`) })}</span>
                  </span>
                  <Icon name={x.due ? 'coin' : 'forward'} size={15} className="shrink-0 text-[#d9a35a]" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-[0.86rem] text-[#a8977a] italic">{t('vale.promise.none')}</p>
      )}
    </section>
  );

  const story = (
    <section>
      <h3 className="f-kicker mb-1 !text-[0.62rem]">{t('vale.story')}</h3>
      {next && nextAt ? (
        <button className="f-choice flex min-h-11 w-full items-center gap-2.5 px-3 py-1 text-left" onClick={() => pick(nextAt)}>
          <Icon name="flame" size={18} className="shrink-0 text-[#ff9a4a]" />
          <span className="min-w-0 flex-1 text-[0.86rem] leading-tight">
            <span className="block font-bold text-[#f0dcb4]">{questT(next.id, 'title')}</span>
            <span className="block text-[0.78rem] text-[#a8977a]">
              {chapter(next.order)} · {t(`place.${nextAt}.name`)}
            </span>
          </span>
          <Icon name="forward" size={15} className="shrink-0 text-[#d9a35a]" />
        </button>
      ) : (
        <p className="text-[0.86rem] text-[#a8977a] italic">{t('vale.story.over')}</p>
      )}
    </section>
  );

  const chip = 'f-plate flex min-h-10 items-center gap-1.5 px-3 text-[0.86rem] text-[#eadbbf]';
  const status = (
    <ul className="pointer-events-auto flex flex-wrap gap-1.5">
      <li className={chip} title={t('vale.riskWhy')}>
        <Icon name={WATCH_ICON[w.watch]} size={15} className={isNight(w) ? 'text-[#a9c4e0]' : 'text-[#ffb35c]'} />
        <span>
          {t('vale.day', { n: w.day })} · {t(`vale.watch.${w.watch}`)}
        </span>
      </li>
      <li className={`${chip} ${w.food === 0 ? '!text-[#ff9c86]' : ''}`} title={t('vale.food', { n: w.food, max: VALE.maxFood })} aria-label={t('vale.food', { n: w.food, max: VALE.maxFood })}>
        <Icon name="bag" size={15} className="text-[#d9a35a]" />
        <span className="f-num">{w.food}</span>
      </li>
      <li className={chip} title={t('vale.gold')} aria-label={`${t('vale.gold')}: ${gold}`}>
        <Icon name="coin" size={14} className="text-[#e8c27a]" />
        <span className="f-num">{gold}</span>
      </li>
      {c.blessing && (
        <li className={`${chip} ${c.blessing === 'omen' ? '!text-[#ff9c86]' : '!text-[#ffe2ac]'}`} title={blessingRule(c.blessing)}>
          <Icon name="candle" size={15} />
          {t(`blessing.${c.blessing}`)}
        </li>
      )}
    </ul>
  );

  return (
    <div className="forge-ui relative h-full w-full overflow-hidden bg-ink">
      <canvas ref={canvas} className="absolute inset-0 h-full w-full cursor-grab touch-none active:cursor-grabbing" role="img" aria-label={t('vale.map')} />
      {failed && <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_40%_40%,#3a3a1c_0%,#0b0a09_75%)]" />}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(8,6,5,0.6)_100%)]" />

      {/* the places by name */}
      <ul className={failed ? 'relative z-10 flex flex-wrap gap-1.5 px-4 pt-28' : 'pointer-events-none absolute inset-0'}>
        {w.seen.map((p) => {
          const q = PLACES[p].quest;
          const done = wonAt(p);
          const due = PLACES[p].village && owed.some((x) => x.due);
          const wanted = p === nextAt || (q && !done && w.facts.includes(`take:${q}`));
          return (
            <li
              key={p}
              ref={(el) => {
                if (el) labels.current.set(p, el);
                else labels.current.delete(p);
              }}
              className={failed ? '' : `absolute top-0 left-0 will-change-transform ${p === sel ? 'z-10' : ''}`}
            >
              <button
                className={`f-plate pointer-events-auto flex min-h-8 items-center gap-1.5 px-2.5 text-[0.78rem] whitespace-nowrap ${p === sel ? '!text-[#ffe2ac] ring-1 ring-[#ffb35c]' : 'text-[#d9c8a4]'}`}
                aria-pressed={p === sel}
                onClick={() => pick(p)}
              >
                {done ? <Icon name="check" size={12} className="text-[#d9a35a]" /> : due ? <Icon name="coin" size={12} className="text-[#ffcf7a]" /> : wanted ? <Icon name="flame" size={12} className="text-[#ff9a4a]" /> : null}
                {t(`place.${p}.name`)}
              </button>
            </li>
          );
        })}
      </ul>

      <div className="f-wash-b pointer-events-none absolute inset-x-0 top-0 h-28 rotate-180" />
      <div className={`pointer-events-none absolute top-0 left-0 z-20 flex flex-col gap-2 pl-4 ${tall ? 'right-0 pr-4' : ''}`}>
        <ScreenHeader kicker={short ? undefined : t('vale.kicker')} title={t('vale.title')} onBack={walking ? undefined : props.onBack} />
        {status}
        {note && (
          <p className="f-plate anim-rise w-fit max-w-[26rem] px-4 py-2 text-[0.92rem] text-[#eadbbf]" role="status">
            {note}
          </p>
        )}
      </div>

      <div
        ref={panel}
        className={`pointer-events-none absolute right-0 bottom-0 z-20 flex flex-col gap-2 ${tall ? 'left-0 max-h-[52%] px-2' : `top-0 justify-end pr-4 ${short ? 'w-[min(340px,42%)]' : 'w-[min(400px,36%)]'}`}`}
        style={{ paddingBottom: 'calc(var(--safe-bottom) + 10px)', paddingTop: tall ? 0 : 'calc(var(--safe-top) + 12px)' }}
      >
        <div className={`pointer-events-auto flex justify-end gap-2 ${tall ? 'pr-1' : ''}`}>
          <button className="f-btn" onClick={props.onCamp} disabled={walking}>
            <Icon name="swords" size={17} />
            {t('vale.toCamp')}
          </button>
          <button className="f-btn f-btn-icon" onClick={props.onHelp} aria-label={t('menu.help')}>
            <Icon name="book" size={20} />
          </button>
          <button className="f-btn f-btn-icon" onClick={props.onSettings} aria-label={t('menu.settings')}>
            <Icon name="cog" size={20} />
          </button>
        </div>
        {!tall && <div className="flex-1" />}
        <article key={sel} className="f-panel anim-rise pointer-events-auto flex min-h-0 flex-col [--fw:20px]">
          <div className={`scroll-y flex min-h-0 flex-col gap-3 px-7 ${short ? 'pt-6 pb-5' : 'pt-7 pb-6'}`}>
            <div>
              <p className="f-kicker !text-[0.62rem]">{here ? t('vale.here') : trip ? t('vale.trip', { n: trip.watches, when: t(`vale.when.${trip.arrival}`) }) : ' '}</p>
              <h2 className="f-title text-[1.45rem] leading-tight">{t(`place.${sel}.name`)}</h2>
            </div>
            <p className="text-[0.96rem] leading-relaxed text-[#e3d3b4]">{t(`place.${sel}.${won ? 'after' : 'text'}`)}</p>
            {quest && (
              <p className="text-[0.92rem] leading-snug text-[#e3d3b4]">
                <span className="f-kicker mr-2 !text-[0.62rem] !text-[#ff9a4a]">{t('objective.label')}</span>
                {questT(quest.id, 'goal')}
                <span className="mt-1 flex flex-wrap items-center gap-x-4 text-[#e8c27a]">
                  <span>{place.story ? `${chapter(quest.order)} · ${questT(quest.id, 'title')}` : t('vale.level', { n: quest.order })}</span>
                  <span className="f-num flex items-center gap-1.5">
                    <Icon name="coin" size={13} />
                    {t('campaign.reward', { n: paidReward(quest.reward, c.difficulty) })}
                  </span>
                </span>
              </p>
            )}
            {trip && (
              <p className={`flex items-center gap-1.5 text-[0.9rem] ${trip.risk > 0.35 ? 'text-[#ff9c86]' : trip.risk > 0.15 ? 'text-[#ffcf8a]' : 'text-[#b8c98a]'}`} title={t('vale.riskWhy')}>
                <Icon name="eye" size={15} /> {t('vale.risk', { n: Math.round(trip.risk * 100) })}
              </p>
            )}
            <div className="flex flex-col gap-1.5">{doings}</div>
            {here && place.story !== next?.id && story}
            {here && promised}
          </div>
        </article>
      </div>

      {props.away ? (
        <Modal title={t('vale.away')} onClose={props.onBack}>
          <p className="mb-4 text-[1rem] text-[#e3d3b4]">{t('vale.away.desc', { quest: questT(props.away.questId, 'title'), round: props.away.round })}</p>
          <div className="flex flex-col gap-2">
            <button className="f-btn f-btn-ember h-13" onClick={props.onResume} data-autofocus>
              {t('vale.away.on')}
            </button>
            <button className="f-btn h-12" onClick={props.onDrop}>
              {t('vale.away.drop')}
            </button>
          </div>
        </Modal>
      ) : (
        w.ambush &&
        !walking && (
          <Modal title={t('vale.ambush')} kicker={questT(w.ambush.quest, 'title')}>
            <p className="mb-2 text-[1rem] text-[#e3d3b4]">{questT(w.ambush.quest, 'brief')}</p>
            <p className="mb-4 text-[0.95rem] text-[#cdbb98]">{t('vale.ambush.desc')}</p>
            <div className="flex flex-col gap-2">
              <button className="f-btn f-btn-ember h-13" onClick={() => props.onPlay(w.ambush!.quest)} data-autofocus>
                <Icon name="swords" size={18} />
                {t('vale.fight')}
              </button>
              <button
                className="f-btn h-12"
                onClick={() => {
                  setSel(w.at);
                  change(flee(c), t('vale.done.fled'), 'click');
                }}
              >
                <Icon name="boots" size={16} />
                {t('vale.flee')}
              </button>
            </div>
          </Modal>
        )
      )}
    </div>
  );
}
