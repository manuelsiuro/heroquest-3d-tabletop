// The campaign's talent choice: after the third, sixth and ninth quest each hero learns one more of
// their class's talents (engine/growth.ts campaignTalents). Shown on the war table, one hero at a time.
import { campaignTalents } from '../../engine/growth';
import type { HeroClass, PartyHero, TalentId } from '../../engine/types';
import { t, useLang } from '../../i18n';
import { Modal } from '../components/Modal';
import { gainName, gainRule } from '../contentText';
import { Icon, type IconName } from '../forge/icons';
import { FramedPortrait } from '../forge/parts';

export const TALENT_ICON: Record<TalentId, IconName> = {
  blood_rush: 'droplet', iron_hide: 'shield', last_stand: 'heart', vanguard: 'crown',
  rune_breaker: 'swords', stoneward: 'shield', field_medic: 'hand', wide_aegis: 'rune',
  keen_eye: 'eye', fleetfoot: 'boots', pathfinder: 'search', barbed_shot: 'bow',
  deep_well: 'flame', echo: 'mind', ash_robe: 'shield', cinder_step: 'boots',
};

/** The talents a hero has, one line each (nothing without any). */
export function TalentLines({ talents }: { talents?: readonly TalentId[] }) {
  if (!talents?.length) return null;
  return (
    <ul className="f-socket mb-4 flex flex-col gap-1 px-3 py-2">
      {talents.map((tl) => (
        <li key={tl} className="flex items-start gap-2 text-[0.8rem] leading-snug text-[#e8d6b2]">
          <Icon name={TALENT_ICON[tl]} size={15} className="mt-0.5 shrink-0 text-[#ffcf7a]" />
          <span>
            <b className="font-display">{gainName(tl)}</b> · <span className="text-[#a8977a]">{gainRule(tl)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function TalentChoice({ hero, won, onPick, onLater }: { hero: PartyHero; won: number; onPick(cls: HeroClass, id: TalentId): void; onLater(): void }) {
  useLang();
  const name = t(`hero.${hero.cls}.name`);
  return (
    <Modal
      title={t('talents.title', { hero: name })}
      kicker={t(`hero.${hero.cls}.class`)}
      wide
      onClose={onLater}
      footer={
        <button className="f-btn" onClick={onLater}>
          {t('grow.later')}
        </button>
      }
    >
      <div className="mb-3 flex items-center gap-3 [@media(max-height:520px)]:mb-2">
        <FramedPortrait cls={hero.cls} size={52} hot />
        <p className="min-w-0 text-[0.92rem] leading-snug text-[#cdbb98] italic">{t(`talents.words.${hero.cls}`)}</p>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {campaignTalents(hero, won).map((tl, i) => (
          <li key={tl} className="min-w-0">
            <button
              className="f-socket f-slot h-full w-full !flex-row !items-center !justify-start !gap-3 px-3.5 py-3 text-left [@media(max-height:520px)]:py-1.5"
              onClick={() => onPick(hero.cls, tl)}
              aria-label={`${gainName(tl)}: ${gainRule(tl)}`}
              data-autofocus={i === 0 ? true : undefined}
            >
              <Icon name={TALENT_ICON[tl]} size={30} className="shrink-0 text-[#ffcf7a]" />
              <span className="min-w-0">
                <span className="block text-[0.98rem] leading-tight text-[#f0dcb4]">{gainName(tl)}</span>
                <span className="mt-0.5 block font-[family-name:var(--font-book)] text-[0.84rem] leading-snug font-normal tracking-normal text-[#cdbb98] normal-case">
                  {gainRule(tl)}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
