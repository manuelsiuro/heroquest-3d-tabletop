// What a step shows and says while it plays, over the board: the dice in words, the banner, the event
// card, a hero's word, the tide on the move, and the toasts.
import { useCallback, useMemo, useRef, useState, type RefObject } from 'react';
import type { EventCardId } from '../../../content/events';
import type { GameEvent, GameState } from '../../../engine/types';
import { audio } from '../../../game/audio';
import type { Settings } from '../../../game/settings';
import { voice } from '../../../game/voice';
import type { Pouch } from '../../../engine/pouch';
import { messageKey, phaseKey, t } from '../../../i18n';
import type { AnimHooks, DiceHighlight, DiceRequest } from '../../../render/animator';
import type { DiceTray } from '../../../render/dice3d';
import type { World } from '../../../render/scene/world';
import { barkMs, bossesInSight, createBarker, type Bark } from '../../barks';
import { useTransient } from '../../components/hooks';
import { trophyWords } from '../../orders/parts';
import type { BannerState } from '../../hud/Banner';
import type { EventCardState } from '../../hud/EventCard';

export function useFeedback(o: {
  world: RefObject<World | null>;
  tray: RefObject<DiceTray | null>;
  settings: RefObject<Settings>;
  busy: boolean;
  /** A quest taken up again: the bosses its heroes see have been spoken of. */
  resumed: GameState | null;
  /** The company's pouch as it set out: how near a trophy brings its goal. */
  pouch?: Pouch;
}) {
  const { world, tray, settings, pouch } = o;
  const [banner, setBanner] = useState<BannerState | null>(null);
  const bannerId = useRef(0);
  const [bark, setBark] = useTransient<Bark>((b) => barkMs(t(b.key)));
  const [barker] = useState(() => createBarker((b) => settings.current.voices && setBark(b), undefined, undefined, o.resumed ? bossesInSight(o.resumed) : []));
  /** A dungeon event card drawn or a room's surprise, shown a few seconds while the step plays on. */
  const [eventCard, setEventCard] = useTransient<EventCardState>(() => (settings.current.fast ? 2600 : 3800));
  /** What the company comes upon that it brought about, or a clue: after any event card, and long enough to be read. */
  const [echoCard, setEchoCard] = useTransient<EventCardState & { kind: 'echo' }>((c) => c.echoes.reduce((ms, id) => ms + t(`echo.${id}`).length * 45, 1500), eventCard !== null);
  const [toast, setToast] = useTransient<{ text: string; id: number }>((x) => Math.max(2600, x.text.length * 65));
  /** The last roll in words, kept until a while after the step has played. */
  const [diceCaption, setDiceCaption] = useTransient<string>(3500, o.busy);
  const lastRoll = useRef<Extract<GameEvent, { t: 'roll' }> | null>(null);
  /** The Ash Tide as a playing step has moved it so far (null: as the state has it). */
  const [liveDread, setLiveDread] = useState<number | null>(null);
  /** The foes' turn is playing (the state keeps the heroes' phase until the whole step has played). */
  const [foesTurn, setFoesTurn] = useState(false);

  const showToast = useCallback((text: string) => setToast({ text, id: Date.now() }), [setToast]);

  const hooks = useMemo(
    (): Omit<AnimHooks, 'event'> => ({
      sound: (n) => audio.play(n),
      dice: async (req: DiceRequest, hl?: DiceHighlight) => {
        const st = settings.current;
        const d6 = req.find((r) => r.kind === 'd6');
        setDiceCaption(null);
        await tray.current?.roll(req, { fast: st.fast, reducedMotion: st.reducedMotion, shapes: st.shapes });
        if (d6 && d6.kind === 'd6') {
          // the die and the hero's speed: the steps on their card are the sum
          const r = lastRoll.current;
          setDiceCaption(`${t('dice.move')} · ${r && r.die === d6.value && r.base ? `${r.die} + ${r.base} = ${r.total}` : d6.value}`);
        }
        if (hl) {
          tray.current?.highlight(hl.hits, 'hit');
          tray.current?.highlight(hl.blocks, 'block');
          // the engine's own damage (a critical adds to it; the developer tool's invulnerable heroes take none)
          const dmg = hl.damage ?? Math.max(0, hl.hits.length - hl.blocks.length);
          setDiceCaption(
            `${hl.crit ? `${t('fx.crit')} · ` : ''}${t('dice.hits', { n: hl.hits.length })} · ${t('dice.blocks', { n: hl.blocks.length })} → ${dmg ? t('dice.damage', { n: dmg }) : t('dice.noDamage')}`
          );
          await world.current?.wait(st.fast ? 0.25 : 0.5);
        }
      },
      banner: (text, tone, title) =>
        new Promise<void>((done) => {
          const st = settings.current;
          const read = title ? text.length * (st.fast ? 22 : 40) : 0;
          const dur = Math.max(read, st.reducedMotion ? 700 : st.fast ? 900 : 1400);
          const id = ++bannerId.current;
          setBanner({ text, title, tone, id, ms: dur });
          setTimeout(() => {
            // (a later banner may be up by now)
            setBanner((b) => (b?.id === id ? null : b));
            done();
          }, dur);
        }),
    }),
    [setDiceCaption, settings, tray, world]
  );

  /** Shows and says one event of a step that ends in `next`; `told`: the step's messages so far. */
  const tell = useCallback(
    (e: GameEvent, next: GameState, told: string[]) => {
      // a turn is over (the next hero is up, or the enemies' or heroes' phase begins):
      // the dice of the last roll leave the tray
      if (e.t === 'select' || e.t === 'phase') {
        tray.current?.fadeOut(settings.current.reducedMotion ? 0 : 450);
        setDiceCaption(null);
      }
      if (e.t === 'phase') setFoesTurn(e.phase === 'enemies');
      if (e.t === 'roll') lastRoll.current = e;
      if (e.t === 'dread') setLiveDread(e.value);
      // what a quest's trigger tells: read out, and on screen though the chronicle may be shut
      if (e.t === 'message') {
        const key = messageKey(e.key, next.questId);
        // (two at once: both stay on screen, and are read in turn)
        told.push(t(key));
        showToast(told.join(' '));
        if (told.length > 1) voice.then(key);
        else voice.say(key);
      }
      // a foe left a trophy: which, and how near it brings the goal
      if (e.t === 'loot' && e.left) {
        told.push(trophyWords(e.left, next, pouch));
        showToast(told.join(' '));
      }
      barker.hear(e, next);
      // an event card (a quiet one only makes a chronicle line) and a room's surprise
      if (e.t === 'dungeon' && e.card !== 'quiet') setEventCard({ id: Date.now(), kind: 'event', card: e.card as EventCardId });
      if (e.t === 'room') setEventCard({ id: Date.now(), kind: 'room', room: e.kind, hero: e.hero });
      if (e.t === 'echo') setEchoCard((c) => ({ id: Date.now(), kind: 'echo', echoes: [...(c?.echoes ?? []), e.id] }));
      // the warden fell: the place comes down (the top bar keeps a strip until everyone is out)
      if (e.t === 'collapse') void hooks.banner(t(messageKey('hud.collapse', next.questId)), 'danger');
      if (e.t === 'bossPhase') {
        audio.setBoss(2);
        voice.say(phaseKey(next.monsters.find((m) => m.id === e.id)?.name, 'misc.bossPhase'));
      }
    },
    [barker, hooks, setDiceCaption, setEchoCard, setEventCard, settings, showToast, tray, pouch]
  );
  /** The step has played: the state says the rest. */
  const settle = useCallback(() => {
    setLiveDread(null);
    setFoesTurn(false);
  }, []);

  return { banner, bark, eventCard: eventCard ?? echoCard, toast, diceCaption, liveDread, foesTurn, hooks, tell, settle, showToast, speak: barker.speak };
}
