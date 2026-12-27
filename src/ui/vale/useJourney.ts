// The company on the vale's roads: it walks from place to place on the map, stops for whoever it meets
// or for an ambush, then goes on.
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { RoadChoice } from '../../content/road';
import { MEETINGS } from '../../content/world/meetings';
import type { PlaceId } from '../../content/world/places';
import type { Campaign } from '../../engine/campaign';
import { walkTo, worldOf } from '../../engine/journey';
import { settle } from '../../engine/meeting';
import { audio } from '../../game/audio';
import type { ValeMap } from '../../render/vale/valeMap';
import { gainSound } from '../camp/Road';
import type { Outcome } from './Meeting';

export function useJourney(c: Campaign, map: RefObject<ValeMap | null>, o: { onCampaign(c: Campaign): void; /** The food ran out on the way. */ onHungry(): void }) {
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

  /** Walks this way, a place after another. */
  const setOut = async (along: readonly PlaceId[], from: Campaign = c) => {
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
      if (next.blessing === 'omen' && now.blessing !== 'omen') o.onHungry();
      now = next;
      o.onCampaign(now);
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
    const r = settle(c, choice);
    if (choice && !r.ok && !r.gains.length && r.campaign === c) return;
    o.onCampaign(r.campaign);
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
    if (met) void goOn(met.before, c);
  };

  return { walking, met, setOut, answer, meetingOver };
}
