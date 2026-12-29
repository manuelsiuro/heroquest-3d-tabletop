// Where the company goes next and why, and whether anybody in the villages still has something for it.
import { RELIC_IDS } from '../../content/finds/legends';
import { FOLK_HOME, FOLK_IDS } from '../../content/world/folk';
import { PLACES, type PlaceId } from '../../content/world/places';
import { TALKS } from '../../content/world/talks';
import type { Campaign } from '../../engine/campaign';
import { ownsFind } from '../../engine/finds/carry';
import { holds } from '../../engine/folk';
import { boardId, worldOf, type Errand } from '../../engine/journey';
import type { LeadLine } from '../../engine/logbook';
import { unheard } from '../../engine/talk';
import { questById } from '../../content/quests';
import { t } from '../../i18n';
import { questT } from '../text';

/** Why go there, in a line: the advice the company was given for it, else what is to be done. */
export function whyGo({ quest, at }: Errand, leads: readonly LeadLine[]): string {
  const open = leads.filter((l) => !l.struck);
  const lead = open.find((l) => l.id.endsWith(`.${quest}`)) ?? open.find((l) => l.at === at);
  return lead ? t(`lead.${lead.id}`) : questT(quest, 'goal');
}

/** Somebody in this village has thanks, work or news the company has not heard. */
export function newsIn(c: Campaign, village: PlaceId): boolean {
  const facts = [...worldOf(c).facts, ...RELIC_IDS.filter((id) => c.party.some((h) => ownsFind(h, id))).map((id) => `relic:${id}`)];
  const board = questById(boardId(c, village));
  return FOLK_IDS.some((id) => FOLK_HOME[id] === village && board.folk?.some((f) => f.id === id && holds(f.when, facts)) && unheard(TALKS[id], facts) !== null);
}

/** The same, in any village the company knows. */
export const newsAnywhere = (c: Campaign): boolean => worldOf(c).seen.some((p) => PLACES[p].village && newsIn(c, p));
