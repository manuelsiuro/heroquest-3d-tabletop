import { LESSONS } from '../../content/difficulty';
import { t } from '../../i18n';
import { Icon } from '../forge/icons';

/** The hard lessons the company has learnt (LESSONS): the results told of each, the help says what they do. */
export function LessonsChip({ n }: { n: number }) {
  return (
    <span className="f-plate pointer-events-auto flex min-h-10 items-center gap-1.5 px-3 text-[0.84rem] text-[#ffe2ac]" title={t('help.lessons.body', { ease: LESSONS.ease * 100, max: LESSONS.most })}>
      <Icon name="book" size={15} />
      {t('lessons.chip', { n, max: LESSONS.most })}
    </span>
  );
}
