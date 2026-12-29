// The saved companies in words, and where a new one goes: never over another unless the player says so.
import type { RegionId } from '../content/world/region';
import { chaptersOf, REGION_LIST } from '../content/world/regions';
import type { Campaign } from '../engine/campaign';
import type { SaveSlotSummary } from '../game/saves';
import { t } from '../i18n';
import { landName } from './lands';
import { reckoningName } from './text';

export const occupied = (s: SaveSlotSummary): boolean => Boolean(s.campaign ?? s.quest);

/** Where a new company goes by itself: the slot in use if nobody is in it, else the first free one; null: every slot is taken. */
export const freeSlot = (slots: readonly SaveSlotSummary[], active: number): number | null =>
  (slots.find((s) => s.slot === active && !occupied(s)) ?? slots.find((s) => !occupied(s)))?.slot ?? null;

/** The land to show first to somebody who begins a campaign: the first that no company of theirs is in. */
export const landToTry = (slots: readonly SaveSlotSummary[]): RegionId =>
  REGION_LIST.find((r) => !slots.some((s) => s.campaign && (s.campaign.region ?? 'vale') === r.id))?.id ?? 'vale';

/** How far a company is: "3/8 chapters", and which Reckoning it is in. */
export const progressOf = (c: Campaign): string =>
  [...(c.cycle ? [reckoningName(c.cycle)] : []), t('slots.progress', { done: c.completed.length, total: chaptersOf(c).length })].join(' · ');

/** What a slot holds. */
export const slotWords = ({ campaign }: SaveSlotSummary): string => (campaign ? `${landName(campaign.region ?? 'vale')} · ${progressOf(campaign)}` : t('slots.empty'));
