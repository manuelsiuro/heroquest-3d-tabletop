// What there is to do at a place of the vale, the thing to do first at the head.
import type { FindId } from '../../content/finds/finds';
import { PLACES, VALE, type PlaceId } from '../../content/world/places';
import { companyGold, type Campaign } from '../../engine/campaign';
import { bedOf, build, buyFood, campMeals, canBuyFood, cannotDo, canSleep, deedDone, makeCamp, sleepAtInn, workHere, worldOf } from '../../engine/journey';
import { deedOpen, deedReady, type Trip } from '../../engine/vale';
import { voice } from '../../game/voice';
import { t } from '../../i18n';
import { DEED_ICON, deedNote, deedWords, type DoingProps } from './Doing';
import { newsIn } from './guide';

export function doingsAt(
  c: Campaign,
  sel: PlaceId,
  o: {
    /** The company stands there. */
    here: boolean;
    walking: boolean;
    /** The way there. */
    trip: Trip | null;
    /** The quest that brings the company back to a place won, and the one to play here. */
    again: string | null;
    board: string | null;
    /** Where the next chapter lies and why go there, if it is somewhere else. */
    onward: { at: PlaceId; why: string } | null;
  },
  act: {
    look(p: PlaceId): void;
    setOut(): void;
    play(questId: string): void;
    trade(): void;
    /** The campaign moves on, with a word and a sound for it. */
    change(next: Campaign, words: string, sound?: string, find?: FindId): void;
    /** The same, after a night's sleep. */
    sleep(next: Campaign, words: string): void;
  }
): DoingProps[] {
  const { here, walking, trip, again, board, onward } = o;
  const w = worldOf(c);
  const gold = companyGold(c);
  const { deed, village } = PLACES[sel];
  const doings: DoingProps[] = [];

  const doDeed = () => {
    const done = deedDone(c);
    if (!done) return;
    const g = done.gains[0];
    act.change(done.campaign, deedWords(w.at, done.gains), g.t === 'gold' ? 'gold' : 'select', g.t === 'find' ? g.id : undefined);
  };
  const haveBuilt = (id: string) => {
    act.change(build(c), t(`vale.built.${id}`), 'gold');
    voice.say(`vale.built.${id}`);
  };

  if (!here) doings.push({ icon: 'boots', label: walking ? t('vale.walking') : t('vale.go'), note: walking || trip || w.ambush || w.meeting ? undefined : t('vale.noRoad'), disabled: !trip || walking, onClick: () => act.setOut() });
  else {
    if (village) {
      const meal = canBuyFood(c);
      const bed = bedOf(c);
      const roof = `${village.bed}${bed.wakes ? '.built' : ''}`;
      doings.push(
        { icon: 'speech', label: t('vale.visit', { place: t(`place.${sel}.name`) }), onClick: () => act.play(board!) },
        { icon: 'coin', label: t('vale.traders'), note: t('vale.traders.desc'), onClick: act.trade },
        { icon: 'bag', label: t('vale.buyFood'), note: meal === 'vale.foodFull' ? t(meal) : undefined, cost: village.meal, disabled: meal !== null, onClick: () => act.change(buyFood(c), t('vale.food', { n: w.food + 1, max: VALE.maxFood }), 'buy') },
        { icon: 'candle', label: t(`vale.${roof}`), note: t(`vale.${roof}.desc`), cost: bed.cost, disabled: canSleep(c) !== null, onClick: () => act.sleep(sleepAtInn(c), t(`vale.done.${roof}`)) },
      );
      const work = workHere(c);
      if (work) doings.push({ icon: 'shield', label: t(`vale.work.${work.id}`), note: t(`vale.work.${work.id}.desc`), cost: work.cost, disabled: gold < work.cost, onClick: () => haveBuilt(work.id) });
    } else if (board) doings.push({ icon: 'swords', label: t(again ? 'vale.again' : 'vale.quest'), onClick: () => act.play(board) });
    if (deed && deedOpen(w)) {
      const why = deedReady(w) ? cannotDo(c) : null;
      const note = why && why !== 'shop.tooPoor' ? t(why) : deedNote(c, sel, deed);
      // one that is ready is what one came for; one that must wait comes after the rest
      const it = { icon: DEED_ICON[deed.gives[0]], label: t(`vale.deed.${deed.id}`), note, cost: deed.cost, disabled: !deedReady(w) || why !== null, onClick: doDeed };
      if (it.disabled) doings.push(it);
      else doings.splice(board ? 1 : 0, 0, it);
    }
    if (!village) {
      const rest = { icon: 'flame' as const, label: t('vale.rest'), note: w.food < campMeals(c) ? t('vale.camp.hungry') : campMeals(c) > 1 ? t('vale.camp.cold', { n: campMeals(c) }) : t('vale.rest.desc'), onClick: () => act.sleep(makeCamp(c), t('vale.done.rest')) };
      if (doings[0]?.disabled) doings.unshift(rest);
      else doings.push(rest);
    }
    // what one came here for goes first: a board not won yet, somebody with something to say; then the story
    const fresh = village ? newsIn(c, sel) : board !== null && !again;
    if (onward) doings.splice(fresh ? 1 : 0, 0, { icon: 'flame', label: t('vale.onward', { place: t(`place.${onward.at}.name`) }), note: onward.why, onClick: () => act.look(onward.at) });
  }
  return doings;
}
