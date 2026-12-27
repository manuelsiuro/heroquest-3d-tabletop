// What an item card says of a find, under its name: the same in the bags, at the traders', on the results
// screen and in the journal. A new line about finds (a relic's story, the set it belongs to) goes here.
import type { FindId } from '../../content/finds/finds';
import { gradeOf } from '../../content/finds/grades';
import { betterFor } from '../../engine/finds/worth';
import type { PartyHero } from '../../engine/types';
import { t } from '../../i18n';
import { findText } from '../findText';
import { GradeTag } from '../forge/grade';
import { FramedPortrait } from '../forge/parts';
import { Change } from './Change';

/** `h`: the hero who might wear it, compared with what they wear; `party`: the companions it might suit better. */
export function FindLines({ id, h, party = [] }: { id: FindId; h?: PartyHero; party?: readonly PartyHero[] }) {
  const better = h && betterFor(party, h, id);
  return (
    <>
      <GradeTag grade={gradeOf(id)} />
      <p className="text-[0.82rem] leading-snug text-[#cdbb98]">{findText(id)}</p>
      {h && <Change h={h} goods={{ find: id }} />}
      {better && (
        <p className="mt-0.5 flex items-center gap-1.5 text-[0.78rem] font-bold text-[#ffd59a]">
          <FramedPortrait cls={better} size={24} />
          {t('find.better', { hero: t(`hero.${better}.name`) })}
        </p>
      )}
    </>
  );
}
