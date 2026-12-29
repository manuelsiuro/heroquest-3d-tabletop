// The land of the next Reckoning: the same story again, or another land's.
import { useRef, type CSSProperties } from 'react';
import { REGION_IDS, type RegionId } from '../../content/world/region';
import { audio } from '../../game/audio';
import { t } from '../../i18n';
import { Icon } from '../forge/icons';
import { LAND_LOOK, landName, landPicture } from '../lands';

export function LandChoice({ land, here, onPick }: { land: RegionId; /** The land of the story just ended. */ here: RegionId; onPick(id: RegionId): void }) {
  const list = useRef<HTMLDivElement>(null);
  const pick = (id: RegionId) => {
    audio.play('click');
    onPick(id);
  };
  const step = (e: React.KeyboardEvent) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const at = (REGION_IDS.indexOf(land) + d + REGION_IDS.length) % REGION_IDS.length;
    pick(REGION_IDS[at]);
    list.current?.querySelectorAll('button')[at].focus();
  };
  return (
    <section>
      <h3 className="f-kicker mt-1 mb-1">{t('reckoning.land')}</h3>
      <div ref={list} role="radiogroup" aria-label={t('reckoning.land')} className="grid grid-cols-2 gap-1.5 sm:grid-cols-5" onKeyDown={step}>
        {REGION_IDS.map((id) => {
          const on = id === land;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on ? 0 : -1}
              className={`land-plate ${on ? 'is-on' : ''}`}
              style={{ '--tint': LAND_LOOK[id].tint, '--picture': `url(${landPicture(id)})` } as CSSProperties}
              onClick={() => pick(id)}
            >
              <Icon name={LAND_LOOK[id].icon} size={22} className="land-emblem" />
              <span className="min-w-0">
                <span className="land-title">{landName(id)}</span>
                <span className="block text-[0.76rem] leading-tight">{id === here ? t('reckoning.land.again') : t(`region.${id}.kicker`)}</span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 text-[0.9rem] leading-snug text-[#cdbb98]" role="status">{t(`region.${land}.desc`)}</p>
    </section>
  );
}
