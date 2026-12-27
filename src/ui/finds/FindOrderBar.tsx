// Sorting and filtering a long list of finds.
import { useState } from 'react';
import type { PartyHero } from '../../engine/types';
import { audio } from '../../game/audio';
import { t } from '../../i18n';
import { FIND_KINDS, kindOf, type FindKind, type FindOrder } from './order';

/** A list shorter than this needs no bar. */
const LONG = 7;

const kindName = (k: FindKind) => t(k === 'use' ? 'find.pack' : `find.slot.${k}`);

/** The order of a hero's finds, and the bar that changes it (null: too few to sort). */
export function useFindOrder({ finds }: Pick<PartyHero, 'finds'>) {
  const [chosen, setOrder] = useState<FindOrder>({ by: 'kind', kind: null });
  const carried = [...finds.spare, ...finds.pack.map((p) => p.id)];
  const has = new Set([...Object.values(finds.worn), ...carried].map(kindOf));
  const long = carried.length >= LONG;
  // the last of a kind may have gone, or another hero be looked at
  const order: FindOrder = long && chosen.kind && has.has(chosen.kind) ? chosen : { ...chosen, kind: null };
  const bar = long ? (
    <div className="mb-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[0.8rem] text-[#cdbb98]">
      <span className="flex items-center gap-1.5" role="group" aria-label={t('find.sort')}>
        {t('find.sort')}
        {(['kind', 'grade'] as const).map((by) => (
          <button
            key={by}
            className={`f-choice min-h-11 px-3 font-display text-[0.8rem] font-bold ${order.by === by ? 'is-on' : ''}`}
            aria-pressed={order.by === by}
            onClick={() => {
              audio.play('click');
              setOrder({ ...order, by });
            }}
          >
            {t(`find.sort.${by}`)}
          </button>
        ))}
      </span>
      <label className="flex min-w-0 items-center gap-1.5">
        {t('find.show')}
        <select
          className="min-h-11 min-w-0 rounded-sm border border-[rgba(200,160,110,0.3)] bg-[#14100d] px-2 text-[0.86rem] text-[#eadbbf]"
          value={order.kind ?? ''}
          onChange={(e) => setOrder({ ...order, kind: (e.target.value || null) as FindKind | null })}
        >
          <option value="">{t('find.show.all')}</option>
          {FIND_KINDS.filter((k) => has.has(k)).map((k) => (
            <option key={k} value={k}>
              {kindName(k)}
            </option>
          ))}
        </select>
      </label>
    </div>
  ) : null;
  return { order, bar };
}
