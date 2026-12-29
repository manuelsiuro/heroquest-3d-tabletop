// The company on the vale's roads: it walks from place to place on the map, stops for whoever it meets
// or for an ambush, then goes on.
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { RoadChoice } from '../../content/road';
import { MEETINGS } from '../../content/world/meetings';
import type { PlaceId } from '../../content/world/places';
import type { CampAction } from '../../engine/camp/actions';
import { campStep, type CampDo, type CampResult } from '../../engine/camp/step';
import type { Campaign } from '../../engine/campaign';
import { worldOf } from '../../engine/journey';
import { audio } from '../../game/audio';
import type { ValeMap } from '../../render/vale/valeMap';
import { gainSound } from '../camp/Road';
import type { Outcome } from './Meeting';

/** One thing a company of several players did, on its way to being shown. */
export interface CampTurn {
  /** null: nothing to show, the company is simply so. */
  a: CampAction | null;
  ok: boolean;
  gains: CampResult['gains'];
  was: Campaign;
  now: Campaign;
}

/** A company whose moves come from its table's host (src/table/): asked for there, shown here one after the other. */
export interface Followed {
  go(to: PlaceId): void;
  settle(choice: RoadChoice | null): void;
  next(): CampTurn | undefined;
  listen(told: () => void): () => void;
  /** The company as it is on the map from now on. */
  show(c: Campaign): void;
}

export function useJourney(c: Campaign, map: RefObject<ValeMap | null>, o: { follow?: Followed; act: CampDo; /** The food ran out on the way. */ onHungry(): void }) {
  const [walking, setWalking] = useState(false);
  /** What came of a meeting, still on screen: the campaign has moved on already, the company on the map has not. */
  const [met, setMet] = useState<{ before: Campaign; done: Outcome } | null>(null);
  /** The rest of the way, for after a meeting on it. */
  const onward = useRef<PlaceId[]>([]);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const latest = useRef(o);
  latest.current = o;
  /** The page of a meeting is being read: what to do once it is closed. */
  const read = useRef<(() => void) | null>(null);
  const { follow } = o;
  useEffect(() => {
    if (!follow) return;
    let showing = false;
    const show = async () => {
      if (showing) return;
      showing = true;
      for (let turn = follow.next(); turn && alive.current; turn = follow.next()) {
        const { a, was, now, ok, gains } = turn;
        const before = worldOf(was);
        const hungry = now.blessing === 'omen' && was.blessing !== 'omen';
        if (a?.t === 'walk') {
          const { ambush, meeting: stranger } = worldOf(now);
          setWalking(true);
          await map.current?.walk(before.at, a.to, ambush ?? (stranger && !MEETINGS[stranger.id].at) ? 'half' : 'all');
          if (ambush || stranger) audio.play(ambush ? 'error' : 'page');
        } else if (a?.t === 'settle' && before.meeting) {
          if (a.choice) {
            audio.play(gainSound({ ok, gains }));
            map.current?.greet(ok);
            setMet({ before: was, done: { choice: a.choice, ok, gains: gains as Outcome['gains'] } });
            follow.show(now);
            await new Promise<void>((done) => (read.current = done));
            if (!alive.current) return;
            setMet(null);
          }
          setWalking(true);
          if (before.at !== before.meeting.to) await map.current?.walk(before.at, before.meeting.to, 'rest');
        }
        if (!alive.current) return;
        if (hungry) latest.current.onHungry();
        follow.show(now);
        setWalking(false);
      }
      showing = false;
    };
    return follow.listen(() => void show());
  }, [follow, map]);

  /** Walks this way, a place after another. */
  const setOut = async (along: readonly PlaceId[], from: Campaign = c) => {
    if (!along.length) return;
    audio.play('select');
    if (follow) return follow.go(along[along.length - 1]);
    setWalking(true);
    let now = from;
    for (const [i, p] of along.entries()) {
      // (what comes of it is known at once: the map shows it before the campaign moves on)
      const go = { t: 'walk', to: p } as const;
      const next = campStep(now, go).campaign;
      const { ambush, meeting: stranger } = worldOf(next);
      const barred = Boolean(ambush ?? (stranger && !MEETINGS[stranger.id].at));
      await map.current?.walk(worldOf(now).at, p, barred ? 'half' : 'all');
      if (!alive.current) return;
      if (next.blessing === 'omen' && now.blessing !== 'omen') o.onHungry();
      now = o.act(go).campaign;
      if (ambush || stranger) {
        onward.current = along.slice(i + 1);
        audio.play(ambush ? 'error' : 'page');
        break;
      }
    }
    setWalking(false);
  };

  /** What the company says to whoever it met (null: it walks on). */
  const answer = (choice: RoadChoice | null) => {
    if (follow) return follow.settle(choice);
    const r = o.act({ t: 'settle', choice });
    if (r.campaign === c) return;
    if (choice) {
      audio.play(gainSound(r));
      map.current?.greet(r.ok);
      setMet({ before: c, done: { choice, ok: r.ok, gains: r.gains } });
      if (r.campaign.blessing === 'omen' && !r.gains.some((g) => g.t === 'blessing') && c.blessing !== 'omen') o.onHungry();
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

  /** What came of the meeting has been read. */
  const meetingOver = () => {
    if (follow) read.current?.();
    else if (met) void goOn(met.before, c);
  };

  return { walking, met, setOut, answer, meetingOver };
}
