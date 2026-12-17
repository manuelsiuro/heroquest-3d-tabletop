import { useState } from 'react';
import { QualitySetting, Settings, resetSettings, updateSettings, useSettings } from '../../game/settings';
import { resetProgress } from '../../game/storage';
import { t, useLang } from '../../i18n';
import { Modal } from '../components/Modal';
import { audio } from '../../game/audio';

function Row({ label, children, id }: { label: string; children: React.ReactNode; id: string }) {
  return (
    <div className="flex min-h-12 items-center gap-3 border-b border-[rgba(200,160,110,0.14)] py-2 last:border-0">
      <label htmlFor={id} id={`${id}-label`} className="flex-1 text-[0.98rem] text-[#e3d3b4]">
        {label}
      </label>
      {children}
    </div>
  );
}

function Toggle({ id, on, set, disabled }: { id: string; on: boolean; set(v: boolean): void; disabled?: boolean }) {
  return (
    <button
      id={id}
      disabled={disabled}
      role="switch"
      aria-checked={on}
      onClick={() => set(!on)}
      className="f-switch shrink-0"
    >
      <span />
    </button>
  );
}

function Segmented<T extends string>({ id, value, options, set }: { id: string; value: T; options: Array<[T, string]>; set(v: T): void }) {
  return (
    <div id={id} role="radiogroup" aria-labelledby={`${id}-label`} className="flex flex-wrap justify-end gap-1">
      {options.map(([v, label]) => (
        <button
          key={v}
          role="radio"
          aria-checked={value === v}
          className={`f-choice min-h-10 px-3 text-center font-display text-[0.78rem] font-bold tracking-wide ${value === v ? 'is-on' : ''}`}
          onClick={() => set(v)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function SettingsPanel({ onClose, onReset }: { onClose(): void; onReset(): void }) {
  useLang();
  const s = useSettings();
  const [confirm, setConfirm] = useState(false);
  const [done, setDone] = useState(false);
  const set = (p: Partial<Settings>) => {
    updateSettings(p);
    audio.play('click');
  };
  if (confirm)
    return (
      <Modal
        key="confirm"
        title={t('settings.reset')}
        onClose={() => setConfirm(false)}
        footer={
          <>
            <button className="f-btn" onClick={() => setConfirm(false)} data-autofocus>
              {t('menu.cancel')}
            </button>
            <button
              className="f-btn f-btn-danger"
              onClick={() => {
                resetProgress();
                setConfirm(false);
                setDone(true);
                onReset();
              }}
            >
              {t('settings.reset')}
            </button>
          </>
        }
      >
        <p>{t('settings.resetConfirm')}</p>
      </Modal>
    );
  return (
    <Modal title={t('settings.title')} onClose={onClose}>
      <Row label={t('settings.language')} id="set-lang">
        <Segmented
          id="set-lang"
          value={s.lang}
          options={[
            ['auto', t('settings.lang.auto')],
            ['en', t('settings.lang.en')],
            ['fr', t('settings.lang.fr')],
          ]}
          set={(v) => set({ lang: v })}
        />
      </Row>
      <Row label={t('settings.quality')} id="set-q">
        <Segmented<QualitySetting>
          id="set-q"
          value={s.quality}
          options={[
            ['auto', t('settings.quality.auto')],
            ['low', t('settings.quality.low')],
            ['medium', t('settings.quality.medium')],
            ['high', t('settings.quality.high')],
          ]}
          set={(v) => set({ quality: v })}
        />
      </Row>
      <Row label={t('settings.music')} id="set-music">
        <input id="set-music" type="range" min={0} max={1} step={0.05} value={s.music} onChange={(e) => updateSettings({ music: Number(e.target.value) })} className="f-range w-36" style={{ '--v': `${s.music * 100}%` } as React.CSSProperties} />
      </Row>
      <Row label={t('settings.sfx')} id="set-sfx">
        <input
          id="set-sfx"
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={s.sfx}
          onChange={(e) => updateSettings({ sfx: Number(e.target.value) })}
          onPointerUp={() => audio.play('hit')}
          className="f-range w-36"
          style={{ '--v': `${s.sfx * 100}%` } as React.CSSProperties}
        />
      </Row>
      <Row label={t('settings.mute')} id="set-mute">
        <Toggle id="set-mute" on={s.muted} set={(v) => set({ muted: v })} />
      </Row>
      <Row label={t('settings.speed')} id="set-speed">
        <Segmented
          id="set-speed"
          value={s.fast ? 'fast' : 'normal'}
          options={[
            ['normal', t('settings.speed.normal')],
            ['fast', t('settings.speed.fast')],
          ]}
          set={(v) => set({ fast: v === 'fast' })}
        />
      </Row>
      <Row label={t('settings.motion')} id="set-motion">
        <Toggle id="set-motion" on={s.reducedMotion} set={(v) => set({ reducedMotion: v })} />
      </Row>
      <Row label={t('settings.shake')} id="set-shake">
        <Toggle id="set-shake" on={s.shake && !s.reducedMotion} disabled={s.reducedMotion} set={(v) => set({ shake: v })} />
      </Row>
      <Row label={t('settings.colorblind')} id="set-shapes">
        <Toggle id="set-shapes" on={s.shapes} set={(v) => set({ shapes: v })} />
      </Row>
      <Row label={t('settings.coach')} id="set-coach">
        <Toggle id="set-coach" on={s.coach} set={(v) => set({ coach: v })} />
      </Row>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button className="f-btn f-btn-danger" onClick={() => setConfirm(true)}>
          {t('settings.reset')}
        </button>
        <button className="f-ghost !h-auto min-h-11 !w-auto shrink-0 px-3 font-display text-[0.85rem] font-bold tracking-wide whitespace-nowrap" onClick={resetSettings}>
          {t('settings.defaults')}
        </button>
        {done && <span className="text-[0.92rem] text-[#9fd08a]">{t('settings.resetDone')}</span>}
      </div>
    </Modal>
  );
}
