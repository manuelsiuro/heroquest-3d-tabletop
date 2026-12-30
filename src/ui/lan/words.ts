// What the table's news and questions are called.

import { regionIn } from '../../content/world/regions';
import { wayKey } from '../../content/world/regions/keys';
import type { CampAction } from '../../engine/camp/actions';
import type { Campaign } from '../../engine/campaign';
import { worldOf } from '../../engine/journey';
import type { Shown } from '../../table/protocol';
import { chapterNow, companyOf } from '../../table/plays';
import { COMPANION } from '../../table/seats';
import type { News, Order, PackNote, PlayerId } from '../../table/types';
import { t } from '../../i18n';
import { said } from '../scenario/words';
import { questT } from '../text';
import { deedWords } from '../vale/Doing';

export const nameOf = (room: Shown, id: PlayerId | null | undefined): string => (id === COMPANION ? t('lan.companions') : (room.players.find((p) => p.id === id)?.name ?? ''));

/** An order as an answer to the company's question. */
export function orderWords(o: Order, room: Shown, packs: readonly PackNote[]): string {
  const c = companyOf(room);
  switch (o.o) {
    case 'setOut':
      return t('lan.do.setOut', { quest: questT(o.quest, 'title') });
    case 'journey':
      return t('lan.do.journey', { place: t(`place.${o.to}.name`) });
    case 'act':
      return o.a.a === 'depart' ? t('lan.do.depart') : t('lan.do.travel', { hero: t(`hero.${o.hero}.name`) });
    case 'abandon':
      return t('lan.do.abandon');
    case 'again':
      return t('lan.do.again');
    case 'daily':
      return t('lan.do.setOut', { quest: t('daily.title') });
    case 'tale':
      return t('lan.do.setOut', { quest: said(packs.find((p) => p.id === o.pack)?.title) });
    case 'chapter':
      return t('lan.do.setOut', { quest: said(room.pack?.chapters[chapterNow(room)]?.i18n.title) });
    case 'turn':
      return o.to === 'land' ? t('lan.table.toStory') : t('lan.do.setOut', { quest: said(room.pack?.title) });
    case 'camp':
      return c ? campWords(o.a, c) : '';
    default:
      return '';
  }
}

function campWords(a: CampAction, c: Campaign): string {
  switch (a.t) {
    case 'road':
      return a.choice ? t(`road.${c.road}.${a.choice}`) : t('lan.do.leave');
    case 'settle':
      return a.choice ? t(`meet.${worldOf(c).meeting?.id}.${a.choice}`) : t('lan.do.leave');
    case 'ledger':
      return t(wayKey(regionIn(c), a.way));
    case 'difficulty':
      return t('lan.do.difficulty', { what: t(`difficulty.${a.to}`) });
    case 'layDown':
      return t('lan.do.layDown', { what: t(`oath.${a.id}`) });
    case 'bless':
      return t('lan.do.bless', { what: t(`blessing.${a.id}`) });
    case 'order':
      return t('lan.do.order', { what: t(`item.${a.id}.name`) });
    case 'flee':
    case 'rest':
    case 'sleep':
    case 'deed':
    case 'build':
      return t(`lan.do.${a.t}`);
    default:
      return '';
  }
}

const TOLD: ReadonlySet<CampAction['t']> = new Set(['flee', 'rest', 'sleep', 'meal', 'build', 'bless', 'order', 'difficulty', 'layDown']);

/** What there is to say in a word about something that happened; null: nothing, or the screens show it. `everybody`: the company had to agree to it first, so who asked has not been told yet either. */
export function newsWords(news: News, was: Shown, now: Shown, you: PlayerId | null, everybody: boolean, packs: readonly PackNote[]): string | null {
  switch (news.n) {
    case 'join':
    case 'came':
    case 'left': {
      const key = { join: 'lan.told.joined', came: 'lan.told.came', left: 'lan.told.left' }[news.n];
      // (somebody who has not sat down yet: it may be them)
      return !you || news.id === you ? null : t(key, { name: nameOf(now, news.id) });
    }
    case 'lead':
      return t('lan.told.lead', { name: nameOf(now, now.leader) });
    case 'cover':
      return t('lan.told.cover', { name: nameOf(now, news.id) });
    case 'abandoned':
      return t('lan.told.abandoned');
    case 'chosen':
      if (news.failed) return t('lan.vote.failed');
      // (alone in having asked for it, whoever did knows)
      return news.option ? t('lan.vote.passed', { what: orderWords(news.option, was, packs) }) : t('lan.vote.refused');
    case 'camp':
      if (news.by === you && !everybody) return null;
      if (news.a.t === 'deed') return deedWords(worldOf(was.campaign!).at, news.gains as Parameters<typeof deedWords>[1]);
      return TOLD.has(news.a.t) ? t(`lan.told.${news.a.t}`) : null;
    default:
      return null;
  }
}
