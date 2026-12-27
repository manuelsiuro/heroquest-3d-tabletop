// A relic on its card: its legend, how far its deed is, and the second power it wakes.
import type { FindId } from '../../content/finds/finds';
import { RELICS, type RelicId } from '../../content/finds/legends';
import { t } from '../../i18n';
import { powerLines } from '../findText';
import { Icon } from '../forge/icons';
import { Fold } from './Fold';

export const AwakeTag = () => (
  <span className="inline-flex items-center gap-1 rounded-sm bg-[#5a3a10] px-1.5 font-display text-[0.7rem] leading-[1.5] font-bold text-[#ffe9a8] shadow-[0_0_8px_rgba(255,200,90,0.55)]">
    <Icon name="spark" size={11} />
    {t('relic.awake')}
  </span>
);

/** Where it comes from, in a sentence or two. */
export const Legend = ({ id }: { id: FindId }) => <p className="mt-0.5 text-[0.8rem] leading-snug text-[#b8a78a] italic">{t(`legend.${id}`)}</p>;

export const wakesText = (id: RelicId): string => powerLines(RELICS[id].wakes).join(' ');

/** What the deed asks, and how far it is, in words and as a bar. */
export function Deed({ id, done }: { id: RelicId; done: number }) {
  const { deed, n } = RELICS[id];
  return (
    <span className="block">
      {t(`relic.deed.${deed}`, { n })} <b className="f-num whitespace-nowrap text-[#ffcf7a]">{t('relic.done', { done: Math.min(done, n), n })}</b>
      <span className="mt-1 block h-1 overflow-hidden bg-black/70 shadow-[inset_0_1px_2px_#000]" aria-hidden="true">
        <span className="block h-full bg-[linear-gradient(180deg,#ffe9a0,#b8862a)]" style={{ width: `${Math.min(100, (100 * done) / n)}%` }} />
      </span>
    </span>
  );
}

export function RelicLine({ id, done }: { id: RelicId; done: number }) {
  const awake = done >= RELICS[id].n;
  return (
    <>
      {awake && (
        <p className="mt-0.5 text-[0.82rem] leading-snug text-[#ffe0a0]">
          <b>{t('relic.woke')}</b> {wakesText(id)}
        </p>
      )}
      <Fold icon="spark" head={awake ? t('relic.story') : <Deed id={id} done={done} />}>
        <Legend id={id} />
        {awake ? (
          <p className="text-[#e3d3b4] italic">{t(`tale.woke.${id}`)}</p>
        ) : (
          <>
            <p>
              <b className="text-[#ffcf7a]">{t('relic.wakes')}</b> {wakesText(id)}
            </p>
            <p className="text-[0.74rem] text-[#a8977a]">{t('relic.how')}</p>
          </>
        )}
      </Fold>
    </>
  );
}
