// A land: Harrow Vale or another, as a map on the table (render/vale), the company walking its roads, and what
// there is to do where it stands. Rules: engine/vale.ts and engine/journey.ts.
import { useEffect, useMemo, useRef, useState } from 'react';
import { pairOfTalk, type FireId } from '../../content/fireside';
import type { FindId } from '../../content/finds/finds';
import { questById } from '../../content/quests';
import { MEETINGS } from '../../content/world/meetings';
import { PLACES, type PlaceId } from '../../content/world/places';
import { regionIn } from '../../content/world/regions';
import type { CampAction } from '../../engine/camp/actions';
import type { CampDo, CampResult } from '../../engine/camp/step';
import type { Campaign } from '../../engine/campaign';
import { talksWaiting } from '../../engine/fireside';
import { boardId, questHere, returnBoard, worldOf } from '../../engine/journey';
import { logbookOf } from '../../engine/logbook';
import type { GameState, HeroClass } from '../../engine/types';
import { tripOf, wayTo, wonAt } from '../../engine/vale';
import { audio } from '../../game/audio';
import { useSettings } from '../../game/settings';
import { useVoice } from '../../game/voice';
import { landKey, t, useLang } from '../../i18n';
import { FireTalk } from '../camp/FireTalk';
import { inFieldOrDialog, useTransient, useViewport, useWindowKeys } from '../components/hooks';
import { Icon } from '../forge/icons';
import { FindArt } from '../forge/itemArt';
import { Waiting } from '../forge/parts';
import { ScreenHeader } from '../forge/screen';
import { deedsDone, landName } from '../lands';
import { LogButton, type LogOpener } from '../log/LogButton';
import { useShort } from '../stage/menuStage';
import { pairName } from '../text';
import { Company } from '../vale/Company';
import { Ambush, Away, Hint } from '../vale/dialogs';
import { doingsAt, type Told } from '../vale/doings';
import { ERRAND_LOOK } from '../vale/Errands';
import { whyGo } from '../vale/guide';
import { Meeting } from '../vale/Meeting';
import { placeMarks } from '../vale/placeMarks';
import { PlaceNames, type NamesHandle } from '../vale/PlaceNames';
import { PlaceSheet } from '../vale/PlaceSheet';
import { Status } from '../vale/Status';
import { mapSky } from '../vale/today';
import { useJourney, type Followed } from '../vale/useJourney';
import type { LandMap, UseLandMap } from '../vale/landMap';

const ARROWS: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export function ValeScreen(props: {
  /** What the land is drawn with (Vale3d.tsx: its 3D map). */
  drawn: UseLandMap;
  campaign: Campaign;
  /** A quest left half way (any quest of the campaign): the vale waits for it. */
  away: GameState | null;
  /** The place to look at first (none: where the company stands); another object asks again. */
  look: { to?: PlaceId };
  log: LogOpener;
  act: CampDo;
  /** At a table of several: the company's moves come from there. */
  follow?: Followed;
  onPlay(questId: string): void;
  onResume(): void;
  onDrop(): void;
  /** To the traders of the village where the company stands. */
  onMarket(): void;
  /** The levels left choices to make: they are in the company's bags. */
  waiting: boolean;
  /** Whose bags the company's window opens on. */
  first?: HeroClass;
  onBack(): void;
  onHelp(): void;
  onSettings(): void;
}) {
  useLang();
  const settings = useSettings();
  const c = props.campaign;
  const w = useMemo(() => worldOf(c), [c]);
  const { id: land } = regionIn(c);
  const [sel, setSel] = useState<PlaceId>(w.ambush?.to ?? w.meeting?.to ?? props.look.to ?? w.at);
  const [note, setNote] = useTransient<{ words: string; find?: FindId }>(5200);
  const [company, setCompany] = useState(false);
  /** The talk of two heroes the night has left awake: offered until the company moves on. */
  const [awake, setAwake] = useState<{ id: FireId; open?: true } | null>(null);
  const tall = useViewport((vw, vh) => vw / Math.max(1, vh) < 0.9);
  const short = useShort();

  const canvas = useRef<HTMLCanvasElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const map = useRef<LandMap | null>(null);
  const names = useRef<NamesHandle>(null);
  const top = useRef<HTMLDivElement>(null);
  const mainButton = useRef<HTMLButtonElement>(null);
  const { walking, met, setOut, answer, meetingOver } = useJourney(c, map, { act: props.act, follow: props.follow, onHungry: () => setNote({ words: t('vale.hungry') }) });
  /** The company as the map shows it, and whom it has met. */
  const seen = met ? worldOf(met.before) : w;
  const meeting = walking ? undefined : seen.meeting;
  const pick = (p: PlaceId) => {
    if (walking || w.ambush || meeting) return;
    if (p !== sel) audio.play('page');
    setSel(p);
    map.current?.focus(p);
  };

  // ---------------------------------------------------------------- the map
  const { drawn: useMap } = props;
  const { failed, lay, measure } = useMap(map, { region: land, canvas, top, panel, names, settings, tall, platesOver: short && !meeting, onPick: pick });
  const done = useMemo(() => [...seen.facts, ...deedsDone(seen)], [seen]);
  const way = useMemo(() => (sel === w.at || w.ambush || w.meeting ? [] : wayTo(w, sel)), [w, sel]);
  useEffect(() => {
    lay();
    map.current?.show({
      at: seen.at, seen: seen.seen, watch: seen.watch, weather: mapSky(seen), facts: done, way: walking || met ? [] : way,
      barred: seen.ambush?.to ?? (seen.meeting && !MEETINGS[seen.meeting.id].at ? seen.meeting.to : undefined),
      met: meeting && { who: MEETINGS[meeting.id].who, size: MEETINGS[meeting.id].size },
    });
    // `lay` reads the layout as it is
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, met, way, walking, tall, short, settings.quality]);
  // sent here to look at a place: the map opens on it
  useEffect(() => {
    if (sel !== w.at && !w.ambush && !w.meeting) map.current?.focus(sel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.quality]);

  // asked from the logbook, with the map up already
  const asked = useRef(props.look);
  useEffect(() => {
    if (asked.current === props.look) return;
    asked.current = props.look;
    if (props.look.to) pick(props.look.to);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.look]);

  // ---------------------------------------------------------------- doing things
  const change = <A extends CampAction>(a: A, tell: (r: CampResult<A['t']>) => Told): Campaign => {
    const r = props.act(a);
    if (r.campaign === c) return c;
    const { words, sound = 'select', find } = tell(r);
    audio.play(sound);
    const hungry = r.campaign.blessing === 'omen' && c.blessing !== 'omen';
    setNote({ words: hungry ? `${words} ${t('vale.hungry')}` : words, find });
    return r.campaign;
  };

  const sleep = (a: CampAction, words: string) => {
    const [id] = talksWaiting(change(a, () => ({ words })));
    setAwake(id ? { id } : null);
  };
  const moveOn = () => {
    setAwake(null);
    void setOut(way);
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
  const trip = way.length ? tripOf(w, way, c.started) : null;
  const { story, aside, leads } = useMemo(() => logbookOf(c), [c]);
  const why = story && whyGo(story, leads);
  const talks = talksWaiting(c).length;
  const board = here ? questHere(c) ?? again : null;
  const doings = doingsAt(c, sel, { here, walking, trip, again, board, onward: story && why && story.at !== sel ? { at: story.at, why } : null }, { look: pick, setOut: moveOn, play: props.onPlay, trade: props.onMarket, change, sleep });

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

  return (
    <div className="forge-ui relative h-full w-full overflow-hidden bg-ink">
      <canvas ref={canvas} className="absolute inset-0 h-full w-full cursor-grab touch-none active:cursor-grabbing" role="img" aria-label={t('vale.map')} />
      {failed && <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_40%_40%,#3a3a1c_0%,#0b0a09_75%)]" />}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(8,6,5,0.6)_100%)]" />

      <div className={meeting ? 'invisible' : ''}>
        <PlaceNames marks={placeMarks(c, sel)} sel={sel} list={failed} onPick={pick} measure={measure} handle={names} />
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
          title={land === 'vale' && (PLACES[w.at].story || PLACES[w.at].varnhold) ? t('vale.region.varnhold') : landName(land)}
          onBack={walking ? undefined : props.onBack}
        />
        <Status campaign={c} brief={tall} />
        {/* the next chapter always; beside it, a promise or thanks nearer by (on a narrow phone the sheet lists those) */}
        {!w.ambush && !meeting && [story, tall && story ? null : aside].map((e) => e && (
          <button key={e.kind} className="f-plate pointer-events-auto flex min-h-11 max-w-[30rem] items-center gap-2 px-3 py-1 text-left text-[0.86rem] leading-tight text-[#ffe2ac]" onClick={() => pick(e.at)} disabled={walking}>
            <Icon name={ERRAND_LOOK[e.kind].icon} size={15} className={`shrink-0 ${ERRAND_LOOK[e.kind].tint}`} />
            <span className="min-w-0">
              {t(`vale.next.${e.kind}`, { place: t(`place.${e.at}.name`) })}
              {/* (where the company stands, the sheet's button says why) */}
              {e === story && !here && !tall && !short && <span className="mt-0.5 line-clamp-2 text-[0.8rem] text-[#d9c8a4]">{why}</span>}
            </span>
          </button>
        ))}
        {note && (
          <p className="f-plate anim-rise flex w-fit max-w-[26rem] items-center gap-3 px-4 py-2 text-[0.92rem] text-[#eadbbf]" role="status">
            {note.find && <FindArt id={note.find} size={40} />}
            <span>{note.words}</span>
          </p>
        )}
        {awake && !w.ambush && !meeting && (
          <button className="f-plate anim-rise pointer-events-auto flex min-h-11 items-center gap-2 px-3 text-left text-[0.88rem] leading-tight text-[#ffe2ac]" onClick={() => setAwake({ ...awake, open: true })}>
            <Icon name="flame" size={17} className="shrink-0 text-[#ff9a4a]" />
            <span>
              {t('fire.awake', { pair: pairName(pairOfTalk(awake.id)) })} <b className="underline underline-offset-2">{t('fire.listen')}</b>
            </span>
          </button>
        )}
      </div>

      <div
        ref={panel}
        className={`pointer-events-none absolute right-0 bottom-0 z-20 flex flex-col gap-2 ${tall ? `left-0 px-2 ${meeting ? 'max-h-[64%]' : 'max-h-[52%]'}` : `top-0 justify-end pr-4 ${short ? (meeting ? 'w-[min(26rem,52%)]' : 'w-[min(24rem,47%)]') : 'w-[min(25rem,36%)]'}`}`}
        style={{ paddingBottom: 'calc(var(--safe-bottom) + 10px)', paddingTop: tall ? 0 : 'calc(var(--safe-top) + 12px)' }}
      >
        <div className={`justify-end gap-2 ${meeting ? 'hidden' : 'pointer-events-auto flex'} ${tall ? 'pr-1' : ''}`}>
          <button className={`f-btn relative ${props.waiting ? 'f-btn-ember' : ''}`} onClick={() => setCompany(true)} disabled={walking || props.away !== null}>
            <Icon name={props.waiting ? 'crown' : 'shield'} size={17} />
            {t('vale.company')}
            {props.waiting && <span className="sr-only">, {t('rise.waits')}</span>}
            {talks > 0 && <span className="sr-only">, {t('fire.waits', { n: talks })}</span>}
            <Waiting n={talks} />
          </button>
          <LogButton {...props.log} disabled={walking} />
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
            onDone={meetingOver}
          />
        ) : (
          <PlaceSheet
            key={sel}
            campaign={c}
            leads={leads}
            sel={sel}
            here={here}
            walking={walking}
            short={short}
            quest={quest}
            again={again !== null}
            words={words}
            trip={trip}
            doings={doings}
            button={mainButton}
            onPick={pick}
          />
        )}
      </div>

      {awake?.open && <FireTalk campaign={c} id={awake.id} act={props.act} onClose={() => setAwake(null)} />}
      {company && (
        <Company
          first={props.first}
          campaign={c}
          act={props.act}
          onClose={() => setCompany(false)}
        />
      )}
      {!w.told && !props.away && !w.ambush && !w.meeting && !met && !c.road && settings.coach && <Hint land={land} onClose={() => props.act({ t: 'told' })} />}
      {props.away ? (
        <Away quest={props.away} onBack={props.onBack} onResume={props.onResume} onDrop={props.onDrop} />
      ) : (
        w.ambush &&
        !walking && (
          <Ambush
            quest={w.ambush.quest}
            onFight={() => props.onPlay(w.ambush!.quest)}
            onFlee={() => {
              setSel(w.at);
              map.current?.focus(w.at);
              change({ t: 'flee' }, () => ({ words: t(landKey('vale.done.fled', land)), sound: 'click' }));
            }}
          />
        )
      )}
    </div>
  );
}
