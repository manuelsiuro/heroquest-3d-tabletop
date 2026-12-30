// The talents on screen: a class's two paths side by side, what is learnt, what may be and what still
// asks for others, and why. Read anywhere; a level's talent is learnt here too (LevelUp.tsx).
import { useState } from 'react';
import { MAX_LEVEL, TALENT_PATHS } from '../../content/growth';
import { hasTalent, nextTalentLevel, talentNeeds } from '../../engine/growth';
import type { PartyHero, TalentId } from '../../engine/types';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { Modal } from '../components/Modal';
import { gainName, gainRule } from '../contentText';
import { Icon, type IconName } from '../forge/icons';
import { pair } from '../text';

export const TALENT_ICON: Record<TalentId, IconName> = {
  blood_rush: 'droplet', first_blood: 'swords', hard_edge: 'forward', reaping: 'skull',
  iron_hide: 'shield', last_stand: 'heart', vanguard: 'crown', hold_the_line: 'hand',
  stoneward: 'shield', field_medic: 'heart', wide_aegis: 'rune', living_wall: 'door',
  rune_breaker: 'swords', grudge: 'skull', cracked_plate: 'shield', aftershock: 'rune',
  keen_eye: 'eye', steady_aim: 'hourglass', needle_point: 'forward', second_arrow: 'bow',
  fleetfoot: 'boots', pathfinder: 'search', barbed_shot: 'bow', hobble: 'lock',
  deep_well: 'droplet', afterburn: 'candle', cinder_step: 'boots', wildfire: 'flame',
  echo: 'speech', ash_robe: 'shield', heavy_words: 'book', ash_walker: 'boots',
};

export type TalentHero = Pick<PartyHero, 'cls' | 'level' | 'talents' | 'growth'>;

type State = 'learnt' | 'open' | 'locked';
const stateOf = (h: TalentHero, id: TalentId): State => (hasTalent(h, id) ? 'learnt' : talentNeeds(h, id) ? 'locked' : 'open');

const STATE: Record<State, { icon: IconName | null; tone: string; box: string }> = {
  learnt: { icon: 'check', tone: 'text-[#ffcf7a]', box: 'shadow-[inset_0_0_0_1px_#b8862a] bg-[#3a2814]/60' },
  open: { icon: null, tone: 'text-[#cdbb98]', box: '' },
  locked: { icon: 'lock', tone: 'text-[#a08f74]', box: 'opacity-75' },
};

/** Why the hero has a talent, or cannot learn it now; null when one could be learnt at once. */
function standing(h: TalentHero, id: TalentId, choosing: boolean): string | null {
  if (h.talents?.includes(id)) return t('talents.learnt');
  if (hasTalent(h, id)) return t('talents.delve');
  const n = talentNeeds(h, id);
  if (n) return t('talents.needs', { n, path: t(`path.${TALENT_PATHS[h.cls].find((p) => p.talents.includes(id))!.id}`) });
  if (choosing) return null;
  const level = nextTalentLevel(h);
  if (!level) return t('talents.none');
  return level > MAX_LEVEL ? t('talents.again', { n: level, max: MAX_LEVEL }) : t('talents.next', { n: level });
}

/** The two paths in columns, and under them what the chosen talent does. `choosing`: a level lets one be learnt now. */
export function TalentPaths({ h, choosing, column, best, sel, onSel }: { h: TalentHero; choosing: boolean; /** In a narrow column, beside the other heroes': one path under the other, without what is learnt. */ column?: boolean; /** The one advised. */ best?: TalentId; sel: TalentId | null; onSel(id: TalentId): void }) {
  const why = sel && standing(h, sel, choosing);
  return (
    <>
      <div className={`grid gap-2 ${column ? '' : 'grid-cols-2 sm:gap-3'}`}>
        {TALENT_PATHS[h.cls].map(({ id: path, talents }) => (
          <section key={path} className="min-w-0" aria-label={t(`path.${path}`)}>
            <h3 className="f-title text-[0.92rem] leading-tight sm:text-[1.05rem]">{t(`path.${path}`)}</h3>
            {!column && <p className="mb-2 min-h-[2.1rem] text-[0.78rem] leading-snug text-[#cdbb98] italic sm:min-h-0 sm:text-[0.86rem] [@media(max-height:520px)]:hidden">{t(`path.${path}.desc`)}</p>}
            <ul className={`flex flex-col ${column ? 'gap-1' : 'gap-1.5'}`}>
              {(column ? talents.filter((id) => !hasTalent(h, id)) : talents).map((id) => {
                const state = stateOf(h, id);
                const { icon, tone, box } = STATE[state];
                return (
                  <li key={id}>
                    <button
                      className={`f-socket f-slot is-pick h-full ${column ? 'min-h-11 !py-1' : 'min-h-13'} w-full !flex-row !items-center !justify-start !gap-2 !px-2 py-1.5 text-left sm:!px-3 [@media(max-height:520px)]:min-h-11 [@media(max-height:520px)]:!py-1 ${box}`}
                      aria-pressed={id === sel}
                      aria-label={pair(`${gainName(id)}, ${t(`talents.${state}`)}${id === best ? `, ${t('rise.advised')}` : ''}`, gainRule(id))}
                      onClick={() => onSel(id)}
                    >
                      <Icon name={TALENT_ICON[id]} size={20} className={`shrink-0 ${tone}`} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[0.8rem] leading-tight text-[#f0dcb4] sm:text-[0.92rem]">{gainName(id)}</span>
                        <span className={`mt-px flex items-center gap-1 font-[family-name:var(--font-book)] text-[0.72rem] leading-tight font-normal tracking-normal normal-case ${tone}`}>
                          {icon && <Icon name={icon} size={10} />}
                          {id === best ? <Advised /> : t(`talents.${state}`)}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      <div className={`f-sheet px-3.5 ${column ? 'mt-2 min-h-[4.6rem] py-2' : 'mt-3 min-h-[5.2rem] py-2.5'}`} aria-live="polite">
        {sel ? (
          <>
            <p className="font-display text-[0.95rem] leading-tight font-bold">{gainName(sel)}</p>
            <p className="text-[0.92rem] leading-snug">{gainRule(sel)}</p>
            {why && <p className="mt-1 text-[0.84rem] leading-snug italic">{why}</p>}
          </>
        ) : (
          <p className="text-[0.9rem] italic">{t('talents.pick')}</p>
        )}
      </div>
    </>
  );
}

/** On the choice advised to those who hesitate. */
export const Advised = () => (
  <span className="inline-flex items-center gap-1 rounded-sm bg-[#5a2a0c]/80 px-1.5 py-px font-display text-[0.68rem] leading-tight font-bold tracking-normal text-[#ffd59a] normal-case shadow-[inset_0_0_0_1px_#b8652a]">
    <Icon name="crown" size={10} />
    {t('rise.advised')}
  </span>
);

/** Talents learnt, one line each. */
export const TalentList = ({ talents }: { talents: readonly TalentId[] }) => (
  <ul className="flex flex-col gap-1">
    {talents.map((id) => (
      <li key={id} className="flex items-start gap-2 text-[0.8rem] leading-snug text-[#e8d6b2]">
        <Icon name={TALENT_ICON[id]} size={15} className="mt-0.5 shrink-0 text-[#ffcf7a]" />
        <span>
          <b className="font-display">{gainName(id)}</b> · <span className="text-[#a8977a]">{gainRule(id)}</span>
        </span>
      </li>
    ))}
  </ul>
);

/** A hero's talents, to read. */
export function TalentPage({ h, onClose }: { h: TalentHero; onClose(): void }) {
  useLang();
  const [sel, setSel] = useState<TalentId | null>(null);
  return (
    <Modal
      title={t('talents.page')}
      kicker={t(`hero.${h.cls}.name`)}
      onClose={onClose}
      footer={
        <button className="f-btn" onClick={onClose}>
          {t('menu.close')}
        </button>
      }
    >
      <TalentPaths h={h} choosing={false} sel={sel} onSel={setSel} />
    </Modal>
  );
}
