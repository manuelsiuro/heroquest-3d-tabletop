// Setting out again, harder: in which land, what goes along and what starts afresh, what waits below, and the oaths.
// The campaign in the slot is replaced, so a copy may be saved first and the last word is asked for.
import { useState } from 'react';
import { OATH_IDS, RECKONING, cycleOf, type OathId } from '../../content/reckoning';
import type { RegionId } from '../../content/world/region';
import type { Campaign } from '../../engine/campaign';
import { goldLeft } from '../../engine/reckoning';
import { audio } from '../../game/audio';
import { landKey, t } from '../../i18n';
import { useLang } from '../useLang';
import { Confirm } from '../components/Modal';
import { Icon } from '../forge/icons';
import { ScreenHeader } from '../forge/screen';
import { LandChoice } from '../reckoning/LandChoice';
import { Answers, Part } from '../reckoning/Answers';
import { OathWords, oathSum } from '../reckoning/oaths';
import { downloadSave } from '../saveFile';
import { useMenuStage } from '../stage/menuStage';
import { reckoningName } from '../text';
import { landName } from '../lands';

export function NextReckoning({ campaign: c, away, onBegin, onMarket, onBack }: {
  campaign: Campaign;
  /** A quest is still under way: it would be lost. */
  away: boolean;
  onBegin(oaths: OathId[], region: RegionId): void;
  onMarket(): void;
  onBack(): void;
}) {
  useLang();
  const [land, setLand] = useState<RegionId>(c.region ?? 'vale');
  useMenuStage('company', { land, wide: [0, 0], tall: [0, -0.3] });
  const [oaths, setOaths] = useState<OathId[]>([]);
  const [saved, setSaved] = useState(false);
  const [asked, setAsked] = useState(false);
  const cycle = cycleOf(c) + 1;
  const name = reckoningName(cycle);
  const left = goldLeft(c);
  const toggle = (id: OathId) => {
    audio.play('click');
    setOaths((have) => (have.includes(id) ? have.filter((o) => o !== id) : [...have, id]));
  };

  return (
    <div className="forge-ui pointer-events-none relative flex h-full w-full flex-col">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_40%,rgba(8,6,5,0.2)_20%,rgba(8,6,5,0.65)_85%)]" />
      <div className="relative px-4 sm:px-6">
        <ScreenHeader kicker={t('reckoning.kicker')} title={name} onBack={onBack} />
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-3 pt-2" style={{ paddingBottom: 'calc(var(--safe-bottom) + 12px)' }}>
        <article className="f-panel anim-rise pointer-events-auto flex max-h-full min-h-0 w-full max-w-5xl flex-col [--fw:20px]">
          <div className="scroll-y flex min-h-0 flex-1 flex-col gap-2 px-4 pt-6 pb-2 sm:px-7 [@media(max-height:520px)]:pt-4">
            <p className="f-sheet px-4 py-3 text-[1rem] leading-relaxed sm:px-5 [@media(max-height:520px)]:py-2 [@media(max-height:520px)]:text-[0.88rem] [@media(max-height:520px)]:leading-snug">{t(landKey('reckoning.text', c.region))}</p>
            <div className="grid gap-2 md:grid-cols-2">
              <Part title={t('reckoning.kept')}>
                <p>{t('reckoning.kept.text', { n: RECKONING.purse })}</p>
                {left > 0 && !away && (
                  <>
                    <p className="text-[#ffb894]">{t('reckoning.left', { n: left })}</p>
                    <button className="f-btn !min-h-11 self-start !px-3 !text-[0.84rem]" onClick={onMarket}>
                      <Icon name="coin" size={16} />
                      {t('campaign.market')}
                    </button>
                  </>
                )}
              </Part>
              <Part title={t('reckoning.afresh')}>
                <p>{t(landKey('reckoning.afresh.text', c.region))}</p>
                <p className="text-[#cdbb98]">{t('reckoning.written', { name })}</p>
              </Part>
            </div>
            <LandChoice land={land} here={c.region ?? 'vale'} onPick={setLand} />
            <Answers again={{ cycle }} land={land} />
            <fieldset>
              <legend className="f-kicker mt-2 mb-1">{t('oath.title')}</legend>
              <p className="mb-2 text-[0.9rem] leading-snug text-[#cdbb98]">{t(landKey('oath.intro', land))}</p>
              <div className="grid gap-1.5 md:grid-cols-2">
                {OATH_IDS.map((id) => {
                  const on = oaths.includes(id);
                  return (
                    <button key={id} type="button" aria-pressed={on} className={`f-choice min-h-12 px-3 py-2.5 text-left ${on ? 'is-on' : ''}`} onClick={() => toggle(id)}>
                      <OathWords id={id}>
                        <Icon name="check" size={18} className={`shrink-0 text-[#ffcf7a] ${on ? '' : 'invisible'}`} />
                      </OathWords>
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <section className="f-socket mt-2 flex flex-wrap items-center gap-2 px-3.5 py-3">
              <p className="min-w-[14rem] flex-1 text-[0.9rem] leading-snug text-[#e3d3b4]">{t('reckoning.replaces')}</p>
              <button
                className="f-btn !min-h-11 !px-3 !text-[0.84rem]"
                onClick={() => {
                  audio.play('click');
                  downloadSave();
                  setSaved(true);
                }}
              >
                {t('settings.exportSave')}
              </button>
              <p className="w-full text-[0.84rem] text-[#9fd08a] empty:hidden" role="status">{saved && t('reckoning.exported')}</p>
            </section>
          </div>
          <div className="flex flex-col gap-1.5 px-4 pt-2 pb-5 sm:px-7 [@media(max-height:520px)]:pb-3.5">
            <p className="text-center text-[0.86rem] text-[#cdbb98]" role="status">{oathSum(oaths)}</p>
            <div className="flex gap-1.5">
              <button className="f-btn !min-h-12 flex-1" onClick={onBack}>{t('menu.back')}</button>
              <button className="f-btn f-btn-ember !min-h-12 flex-[1.4]" onClick={() => setAsked(true)}>{t('reckoning.go')}</button>
            </div>
          </div>
        </article>
      </div>
      {asked && (
        <Confirm
          title={t('reckoning.sure', { name, land: landName(land) })}
          text={[t(landKey('reckoning.sure.text', c.region), { n: RECKONING.purse }), away ? t('reckoning.sure.away') : '', oathSum(oaths)].filter(Boolean).join(' ')}
          yes={t('reckoning.go')}
          onNo={() => setAsked(false)}
          onYes={() => {
            audio.play('bell');
            onBegin(oaths, land);
          }}
        />
      )}
    </div>
  );
}
