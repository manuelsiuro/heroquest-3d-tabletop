// What a quest brought, on its results screen.
import type { Campaign } from '../../../engine/campaign';
import { bondsOf } from '../../../engine/fireside';
import { bestMoments } from '../../../engine/tally';
import type { PartyHero } from '../../../engine/types';
import type { Written } from '../../../game/book';
import { t } from '../../../i18n';
import { DEED_ICON } from '../../camp/deedIcons';
import { Icon } from '../../forge/icons';
import { FramedPortrait } from '../../forge/parts';
import { gainName, isTalent } from '../../contentText';
import { TrinketBadge } from '../../forge/trinket';
import { pairName } from '../../text';
import type { QuestEnd } from '../game/useQuestPlay';

/** A level the company reached with this victory (its choices wait at the camp). */
export function LevelGained({ before, after }: { before: readonly PartyHero[]; after: readonly PartyHero[] }) {
  const level = after[0].level ?? 1;
  if (level <= (before[0].level ?? 1)) return null;
  return (
    <p className="f-plate anim-rise flex items-center gap-3 px-4 py-1.5 text-left">
      <span className="f-level f-num is-small" aria-hidden="true">
        {level}
      </span>
      <span>
        <span className="block font-display text-[0.95rem] leading-tight font-bold text-[#ffdf9a]">{t('rise.gained', { n: level })}</span>
        <span className="block text-[0.82rem] text-[#cdbb98]">{t('rise.gainedMore')}</span>
      </span>
    </p>
  );
}

/** The levels' choices left waiting too long: who made theirs alone with this victory, and what they took. */
export function OwnChoices({ campaign }: { campaign: Campaign }) {
  const own = campaign.ownWay;
  if (!own) return null;
  return (
    <ul className="flex max-w-md flex-col gap-1">
      {campaign.party.map(({ cls }) => {
        const gains = own.filter((o) => o.cls === cls).map(({ gain }) => (isTalent(gain) ? gainName(gain) : `+1 ${t(`rise.${gain}`)}`));
        return gains.length > 0 && <li key={cls} className="text-[0.86rem] leading-snug text-[#e8c27a] [text-shadow:0_2px_6px_#000]">{t('rise.own', { hero: t(`hero.${cls}.name`), gains: gains.join(', ') })}</li>;
      })}
    </ul>
  );
}

/** What the company's book gained: deeds, records, creatures met for the first time (`onFoes` opens the journal on them). */
export function BookGains({ written, onFoes }: { written: Written; onFoes(): void }) {
  if (!written.deeds.length && !written.records.length && !written.newFoes.length) return null;
  return (
    <ul className="flex flex-wrap justify-center gap-1.5">
      {written.deeds.map((id) => (
        <li key={id} className="f-socket anim-rise flex items-center gap-2 py-1.5 pr-3 pl-2 text-left" title={t(`deed.${id}.desc`)}>
          <Icon name={DEED_ICON[id]} size={20} className="text-[#ffcf7a]" />
          <span>
            <span className="f-kicker block !text-[0.66rem] max-sm:sr-only [@media(max-height:520px)]:sr-only">{t('result.deed')}</span>
            <span className="block font-display text-[0.82rem] leading-tight font-bold text-[#f0dcb4]">{t(`deed.${id}`)}</span>
          </span>
        </li>
      ))}
      {written.records.filter((r) => r !== 'day').map((r) => (
        <li key={r} className="f-socket flex items-center gap-2 px-3 py-1.5 text-[0.82rem] text-[#e8c27a]">
          <Icon name="crown" size={15} />
          {t(`result.record.${r}`)}
        </li>
      ))}
      {written.newFoes.length > 0 && (
        <li>
          <button className="f-btn !min-h-11 !px-3 !text-[0.8rem]" title={written.newFoes.map((m) => t(`monster.${m}`)).join(', ')} onClick={onFoes}>
            <Icon name="book" size={15} />
            {t('result.newFoes', { n: written.newFoes.length })}
            <Icon name="forward" size={13} />
          </button>
        </li>
      )}
    </ul>
  );
}

/** The pairs of heroes the quest brought closer, and whether a talk waits for them. */
export function BondsGained({ before, after }: { before: Campaign; after: Campaign }) {
  const gained = bondsOf(after).flatMap((b, i) => {
    const n = b.points - bondsOf(before)[i].points;
    return n > 0 ? [{ ...b, n }] : [];
  });
  if (!gained.length) return null;
  return (
    <ul className="flex flex-wrap items-center justify-center gap-1.5" aria-label={t('result.bonds')}>
      <li className="f-kicker !text-[0.66rem]" aria-hidden="true">{t('result.bonds')}</li>
      {gained.map((b) => (
        <li key={b.pair} className={`f-socket is-small flex items-center gap-1.5 px-3 py-1.5 text-[0.78rem] ${b.waits ? 'text-[#ffcf7a]' : 'text-[#cdbb98]'}`} title={b.waits && t('result.bond.up')}>
          <Icon name={b.waits ? 'flame' : 'heart'} size={13} label={b.waits && t('result.bond.up')} />
          {pairName(b.pair)} <span className="f-num">+{b.n}</span>
        </li>
      ))}
    </ul>
  );
}

/** Each hero with what they did best. `ownGold`: the gold of the quest's heroes, not of the campaign's (today's vault). */
export function CompanyFeats({ end, party, ownGold, tall, sideways }: { end: QuestEnd; party: PartyHero[]; ownGold: boolean; tall: boolean; sideways: boolean }) {
  const moments = bestMoments(end.tally);
  return (
    <ul className={`flex max-w-full ${sideways ? 'gap-1' : 'gap-2 sm:gap-3'}`}>
      {party.map((p) => {
        const h = end.state.heroes.find((hh) => hh.id === p.cls)!;
        return (
          <li key={p.cls} className={`flex w-[4.75rem] min-w-0 flex-col items-center gap-0.5 ${sideways ? '' : 'sm:w-[6.5rem]'}`}>
            <span className="relative flex">
              <FramedPortrait cls={p.cls} size={tall || sideways ? 46 : 54} dim={!h.alive} hot={end.won && h.alive} />
              {p.trinket && <TrinketBadge id={p.trinket} size={tall ? 22 : 24} />}
            </span>
            <span className="f-num flex items-center gap-1 text-[0.8rem] text-[#e8c27a]">
              <Icon name="coin" size={11} />
              {ownGold ? h.gold : p.gold}
            </span>
            {moments[p.cls] && <span className="text-[0.72rem] leading-tight text-balance text-[#e3d3b4] [text-shadow:0_1px_4px_#000] sm:text-[0.8rem]">{t(`feat.${moments[p.cls]!.feat}`, { n: moments[p.cls]!.n })}</span>}
            {/* a delve hero's level, carried down the stair */}
            {h.growth && <span className="f-num text-[0.72rem] leading-none text-[#cdbb98]">{t('xp.levelShort', { n: h.growth.level })}</span>}
          </li>
        );
      })}
    </ul>
  );
}
