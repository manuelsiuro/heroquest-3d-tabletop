// The oaths on screen: each with its rule and what it pays, sworn on setting out or read at the camp.
import type { ReactNode } from 'react';
import { DRUMS_REACH, OATHS, oathFoes, oathLuck, oathPay, type OathId } from '../../content/reckoning';
import { MUTATOR_DEFS } from '../../content/difficulty';
import { t } from '../../i18n';
import { Icon, type IconName } from '../forge/icons';

const OATH_ICON: Record<OathId, IconName> = { lamp: 'candle', water: 'droplet', worthy: 'swords', bare: 'crown', scars: 'heart', cup: 'flask', stone: 'lock', drums: 'speech' };

const OATH_N: Partial<Record<OathId, number>> = { lamp: MUTATOR_DEFS.darker_vaults.visionRange, water: MUTATOR_DEFS.rising_tide.tideEvery, drums: DRUMS_REACH };

const percent = (share: number) => Math.round(share * 100);

/** What these oaths bring together. */
export const oathSum = (oaths: readonly OathId[]): string => (oaths.length ? t('oath.sum', { n: oaths.length, pay: percent(oathPay(oaths)), luck: percent(oathLuck(oaths)), foes: percent(oathFoes(oaths)) }) : t('oath.none'));

/** One oath: its name, its rule and its pay; `children`: what may be done about it. */
export function OathWords({ id, children }: { id: OathId; children?: ReactNode }) {
  const { pay, luck, foes } = OATHS[id];
  return (
    <span className="flex w-full items-start gap-2.5">
      <Icon name={OATH_ICON[id]} size={20} className="mt-0.5 shrink-0 text-[#d9a35a]" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-display text-[0.92rem] leading-tight font-bold text-[#f0dcb4]">{t(`oath.${id}`)}</span>
        <span className="text-[0.86rem] leading-snug font-normal tracking-normal text-[#cdbb98]">{t(`oath.${id}.desc`, { n: OATH_N[id] ?? 0 })}</span>
        <span className="text-[0.8rem] leading-snug font-normal tracking-normal text-[#e8c27a]">{t('oath.pays', { pay: percent(pay), luck: percent(luck), foes: percent(foes) })}</span>
      </span>
      {children}
    </span>
  );
}
