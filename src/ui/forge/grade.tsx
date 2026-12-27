// How good a find is (content/finds/grades.ts), in marks and in a word: the pips on its picture, the
// name on its card. The colour only helps: the pips are counted.
import { GRADE_COLOR, GRADES, type Grade } from '../../content/finds/grades';
import { t } from '../../i18n';
import { rem } from './rem';

/** One lozenge a grade; `all`: the missing ones too, hollow. Decorative: the grade is always written or said beside it. */
export function GradePips({ grade, size = 8, all }: { grade: Grade; size?: number; all?: boolean }) {
  const n = all ? GRADES.length : grade;
  return (
    <svg viewBox={`0 0 ${n * 10} 10`} style={{ width: rem(size * n), height: rem(size) }} className="block shrink-0" aria-hidden="true">
      {GRADES.slice(0, n).map((g, i) => (
        <path key={g} d={`M${i * 10 + 5} 0.9 L${i * 10 + 9.1} 5 L${i * 10 + 5} 9.1 L${i * 10 + 0.9} 5Z`} fill={g <= grade ? GRADE_COLOR[grade] : 'none'} stroke={g <= grade ? '#0d0907' : '#7d6f5d'} strokeWidth={1.3} />
      ))}
    </svg>
  );
}

export function GradeTag({ grade }: { grade: Grade }) {
  return (
    <span className="inline-flex items-center gap-1.5 font-display text-[0.76rem] leading-tight font-bold" style={{ color: GRADE_COLOR[grade] }} title={t('grade.of', { n: grade, of: GRADES.length })}>
      <GradePips grade={grade} all />
      {t(`grade.${grade}`)}
    </span>
  );
}

/** On what was gained and not looked at yet. */
export const NewMark = ({ className = '' }: { className?: string }) => (
  <span className={`rounded-sm bg-[#b8400f] px-1 font-display text-[0.62rem] leading-[1.35] font-bold tracking-[0.04em] text-[#fff3dc] shadow-[0_0_6px_rgba(255,120,40,0.6)] ${className}`}>{t('find.new')}</span>
);

/** A small lit point on a button behind which something new waits (the button's label says it). */
export const NewDot = () => <span className="absolute -top-0.5 -right-0.5 z-[2] size-3 rotate-45 border border-[#2a0f05] bg-[#ff8a3a] shadow-[0_0_7px_#ff7a2a]" aria-hidden="true" />;
