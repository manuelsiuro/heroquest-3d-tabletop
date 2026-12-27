// How a bond grows and what its ranks give (content/bonds.ts), on the campfire's page and in the Help.
import { BOND, BOND_DEEDS, BOND_RANKS, type BondDeed } from '../../content/bonds';
import { t } from '../../i18n';
import { Icon, type IconName } from '../forge/icons';

const DEED_ICON: Record<BondDeed, IconName> = { raise: 'hand', aid: 'heart', beside: 'swords' };

/** What each rank gives, and what brings two heroes closer: with the numbers of the rules. */
export function BondRules() {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <section className="f-socket p-3">
        <h3 className="f-title mb-1 text-[0.95rem]">{t('bond.how')}</h3>
        <ul className="flex flex-col gap-1.5">
          {BOND_DEEDS.map((d) => (
            <li key={d} className="flex gap-2 text-[0.86rem] leading-snug text-[#cdbb98]">
              <Icon name={DEED_ICON[d]} size={14} className="mt-0.5 shrink-0 text-[#e8c27a]" />
              <span className="min-w-0 flex-1">{t(`bond.how.${d}`, { foes: BOND.besideFoes })}</span>
              <span className="f-num shrink-0 text-[#e8c27a]">+{BOND.points[d]}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[0.84rem] leading-snug text-[#a8977a]">{t('bond.how.rule', { n: BOND.again })}</p>
      </section>
      <section className="f-socket p-3">
        <h3 className="f-title mb-1 text-[0.95rem]">{t('bond.perks')}</h3>
        <ul className="flex flex-col gap-1.5">
          {BOND_RANKS.map((r) => (
            <li key={r} className="text-[0.86rem] leading-snug text-[#cdbb98]">
              <b className="text-[#f0dcb4]">
                {r}. {t(`bond.rank.${r}`)}
              </b>{' '}
              {t(`bond.perk.${r}`, { n: r === BOND.raiseRank ? BOND.raiseBody : BOND.ease, from: BOND.easeFrom })}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
