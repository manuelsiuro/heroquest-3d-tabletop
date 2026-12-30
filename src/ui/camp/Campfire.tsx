// The company's fire: the bonds of its six pairs (content/bonds.ts), the talks they open, and how a bond
// grows. Opened from the camp and from the company's page on the road.
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { BOND, BOND_RANKS } from '../../content/bonds';
import type { FireId } from '../../content/fireside';
import type { CampDo } from '../../engine/camp/step';
import type { Campaign } from '../../engine/campaign';
import { bondsOf, talksWaiting, type BondLine } from '../../engine/fireside';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { Modal } from '../components/Modal';
import { Icon } from '../forge/icons';
import { FramedPortrait, Waiting } from '../forge/parts';
import { useShort } from '../stage/menuStage';
import { pairName, questT } from '../text';
import { BondRules } from './BondRules';
import { FireArt } from './FireArt';
import { FireTalk } from './FireTalk';

function Pair({ b, onTalk }: { b: BondLine; onTalk(id: FireId): void }) {
  return (
    <li className="f-socket flex flex-col gap-2 p-3">
      <div className="flex items-center gap-2.5">
        <span className="flex shrink-0">
          {b.heroes.map((h) => (
            <FramedPortrait key={h} cls={h} size={46} />
          ))}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="f-title text-[0.95rem] leading-tight">{pairName(b.pair)}</h3>
          <p className="flex flex-wrap items-center gap-x-2 text-[0.86rem] text-[#ffd59a]">
            {t(`bond.rank.${b.rank}`)}
            <span className="flex gap-1" role="img" aria-label={t('bond.rankOf', { n: b.rank, max: BOND.ranks.length })}>
              {BOND_RANKS.map((r) => (
                <span key={r} className={`size-2 rotate-45 border border-[#d9a35a] ${r <= b.rank ? 'bg-[#ffb35c]' : ''}`} />
              ))}
            </span>
          </p>
          <p className="text-[0.8rem] leading-tight text-[#a8977a]">{b.next === undefined ? t('bond.top') : t('bond.points', { n: b.points, next: b.next, rank: b.rank + 1 })}</p>
        </div>
      </div>
      {b.waits && (
        <button className="f-btn f-btn-ember w-full !px-3" onClick={() => onTalk(b.waits!)}>
          <Icon name="speech" size={16} label={t('fire.listen')} />
          {t(`fire.${b.waits}.title`)}
        </button>
      )}
      {b.until && (
        <p className="flex gap-2 text-[0.84rem] leading-snug text-[#e8c27a]">
          <Icon name="hourglass" size={14} className="mt-0.5 shrink-0" />
          {t('fire.until', { quest: questT(b.until.slice('won:'.length), 'title') })}
        </p>
      )}
      {b.told.length > 0 && (
        <ul className="flex flex-col gap-1" aria-label={t('fire.again')}>
          {b.told.map((id) => (
            <li key={id}>
              <button className="f-choice flex min-h-11 w-full items-center gap-2 px-3 py-1.5 text-left text-[0.9rem] text-[#e3d3b4]" onClick={() => onTalk(id)}>
                <span className="min-w-0 flex-1">{t(`fire.${id}.title`)}</span>
                <span className="shrink-0 text-[0.78rem] text-[#a8977a]">{t('fire.again')}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function Campfire({ campaign, act, onClose }: { campaign: Campaign; act: CampDo; onClose(): void }) {
  useLang();
  const short = useShort();
  const [talk, setTalk] = useState<FireId | null>(null);
  return (
    <>
      <Modal title={t('fire.title')} kicker={t('campaign.party')} wide onClose={onClose}>
        {!short && <FireArt className="mb-3 h-[88px] rounded-sm" />}
        <p className="mb-3 text-[0.95rem] leading-snug text-[#e3d3b4]">{t('fire.intro')}</p>
        <ul className="mb-4 grid items-start gap-2 sm:grid-cols-2">
          {bondsOf(campaign).map((b) => (
            <Pair key={b.pair} b={b} onTalk={setTalk} />
          ))}
        </ul>
        <BondRules />
      </Modal>
      {talk && <FireTalk campaign={campaign} id={talk} act={act} onClose={() => setTalk(null)} />}
    </>
  );
}

/** Opens the fire's page, and says how many talks wait there. */
export function CampfireButton({ campaign, act, icon, className = '' }: { campaign: Campaign; act: CampDo; icon?: boolean; className?: string }) {
  const [open, setOpen] = useState(false);
  const n = talksWaiting(campaign).length;
  const label = n ? t('fire.waits', { n }) : t('fire.open');
  return (
    <>
      <button className={`f-btn relative ${icon ? 'f-btn-icon' : ''} ${n && !icon ? 'f-btn-ember' : ''} ${className}`} onClick={() => setOpen(true)} aria-label={label} title={label}>
        <Icon name="flame" size={18} />
        {!icon && t('fire.open')}
        <Waiting n={n} />
      </button>
      {open && createPortal(<Campfire campaign={campaign} act={act} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}
