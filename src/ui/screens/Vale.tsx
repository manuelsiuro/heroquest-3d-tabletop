// Harrow Vale: the land as a map on the table (render/vale), the company walking its roads, and what
// there is to do where it stands. Rules: engine/vale.ts and engine/journey.ts.
import { useEffect, useMemo, useRef, useState } from 'react';
import { paidReward } from '../../content/difficulty';
import type { FindId } from '../../content/finds/finds';
import type { RoadChoice } from '../../content/road';
import { questById } from '../../content/quests';
import { MEETINGS } from '../../content/world/meetings';
import { weatherOf } from '../../content/world/weather';
import { PLACES, VALE, type PlaceId } from '../../content/world/places';
import { companyGold, type Campaign } from '../../engine/campaign';
import { bedOf, boardId, build, buyFood, canBuyFood, cannotDo, canSleep, deedDone, errands, explained, flee, makeCamp, nextErrand, questHere, returnBoard, sleepAtInn, walkTo, workHere, worldOf } from '../../engine/journey';
import { settle } from '../../engine/meeting';
import type { GameState } from '../../engine/types';
import { daysToReturn, deedOpen, deedReady, isNight, tripOf, wayTo, wonAt } from '../../engine/vale';
import { audio } from '../../game/audio';
import { useSettings } from '../../game/settings';
import { useVoice, voice } from '../../game/voice';
import { t, useLang } from '../../i18n';
import { createValeMap, type ValeMap } from '../../render/vale/valeMap';
import { blessingRule } from '../camp/Road';
import { inFieldOrDialog, useTransient, useViewport, useWindowKeys } from '../components/hooks';
import { Modal } from '../components/Modal';
import { Icon, type IconName } from '../forge/icons';
import { FindArt } from '../forge/itemArt';
import { ScreenHeader } from '../forge/screen';
import { useShort } from '../stage/menuStage';
import { questT } from '../text';
import { Company } from '../vale/Company';
import { DEED_ICON, deedNote, deedWords, Doing } from '../vale/Doing';
import { chapterName, ERRAND_LOOK, Errands } from '../vale/Errands';
import { Meeting, type Outcome } from '../vale/Meeting';
import type { Box } from '../vale/names';
import { PlaceNames, type NamesHandle, type PlaceMark } from '../vale/PlaceNames';
import { TripCost } from '../vale/TripCost';

const WATCH_ICON: readonly IconName[] = ['flame', 'flame', 'candle', 'eye'];
const ARROWS: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export function ValeScreen(props: {
  campaign: Campaign;
  /** A quest left half way (any quest of the campaign): the vale waits for it. */
  away: GameState | null;
  /** The place to look at first (none: where the company stands). */
  to?: PlaceId;
  onCampaign(c: Campaign): void;
  onPlay(questId: string): void;
  onResume(): void;
  onDrop(): void;
  /** To the traders of the village where the company stands. */
  onMarket(): void;
  /** Opens the talent choice, while one waits. */
  onTalents?(): void;
  onBack(): void;
  onHelp(): void;
  onSettings(): void;
}) {
  useLang();
  const settings = useSettings();
  const c = props.campaign;
  const w = useMemo(() => worldOf(c), [c]);
  const [sel, setSel] = useState<PlaceId>(w.ambush?.to ?? w.meeting?.to ?? props.to ?? w.at);
  /** What came of a meeting, still on screen: the campaign has moved on already, the company on the map has not. */
  const [met, setMet] = useState<{ before: Campaign; done: Outcome } | null>(null);
  /** The rest of the way, for after a meeting on it. */
  const onward = useRef<PlaceId[]>([]);
  const [walking, setWalking] = useState(false);
  const [failed, setFailed] = useState(false);
  const [note, setNote] = useTransient<{ words: string; find?: FindId }>(5200);
  const [company, setCompany] = useState(false);
  const tall = useViewport((vw, vh) => vw / Math.max(1, vh) < 0.9);
  const short = useShort();

  const canvas = useRef<HTMLCanvasElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const map = useRef<ValeMap | null>(null);
  const names = useRef<NamesHandle>(null);
  const top = useRef<HTMLDivElement>(null);
  const mainButton = useRef<HTMLButtonElement>(null);
  const alive = useRef(true);
  /** The company as the map shows it, and whom it has met. */
  const seen = met ? worldOf(met.before) : w;
  const meeting = walking ? undefined : seen.meeting;
  const pick = (p: PlaceId) => {
    if (walking || w.ambush || meeting) return;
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
        auto: quality === 'auto',
        reducedMotion,
        onPick: (p) => pickRef.current(p),
        onLabel: (p, x, y) => names.current?.at(p, x, y),
      });
      setFailed(false);
      if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__vale = map.current;
    } catch (e) {
      console.warn('vale map', e);
      setFailed(true);
    }
    const ro = new ResizeObserver(() => {
      map.current?.resize();
      layRef.current();
      names.current?.fit();
    });
    ro.observe(canvas.current);
    if (panel.current) ro.observe(panel.current);
    if (top.current) ro.observe(top.current);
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
  // under a dialog, whichever screen opened it, the map need not be drawn again and again
  useEffect(() => {
    const look = () => map.current?.rest(document.querySelector('[aria-modal=true]') !== null);
    const seen = new MutationObserver(look);
    seen.observe(document.body, { childList: true, subtree: true });
    look();
    return () => seen.disconnect();
  }, [quality]);
  const lay = () => {
    const el = panel.current;
    // (on a phone, below the plates at the top too: they reach nearly half way down)
    // (beside a sheet on a short one, nothing is above whoever is met)
    if (el) map.current?.inset(tall ? 0 : el.offsetWidth, (tall ? el.offsetHeight : 0) - (tall || (short && !meeting) ? 90 : 0));
  };
  const layRef = useRef(lay);
  layRef.current = lay;

  /** What the names of the places must keep clear of. */
  const measure = (): { free: Box; over: Box[] } => {
    const all = canvas.current!.getBoundingClientRect();
    const [tools, article] = [panel.current!.firstElementChild!, panel.current!.lastElementChild!.getBoundingClientRect()];
    const over = [...top.current!.children, ...tools.children].map((el) => el.getBoundingClientRect()).filter((b) => b.width);
    const free = { x: 0, y: 0, w: tall ? all.width : article.x - all.x, h: tall ? article.y - all.y : all.height };
    return { free, over: over.map((b) => ({ x: b.x - all.x, y: b.y - all.y, w: b.width, h: b.height })) };
  };

  const way = useMemo(() => (sel === w.at || w.ambush || w.meeting ? [] : wayTo(w, sel)), [w, sel]);
  useEffect(() => {
    lay();
    map.current?.show({
      at: seen.at, seen: seen.seen, watch: seen.watch, weather: weatherOf(seen.day), facts: seen.facts, way: walking || met ? [] : way,
      barred: seen.ambush?.to ?? (seen.meeting && !MEETINGS[seen.meeting.id].at ? seen.meeting.to : undefined),
      met: meeting && { who: MEETINGS[meeting.id].who, size: MEETINGS[meeting.id].size },
    });
    // `lay` reads the layout as it is
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, met, way, walking, tall, short, quality]);
  // sent here to look at a place: the map opens on it
  useEffect(() => {
    if (sel !== w.at && !w.ambush && !w.meeting) map.current?.focus(sel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quality]);

  // ---------------------------------------------------------------- doing things
  const change = (next: Campaign, words: string, sound = 'select', find?: FindId) => {
    audio.play(sound);
    props.onCampaign(next);
    const hungry = next.blessing === 'omen' && c.blessing !== 'omen';
    setNote({ words: hungry ? `${words} ${t('vale.hungry')}` : words, find });
  };
  const setOut = async (along: readonly PlaceId[] = way, from: Campaign = c) => {
    if (!along.length) return;
    audio.play('select');
    setWalking(true);
    let now = from;
    for (const [i, p] of along.entries()) {
      const next = walkTo(now, p);
      const { ambush, meeting: stranger } = worldOf(next);
      const barred = Boolean(ambush ?? (stranger && !MEETINGS[stranger.id].at));
      await map.current?.walk(worldOf(now).at, p, barred ? 'half' : 'all');
      if (!alive.current) return;
      if (next.blessing === 'omen' && now.blessing !== 'omen') setNote({ words: t('vale.hungry') });
      now = next;
      props.onCampaign(now);
      if (ambush || stranger) {
        onward.current = along.slice(i + 1);
        audio.play(ambush ? 'error' : 'page');
        break;
      }
    }
    setWalking(false);
  };
  const answer = (choice: RoadChoice | null) => {
    const r = settle(c, choice);
    if (choice && !r.ok && !r.gains.length && r.campaign === c) return;
    props.onCampaign(r.campaign);
    if (choice) {
      audio.play(!r.ok ? 'trap_pit' : r.gains.some((g) => g.t === 'gold') ? 'coins' : r.gains.some((g) => g.t === 'blessing') ? 'ward' : 'chest');
      map.current?.greet(r.ok);
      setMet({ before: c, done: { choice, ok: r.ok, gains: r.gains } });
      if (r.campaign.blessing === 'omen' && !r.gains.some((g) => g.t === 'blessing') && c.blessing !== 'omen') setNote({ words: t('vale.hungry') });
    } else void goOn(c, r.campaign);
  };
  /** The meeting is over: the rest of the road it was on, and of the way beyond. */
  const goOn = async (before: Campaign, now: Campaign) => {
    const { at, meeting: was } = worldOf(before);
    setWalking(true);
    setMet(null);
    if (was && at !== was.to) await map.current?.walk(at, was.to, 'rest');
    if (!alive.current) return;
    setWalking(false);
    const rest = onward.current;
    onward.current = [];
    // (someone else may wait at the place itself)
    if (!worldOf(now).meeting) await setOut(rest, now);
  };

  const doDeed = () => {
    const done = deedDone(c);
    if (!done) return;
    const g = done.gains[0];
    change(done.campaign, deedWords(w.at, done.gains), g.t === 'gold' ? 'gold' : 'select', g.t === 'find' ? g.id : undefined);
  };

  const haveBuilt = (id: string) => {
    change(build(c), t(`vale.built.${id}`), 'gold');
    voice.say(`vale.built.${id}`);
  };

  // ---------------------------------------------------------------- the panel
  // (on the road the campaign may be there already: the company on the map is not, nor can anything be done)
  const here = !walking && sel === w.at;
  const place = PLACES[sel];
  const won = wonAt(w, sel);
  const again = returnBoard(c, sel);
  const words = again ? `vale.again.${sel}` : `place.${sel}.${won ? 'after' : 'text'}`;
  // (whoever is met here speaks first)
  useVoice(meeting ? null : words, { once: true });
  const quest = again ? questById(again) : won ? null : place.story ? questById(place.story) : place.quest ? questById(boardId(c, place.quest)) : null;
  const gold = companyGold(c);
  const trip = way.length ? tripOf(w, way, c.started) : null;
  const owed = errands(c);
  const next = nextErrand(c);
  const board = here ? questHere(c) ?? again : null;
  const { deed, village } = place;
  const quiet = daysToReturn(w, sel);

  /** What can be done here, the thing to do first at the head. */
  const doings: Array<Omit<Parameters<typeof Doing>[0], 'main' | 'button'>> = [];
  if (!here) doings.push({ icon: 'boots', label: walking ? t('vale.walking') : t('vale.go'), note: walking || trip || w.ambush || w.meeting ? undefined : t('vale.noRoad'), disabled: !trip || walking, onClick: () => void setOut() });
  else {
    if (village) {
      const meal = canBuyFood(c);
      const bed = bedOf(c);
      const roof = `${village.bed}${bed.wakes ? '.built' : ''}`;
      doings.push(
        { icon: 'speech', label: t('vale.visit', { place: t(`place.${sel}.name`) }), onClick: () => props.onPlay(board!) },
        { icon: 'coin', label: t('vale.traders'), note: t('vale.traders.desc'), onClick: props.onMarket },
        { icon: 'bag', label: t('vale.buyFood'), note: meal === 'vale.foodFull' ? t(meal) : undefined, cost: village.meal, disabled: meal !== null, onClick: () => change(buyFood(c), t('vale.food', { n: w.food + 1, max: VALE.maxFood }), 'buy') },
        { icon: 'candle', label: t(`vale.${roof}`), note: t(`vale.${roof}.desc`), cost: bed.cost, disabled: canSleep(c) !== null, onClick: () => change(sleepAtInn(c), t(`vale.done.${roof}`)) },
      );
      const work = workHere(c);
      if (work) doings.push({ icon: 'shield', label: t(`vale.work.${work.id}`), note: t(`vale.work.${work.id}.desc`), cost: work.cost, disabled: gold < work.cost, onClick: () => haveBuilt(work.id) });
    } else if (board) doings.push({ icon: 'swords', label: t(again ? 'vale.again' : 'vale.quest'), onClick: () => props.onPlay(board) });
    if (deed && deedOpen(w)) {
      const why = deedReady(w) ? cannotDo(c) : null;
      const note = why && why !== 'shop.tooPoor' ? t(why) : deedNote(c, sel, deed);
      // one that is ready is what one came for; one that must wait comes after the rest
      const it = { icon: DEED_ICON[deed.gives[0]], label: t(`vale.deed.${deed.id}`), note, cost: deed.cost, disabled: !deedReady(w) || why !== null, onClick: doDeed };
      if (it.disabled) doings.push(it);
      else doings.splice(board ? 1 : 0, 0, it);
    }
    if (!village) {
      const rest = { icon: 'flame' as const, label: t('vale.rest'), note: t('vale.rest.desc'), onClick: () => change(makeCamp(c), t('vale.done.rest')) };
      if (doings[0]?.disabled) doings.unshift(rest);
      else doings.push(rest);
    }
  }
  const [main, ...others] = doings;

  const marks: PlaceMark[] = w.seen.map((p) => {
    const errand = owed.find((e) => e.at === p && !e.later);
    const done = wonAt(w, p);
    const toWin = !done && Boolean(PLACES[p].story ?? PLACES[p].quest);
    const sign: Pick<PlaceMark, 'icon' | 'tint'> = errand
      ? ERRAND_LOOK[errand.kind]
      : returnBoard(c, p)
        ? { icon: 'swords', tint: 'text-[#d9a35a]' }
        : done
          ? { icon: 'check', tint: 'text-[#d9a35a]' }
          : { icon: PLACES[p].village ? 'door' : toWin ? 'swords' : 'search' };
    return { id: p, ...sign, rank: p === sel ? 0 : p === w.at ? 1 : errand ? 2 : PLACES[p].village ? 3 : toWin ? 4 : done ? 6 : 5 };
  });

  useWindowKeys((e) => {
    if (inFieldOrDialog(e) || document.querySelector('[role=dialog]') || walking || meeting) return;
    const arrow = ARROWS[e.key];
    if (arrow) {
      const to = names.current?.toward(sel, ...arrow);
      e.preventDefault();
      // Enter is for the place now chosen, not for the button used last
      (document.activeElement as HTMLElement | null)?.blur();
      if (to) pick(to);
    } else if (e.key === 'Enter') {
      const button = (e.target as Element).closest?.<HTMLElement>('button');
      if (button && button.dataset.place !== sel) return;
      e.preventDefault();
      mainButton.current?.click();
    } else if (e.key === 'Escape') {
      if (here) props.onBack();
      else pick(w.at);
    }
  });

  const chip = 'f-plate flex min-h-11 items-center gap-1.5 px-3 text-[0.86rem] text-[#eadbbf]';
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
        <li className={`${chip} ${c.blessing === 'omen' ? '!text-[#ff9c86]' : '!text-[#ffe2ac]'}`} title={`${t(`blessing.${c.blessing}`)}: ${blessingRule(c.blessing)}`} aria-label={t(`blessing.${c.blessing}`)}>
          <Icon name="candle" size={15} />
          {/* on a narrow phone the pointer below needs the room */}
          {!tall && t(`blessing.${c.blessing}`)}
        </li>
      )}
      {w.day < (w.scouted ?? 0) && (
        <li className={`${chip} text-[#b8c98a]`} title={t('vale.scouted')} aria-label={t('vale.scouted')}>
          <Icon name="search" size={15} />
        </li>
      )}
    </ul>
  );

  return (
    <div className="forge-ui relative h-full w-full overflow-hidden bg-ink">
      <canvas ref={canvas} className="absolute inset-0 h-full w-full cursor-grab touch-none active:cursor-grabbing" role="img" aria-label={t('vale.map')} />
      {failed && <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_40%_40%,#3a3a1c_0%,#0b0a09_75%)]" />}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(8,6,5,0.6)_100%)]" />

      <div className={meeting ? 'invisible' : ''}>
        <PlaceNames marks={marks} sel={sel} list={failed} onPick={pick} measure={measure} handle={names} />
      </div>

      <div className="f-wash-b pointer-events-none absolute inset-x-0 top-0 h-28 rotate-180" />
      <div
        ref={top}
        className={`pointer-events-none absolute top-0 left-0 z-20 flex flex-col items-start gap-2 pl-4 ${tall ? 'right-0 pr-4' : ''}`}
        style={tall ? undefined : { maxWidth: short ? '56%' : '60%' }}
      >
        {/* the region where the company stands */}
        <ScreenHeader
          kicker={short ? undefined : t('vale.kicker')}
          title={t(PLACES[w.at].story || PLACES[w.at].varnhold ? 'vale.region.varnhold' : 'vale.title')}
          onBack={walking ? undefined : props.onBack}
        />
        {status}
        {next && !w.ambush && !meeting && (
          <button className="f-plate pointer-events-auto flex min-h-11 items-center gap-2 px-3 text-left text-[0.86rem] leading-tight text-[#ffe2ac]" onClick={() => pick(next.at)} disabled={walking}>
            <Icon name={ERRAND_LOOK[next.kind].icon} size={15} className={`shrink-0 ${ERRAND_LOOK[next.kind].tint}`} />
            {t(`vale.next.${next.kind}`, { place: t(`place.${next.at}.name`) })}
          </button>
        )}
        {note && (
          <p className="f-plate anim-rise flex w-fit max-w-[26rem] items-center gap-3 px-4 py-2 text-[0.92rem] text-[#eadbbf]" role="status">
            {note.find && <FindArt id={note.find} size={40} />}
            <span>{note.words}</span>
          </p>
        )}
      </div>

      <div
        ref={panel}
        className={`pointer-events-none absolute right-0 bottom-0 z-20 flex flex-col gap-2 ${tall ? `left-0 px-2 ${meeting ? 'max-h-[64%]' : 'max-h-[52%]'}` : `top-0 justify-end pr-4 ${short ? (meeting ? 'w-[min(26rem,52%)]' : 'w-[min(24rem,47%)]') : 'w-[min(25rem,36%)]'}`}`}
        style={{ paddingBottom: 'calc(var(--safe-bottom) + 10px)', paddingTop: tall ? 0 : 'calc(var(--safe-top) + 12px)' }}
      >
        <div className={`justify-end gap-2 ${meeting ? 'hidden' : 'pointer-events-auto flex'} ${tall ? 'pr-1' : ''}`}>
          <button className={`f-btn ${props.onTalents ? 'f-btn-ember' : ''}`} onClick={() => setCompany(true)} disabled={walking || props.away !== null}>
            <Icon name={props.onTalents ? 'crown' : 'shield'} size={17} />
            {t('vale.company')}
          </button>
          <button className="f-btn f-btn-icon" onClick={props.onHelp} aria-label={t('menu.help')}>
            <Icon name="book" size={20} />
          </button>
          <button className="f-btn f-btn-icon" onClick={props.onSettings} aria-label={t('menu.settings')}>
            <Icon name="cog" size={20} />
          </button>
        </div>
        {!tall && <div className="flex-1" />}
        {meeting ? (
          <Meeting
            key={meeting.id}
            className={tall ? 'max-h-[62dvh]' : ''}
            campaign={met?.before ?? c}
            id={meeting.id}
            done={met?.done ?? null}
            onPick={answer}
            onDone={() => met && void goOn(met.before, c)}
          />
        ) : (
        <article key={sel} className="f-panel anim-rise pointer-events-auto flex min-h-0 flex-col [--fw:20px]">
          <div className={`scroll-y flex min-h-0 flex-col ${short ? 'gap-1.5 px-5 pt-4 pb-1' : 'gap-3 px-7 pt-7 pb-2'}`}>
            <div>
              <p className="f-kicker !text-[0.66rem]">{here ? t('vale.here') : trip ? t('vale.trip', { when: t(`vale.when.${trip.arrival}`) }) : ' '}</p>
              <h2 className={`f-title leading-tight ${short ? 'text-[1.2rem]' : 'text-[1.45rem]'}`}>{t(`place.${sel}.name`)}</h2>
            </div>
            <p className={`text-[#e3d3b4] ${short ? 'text-[0.86rem] leading-snug' : 'text-[0.96rem] leading-relaxed'}`}>{t(words)}</p>
            {quest && (
              <p className="text-[0.92rem] leading-snug text-[#e3d3b4]">
                <span className="f-kicker mr-2 !text-[0.66rem] !text-[#ff9a4a]">{t('objective.label')}</span>
                {questT(quest.id, 'goal')}
                <span className="mt-1 flex flex-wrap items-center gap-x-4 text-[#e8c27a]">
                  <span>{place.story ? `${chapterName(quest.order)} · ${questT(quest.id, 'title')}` : again ? t('vale.again.desc', { n: quest.order }) : t('vale.level', { n: quest.order })}</span>
                  <span className="f-num flex items-center gap-1.5">
                    <Icon name="coin" size={13} />
                    {t('campaign.reward', { n: paidReward(quest.reward, c.difficulty) })}
                  </span>
                </span>
              </p>
            )}
            {!here && deed && deedOpen(w, sel) && (
              <p className="flex items-start gap-2 text-[0.88rem] leading-snug text-[#cdbb98]">
                <Icon name={DEED_ICON[deed.gives[0]]} size={15} className="mt-0.5 shrink-0 text-[#d9a35a]" />
                <span>
                  <b className="text-[#f0dcb4]">{t(`vale.deed.${deed.id}`)}</b> · {deedNote(c, sel, deed)}
                </span>
              </p>
            )}
            {Boolean(quiet) && <p className="text-[0.86rem] text-[#a8977a] italic">{t('vale.again.wait', { n: quiet! })}</p>}
            {others.length > 0 && (
              <div className="flex flex-col gap-1.5">
                {others.map((d) => (
                  <Doing key={d.label} {...d} disabled={d.disabled || walking} />
                ))}
              </div>
            )}
            {here && <Errands all={owed} at={w.at} onPick={pick} />}
          </div>
          {/* the thing to do first is always in sight */}
          <div className={`flex shrink-0 flex-col gap-1.5 pt-1.5 ${short ? 'px-4 pb-3.5' : 'px-6 pb-5'}`}>
            {trip && <TripCost trip={trip} food={w.food} brief={short} />}
            <Doing main button={mainButton} {...main} disabled={main.disabled || walking} />
          </div>
        </article>
        )}
      </div>

      {company && (
        <Company
          campaign={c}
          onChange={props.onCampaign}
          onClose={() => setCompany(false)}
          onTalents={
            props.onTalents &&
            (() => {
              setCompany(false);
              props.onTalents!();
            })
          }
        />
      )}
      {!w.told && !props.away && !w.ambush && !w.meeting && !met && !c.road && settings.coach && (
        <Modal title={t('vale.hint.title')} onClose={() => props.onCampaign(explained(c))}>
          <ul className="mb-4 flex flex-col gap-3 text-[1rem] leading-snug text-[#e3d3b4]">
            {(['search', 'bag', 'flame'] as const).map((icon, i) => (
              <li key={icon} className="flex items-start gap-3">
                <Icon name={icon} size={20} className="mt-0.5 shrink-0 text-[#ff9a4a]" />
                {t(`vale.hint.${i + 1}`)}
              </li>
            ))}
          </ul>
          <button className="f-btn f-btn-ember h-13 w-full" onClick={() => props.onCampaign(explained(c))} data-autofocus>
            {t('vale.hint.ok')}
          </button>
        </Modal>
      )}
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
          <Modal
            title={t('vale.ambush')}
            kicker={questT(w.ambush.quest, 'title')}
            footer={
              // both ways out are always in sight, on a phone on its side too
              <>
                <button
                  className="f-btn min-h-12 flex-1 max-[480px]:basis-full max-[480px]:order-2"
                  onClick={() => {
                    setSel(w.at);
                    map.current?.focus(w.at);
                    change(flee(c), t('vale.done.fled'), 'click');
                  }}
                >
                  <Icon name="boots" size={16} />
                  {t('vale.flee')}
                </button>
                <button className="f-btn f-btn-ember min-h-12 flex-1 max-[480px]:basis-full" onClick={() => props.onPlay(w.ambush!.quest)} data-autofocus>
                  <Icon name="swords" size={18} />
                  {t('vale.fight')}
                </button>
              </>
            }
          >
            <p className="mb-2 text-[1rem] text-[#e3d3b4]">{questT(w.ambush.quest, 'brief')}</p>
            <p className="text-[0.95rem] text-[#cdbb98]">{t('vale.ambush.desc')}</p>
          </Modal>
        )
      )}
    </div>
  );
}
