// What an item card says of a find, under its name: the same in the bags, at the traders', on the results
// screen and in the journal. A relic's story and the set a find belongs to are one line each, that opens.
import type { FindId } from '../../content/finds/finds';
import { gradeOf } from '../../content/finds/grades';
import { isRelic, RELICS } from '../../content/finds/legends';
import { setOf } from '../../content/finds/sets';
import { deedDone } from '../../engine/finds/deeds';
import { betterFor } from '../../engine/finds/worth';
import type { PartyHero } from '../../engine/types';
import { t } from '../../i18n';
import { findText } from '../findText';
import { GradeTag } from '../forge/grade';
import { FramedPortrait } from '../forge/parts';
import { Change } from './Change';
import { AwakeTag, Legend, RelicLine } from './Relic';
import { SetLine } from './SetLine';

/** `h`: the hero who might wear it, compared with what they wear; `party`: the company, whom it might suit better, and whose pieces and deeds count. */
export function FindLines({ id, h, party = [] }: { id: FindId; h?: PartyHero; party?: readonly PartyHero[] }) {
  const better = h && betterFor(party, h, id);
  const set = setOf(id);
  return (
    <>
      <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
        <GradeTag grade={gradeOf(id)} />
        {isRelic(id) && deedDone(party, id) >= RELICS[id].n && <AwakeTag />}
      </span>
      <p className="text-[0.82rem] leading-snug text-[#cdbb98]">{findText(id)}</p>
      {h && <Change h={h} goods={{ find: id }} />}
      {better && (
        <p className="mt-0.5 flex items-center gap-1.5 text-[0.78rem] font-bold text-[#ffd59a]">
          <FramedPortrait cls={better} size={24} />
          {t('find.better', { hero: t(`hero.${better}.name`) })}
        </p>
      )}
      {isRelic(id) ? <RelicLine id={id} done={deedDone(party, id)} /> : gradeOf(id) === 5 && <Legend id={id} />}
      {set && <SetLine set={set} party={party} />}
    </>
  );
}
