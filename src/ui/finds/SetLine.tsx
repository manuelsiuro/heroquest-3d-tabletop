// The set a find belongs to, on its card: how many pieces the company has, who has them, and what they do together.
import type { FindId } from '../../content/finds/finds';
import type { Powers } from '../../content/finds/powers';
import { setRule, type SetId } from '../../content/finds/sets';
import { setPieces } from '../../content/finds/sum';
import { ownsFind } from '../../engine/finds/carry';
import type { PartyHero } from '../../engine/types';
import { t } from '../../i18n';
import { powerLines } from '../findText';
import { Icon } from '../forge/icons';
import { Fold } from './Fold';

/** Who wears a piece, or else has it. */
function holder(party: readonly PartyHero[], id: FindId): string {
  const wearer = party.find((h) => Object.values(h.finds.worn).includes(id));
  const h = wearer ?? party.find((o) => ownsFind(o, id));
  return h ? t(wearer ? 'set.worn' : 'set.carried', { hero: t(`hero.${h.cls}.name`) }) : t('set.missing');
}

/** What the set does with two pieces and with three; ticked when it does it for one of the company now. */
export function SetBonuses({ set, party }: { set: SetId; party: readonly PartyHero[] }) {
  const { two, three, shared } = setRule(set);
  const most = Math.max(0, ...party.map((h) => (setPieces(h, set).some((id) => Object.values(h.finds.worn).includes(id)) ? setPieces(h, set).length : 0)));
  const steps: Array<[number, Powers]> = three ? [[2, two], [3, three]] : [[2, two]];
  return (
    <>
      {steps.map(([n, powers]) => (
        <p key={n} className={most >= n ? 'text-[#9bd6a4]' : ''}>
          <b className={most >= n ? '' : 'text-[#ffcf7a]'}>{t('set.with', { n })}</b> {powerLines(powers).join(' ')}
          {most >= n && (
            <span className="ml-1 whitespace-nowrap">
              <Icon name="check" size={12} className="inline" /> {t('set.active')}
            </span>
          )}
        </p>
      ))}
      <p className="text-[0.74rem] text-[#a8977a]">{t(shared ? 'set.shared' : 'set.own')}</p>
    </>
  );
}

export function SetLine({ set, party }: { set: SetId; party: readonly PartyHero[] }) {
  const { pieces } = setRule(set);
  const has = pieces.filter((id) => party.some((h) => ownsFind(h, id))).length;
  return (
    <Fold
      icon="rings"
      head={
        <>
          {t(`set.${set}.name`)} <b className="f-num whitespace-nowrap text-[#ffcf7a]">{t('set.count', { n: has, of: pieces.length })}</b>
        </>
      }
    >
      <ul>
        {pieces.map((id) => (
          <li key={id}>
            <b className="text-[#f0dcb4]">{t(`item.${id}.name`)}</b> · {holder(party, id)}
          </li>
        ))}
      </ul>
      <SetBonuses set={set} party={party} />
    </Fold>
  );
}
