// What the vale says or asks before anything else: how its map works, a quest left half way, an ambush.
import type { RegionId } from '../../content/world/region';
import type { GameState } from '../../engine/types';
import { t } from '../../i18n';
import { Modal } from '../components/Modal';
import { Icon } from '../forge/icons';
import { LAND_LOOK, nightKey } from '../lands';
import { questT } from '../text';

/** The first look at the map. */
export function Hint({ land, onClose }: { land: RegionId; onClose(): void }) {
  return (
    <Modal title={t('vale.hint.title')} onClose={onClose}>
      <ul className="mb-4 flex flex-col gap-3 text-[1rem] leading-snug text-[#e3d3b4]">
        {(['search', 'bag', 'flame'] as const).map((icon, i) => (
          <li key={icon} className="flex items-start gap-3">
            <Icon name={icon} size={20} className="mt-0.5 shrink-0 text-[#ff9a4a]" />
            {t(i === 1 ? nightKey('vale.hint.2', land) : `vale.hint.${i + 1}`)}
          </li>
        ))}
        {/* (Harrow Vale's rule, its nights, is every land's: said above) */}
        {land !== 'vale' && (
          <li className="flex items-start gap-3">
            <Icon name={LAND_LOOK[land].rule} size={20} className="mt-0.5 shrink-0 text-[#ff9a4a]" />
            {t(`region.${land}.rule`)}
          </li>
        )}
      </ul>
      <button className="f-btn f-btn-ember h-13 w-full" onClick={onClose} data-autofocus>
        {t('vale.hint.ok')}
      </button>
    </Modal>
  );
}

/** A quest left half way: the vale waits for it. */
export function Away({ quest, onBack, onResume, onDrop }: { quest: GameState; onBack(): void; onResume(): void; onDrop(): void }) {
  return (
    <Modal title={t('vale.away')} onClose={onBack}>
      <p className="mb-4 text-[1rem] text-[#e3d3b4]">{t('vale.away.desc', { quest: questT(quest.questId, 'title'), round: quest.round })}</p>
      <div className="flex flex-col gap-2">
        <button className="f-btn f-btn-ember h-13" onClick={onResume} data-autofocus>
          {t('vale.away.on')}
        </button>
        <button className="f-btn h-12" onClick={onDrop}>
          {t('vale.away.drop')}
        </button>
      </div>
    </Modal>
  );
}

export function Ambush({ quest, onFight, onFlee }: { quest: string; onFight(): void; onFlee(): void }) {
  return (
    <Modal
      title={t('vale.ambush')}
      kicker={questT(quest, 'title')}
      footer={
        // both ways out are always in sight, on a phone on its side too
        <>
          <button className="f-btn min-h-12 flex-1 max-[480px]:basis-full max-[480px]:order-2" onClick={onFlee}>
            <Icon name="boots" size={16} />
            {t('vale.flee')}
          </button>
          <button className="f-btn f-btn-ember min-h-12 flex-1 max-[480px]:basis-full" onClick={onFight} data-autofocus>
            <Icon name="swords" size={18} />
            {t('vale.fight')}
          </button>
        </>
      }
    >
      <p className="mb-2 text-[1rem] text-[#e3d3b4]">{questT(quest, 'brief')}</p>
      <p className="text-[0.95rem] text-[#cdbb98]">{t('vale.ambush.desc')}</p>
    </Modal>
  );
}
