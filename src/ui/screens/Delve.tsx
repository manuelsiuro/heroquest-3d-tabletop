import { useEffect, useState } from 'react';
import { MUTATOR_DEFS } from '../../content/difficulty';
import { questById } from '../../content/quests';
import { DELVE_SIZE_IDS, delveId, type DelveSize } from '../../content/delve/spec';
import { DELVE_MUTATORS, type DelveMutator } from '../../engine/types';
import { audio } from '../../game/audio';
import { t, useLang } from '../../i18n';
import { Icon } from '../forge/icons';
import { ScreenHeader } from '../forge/screen';
import { useMenuStage } from '../stage/menuStage';

/** The sizes a player may choose (the stress maps and the shape gallery only on the developer's server). */
const SIZES: DelveSize[] = DELVE_SIZE_IDS.filter((s) => (s !== 'stress' && s !== 'colossal' && s !== 'shapes') || import.meta.env.DEV);
const FLOORS = [1, 2, 3];
const newSeed = () => String(1 + Math.floor(Math.random() * 999_999));
/** The typed seed as a number: digits only, 1 to 999 999 999 (an empty box gives 1). */
const seedOf = (text: string) => Math.max(1, Math.min(999_999_999, Number(text.replace(/\D/g, '')) || 1));

function Choice<T extends string | number>({ label, value, options, set }: { label: string; value: T; options: Array<[T, string]>; set(v: T): void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className="f-kicker !text-[0.62rem]">{label}</p>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
        {options.map(([v, text]) => (
          <button
            key={String(v)}
            role="radio"
            aria-checked={value === v}
            className={`f-choice min-h-11 min-w-11 px-4 text-center font-display text-[0.85rem] font-bold tracking-wide ${value === v ? 'is-on' : ''}`}
            onClick={() => {
              audio.play('click');
              set(v);
            }}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

/** The Deep Vaults: generated floors beside the campaign. Size, number of floors and seed, then down the stair. */
export function DelveScreen(props: { onBegin(questId: string, mutators?: DelveMutator[]): void; onBack(): void; onArmory?(): void }) {
  useLang();
  useMenuStage('gate');
  const [size, setSize] = useState<DelveSize>('long');
  const [floors, setFloors] = useState(3);
  const [mutators, setMutators] = useState<DelveMutator[]>([]);
  const toggleMutator = (m: DelveMutator) => {
    audio.play('click');
    setMutators((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m]));
  };
  // the box keeps what is typed (it may be empty for a moment); the number is read on the way down
  const [seed, setSeed] = useState(newSeed);
  return (
    <div className="forge-ui pointer-events-none relative flex h-full w-full flex-col">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_40%,rgba(8,6,5,0.35)_20%,rgba(8,6,5,0.85)_80%)]" />
      <div className="relative px-4">
        <ScreenHeader kicker={t('delve.kicker')} title={t('delve.title')} onBack={props.onBack} />
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-3" style={{ paddingBottom: 'calc(var(--safe-bottom) + 14px)' }}>
        <article className="f-panel anim-rise pointer-events-auto flex max-h-full w-full max-w-lg min-h-0 flex-col [--fw:20px]">
          <div className="scroll-y flex min-h-0 flex-1 flex-col gap-4 px-5 pt-7 pb-2 [@media(max-height:520px)]:gap-2.5 [@media(max-height:520px)]:pt-5">
            <div className="f-sheet px-4 py-3 [@media(max-height:520px)]:hidden">
              <p className="text-[0.98rem] leading-relaxed">{t('delve.intro')}</p>
            </div>
            <div className="flex flex-wrap items-start gap-x-6 gap-y-4 [@media(max-height:520px)]:gap-y-2.5">
              <div className="flex flex-col gap-1">
                <Choice<DelveSize> label={t('delve.size')} value={size} options={SIZES.map((s) => [s, t(`delve.size.${s}`)])} set={setSize} />
                <p className="mt-1 text-[0.88rem] text-[#cdbb98] italic [@media(max-height:520px)]:hidden">{t(`delve.size.${size}.desc`)}</p>
              </div>
              <Choice<number> label={t('delve.floors')} value={floors} options={FLOORS.map((n) => [n, String(n)])} set={setFloors} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="f-kicker !text-[0.62rem]" htmlFor="delve-seed">
                {t('delve.seed')}
              </label>
              <div className="flex gap-2">
                <input
                  id="delve-seed"
                  className="f-num min-h-11 w-36 rounded-sm border border-[rgba(200,160,110,0.3)] bg-[rgba(10,8,7,0.6)] px-3 text-[1rem] text-[#eadbbf]"
                  inputMode="numeric"
                  value={seed}
                  onChange={(e) => setSeed(e.target.value.replace(/\D/g, '').slice(0, 9))}
                  onBlur={() => setSeed(String(seedOf(seed)))}
                />
                <button className="f-btn" onClick={() => setSeed(newSeed())}>
                  <Icon name="dice" size={18} />
                  {t('delve.reroll')}
                </button>
              </div>
              <p className="text-[0.82rem] text-[#a8977a] italic [@media(max-height:520px)]:hidden">{t('delve.seedHint')}</p>
            </div>
            <fieldset className="flex flex-col gap-1.5">
              <legend className="f-kicker !text-[0.62rem]">{t('mutator.label')}</legend>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                {DELVE_MUTATORS.map((m) => {
                  const on = mutators.includes(m);
                  const pct = Math.round(MUTATOR_DEFS[m].rewardBonus * 100);
                  return (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={on}
                      className={`f-choice flex flex-col items-start gap-0.5 px-2.5 py-2 text-left ${on ? 'is-on' : ''}`}
                      onClick={() => toggleMutator(m)}
                    >
                      <span className="flex w-full items-center justify-between gap-1 font-display text-[0.76rem] font-bold">
                        <span>{t(`mutator.${m}`)}</span>
                        <span className="f-num text-[0.68rem] text-[#e8c27a]">{t('mutator.bonus', { pct })}</span>
                      </span>
                      <span className="text-[0.72rem] leading-snug text-[#cdbb98]">{t(`mutator.${m}.desc`)}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </div>
          <div className="flex flex-wrap gap-2 px-5 pt-1 pb-4">
            {props.onArmory && (
              <button className="f-btn !min-h-[52px]" onClick={props.onArmory}>
                <Icon name="shield" size={18} />
                {t('campaign.armory')}
              </button>
            )}
            <button
              className="f-btn f-btn-ember flex-1 !min-h-[52px] text-[1.02rem]"
              onClick={() => props.onBegin(delveId({ size, floors, floor: 0, seed: seedOf(seed) }), mutators.length ? mutators : undefined)}
              data-autofocus
            >
              <Icon name="forward" size={18} />
              {t('delve.begin')}
            </button>
          </div>
        </article>
      </div>
    </div>
  );
}

/**
 * The stair between two floors: a short dark screen while the next floor is made (the generator
 * takes a few milliseconds; the pause is for the feel of going down), then the floor starts.
 */
export function DescendScreen(props: { questId: string; floor: number; floors: number; onReady(): void }) {
  useLang();
  const { questId, onReady } = props;
  useEffect(() => {
    // made now (questById keeps it), so the game screen opens at once
    const t0 = performance.now();
    questById(questId);
    const id = window.setTimeout(onReady, Math.max(0, 1400 - (performance.now() - t0)));
    return () => window.clearTimeout(id);
  }, [questId, onReady]);
  return (
    <div className="forge-ui relative flex h-full w-full flex-col items-center justify-center gap-3 bg-[#050405] px-4 text-center" role="status" aria-live="polite">
      <Icon name="flame" size={34} className="text-[#ff9a4a]" />
      <p className="f-kicker">{t('delve.descending')}</p>
      <h1 className="f-title text-[2rem] sm:text-[2.6rem]">{t('delve.loading', { floor: props.floor, floors: props.floors })}</h1>
      <p className="text-[1rem] text-[#cdbb98] italic">{t('delve.loadingHint')}</p>
    </div>
  );
}
