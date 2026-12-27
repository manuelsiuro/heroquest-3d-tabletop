// The Collection's other two shelves: the sets, their missing pieces in outline, and the relics with their stories.
import type { FindId } from '../../../content/finds/finds';
import { RELIC_IDS, RELICS } from '../../../content/finds/legends';
import { SET_IDS, setRule } from '../../../content/finds/sets';
import { isAwake } from '../../../content/finds/sum';
import { deedDone } from '../../../engine/finds/deeds';
import type { PartyHero } from '../../../engine/types';
import { t } from '../../../i18n';
import { AwakeTag, Deed, Legend, wakesText } from '../../finds/Relic';
import { SetBonuses } from '../../finds/SetLine';
import { FindArt } from '../../forge/itemArt';
import { questT } from '../../text';

interface ShelfProps {
  /** Every find ever brought home. */
  found: ReadonlySet<FindId>;
  party: readonly PartyHero[];
}

const CARD = 'f-socket flex items-start gap-3 px-3 py-3';
const NAME = 'font-display text-[0.95rem] leading-tight font-bold text-[#f0dcb4]';

export function SetShelf({ found, party }: ShelfProps) {
  return (
    <ul className="scroll-y grid min-h-0 flex-1 content-start gap-2 pr-1 md:grid-cols-2">
      {SET_IDS.map((set) => {
        const { pieces } = setRule(set);
        const n = pieces.filter((id) => found.has(id)).length;
        return (
          <li key={set} className={`${CARD} flex-col`}>
            <h2 className={NAME}>
              {t(`set.${set}.name`)} <span className="f-num text-[#ffcf7a]">{t('set.count', { n, of: pieces.length })}</span>
            </h2>
            <ul className="flex flex-wrap gap-x-3 gap-y-2">
              {pieces.map((id) => (
                <li key={id} className="flex w-[5.6rem] flex-col items-center gap-1 text-center text-[0.74rem] leading-tight text-[#d6c4a1]">
                  <FindArt id={id} size={56} unknown={!found.has(id)} awake={party.some((h) => isAwake(h, id))} />
                  {t(`item.${id}.name`)}
                  {!found.has(id) && <span className="text-[#a8977a] italic">{t('journal.unknown')}</span>}
                </li>
              ))}
            </ul>
            <div className="flex flex-col gap-0.5 text-[0.82rem] leading-snug text-[#cdbb98]">
              <SetBonuses set={set} party={party} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function RelicShelf({ found, party }: ShelfProps) {
  return (
    <ul className="scroll-y grid min-h-0 flex-1 content-start gap-2 pr-1 md:grid-cols-2">
      {RELIC_IDS.map((id) => {
        const known = found.has(id);
        const awake = party.some((h) => isAwake(h, id));
        return (
          <li key={id} className={CARD}>
            <FindArt id={id} size={64} unknown={!known} awake={awake} />
            <div className="flex min-w-0 flex-1 flex-col items-start gap-1 text-[0.82rem] leading-snug text-[#cdbb98]">
              <h2 className={NAME}>{t(`item.${id}.name`)}</h2>
              {awake && <AwakeTag />}
              {known ? (
                <>
                  <Legend id={id} />
                  {!awake && <Deed id={id} done={deedDone(party, id)} />}
                  <p>
                    <b className="text-[#ffcf7a]">{t(awake ? 'relic.woke' : 'relic.wakes')}</b> {wakesText(id)}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-[#a8977a] italic">{t('journal.unknown')}</p>
                  <p>{t('relic.lies', { quest: questT(RELICS[id].home, 'title') })}</p>
                  <p>{t('relic.teller', { who: t(`folk.${RELICS[id].teller}.name`) })}</p>
                </>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
