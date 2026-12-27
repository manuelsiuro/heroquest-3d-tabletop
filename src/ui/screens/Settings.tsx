import { useRef, useState } from 'react';
import { LANG_SETTINGS, QUALITY_SETTINGS, TEXT_SIZES, QualitySetting, Settings, reloadSettings, resetSettings, updateSettings, useSettings } from '../../game/settings';
import { resetProgress } from '../../game/saves';
import { exportSaveData, importSaveData } from '../../game/transfer';
import { t, useLang } from '../../i18n';
import { Confirm, Modal } from '../components/Modal';
import { audio } from '../../game/audio';
import { useVoicesExist } from '../../game/voice';
import { OFFLINE_MB } from '../../lib/catalogueUrl';
import { downloadOfflinePack } from '../pwa';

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

/** A volume from 0 to 1; `onRelease` plays a sample when the thumb is let go. */
function Slider({ id, value, set, onRelease }: { id: string; value: number; set(v: number): void; onRelease?(): void }) {
  return (
    <input
      id={id}
      type="range"
      min={0}
      max={1}
      step={0.05}
      value={value}
      onChange={(e) => set(Number(e.target.value))}
      onPointerUp={onRelease}
      className="f-range w-36"
      style={{ '--v': `${value * 100}%` } as React.CSSProperties}
    />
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
          className={`f-choice min-h-11 px-3 text-center font-display text-[0.78rem] font-bold tracking-wide ${value === v ? 'is-on' : ''}`}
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
  const voiced = useVoicesExist();
  const [confirm, setConfirm] = useState(false);
  const [done, setDone] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (p: Partial<Settings>) => {
    updateSettings(p);
    audio.play('click');
  };
  const onExport = () => {
    const blob = new Blob([exportSaveData()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ashen-vaults-save-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    // (some browsers read the file only after the click)
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    audio.play('click');
  };
  const onImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const text = await f.text();
    const result = importSaveData(text);
    if (result === 'ok') {
      reloadSettings();
      setSaveMsg(t('settings.importOk'));
      audio.play('buy');
      onReset();
    } else {
      setSaveMsg(t(result === 'full' ? 'settings.importFull' : result === 'version' ? 'settings.importOld' : 'settings.importFail'));
      audio.play('error');
    }
  };
  if (confirm)
    return (
      <Confirm
        title={t('settings.reset')}
        text={t('settings.resetConfirm')}
        yes={t('settings.reset')}
        onNo={() => setConfirm(false)}
        onYes={() => {
          resetProgress();
          setConfirm(false);
          setDone(true);
          onReset();
        }}
      />
    );
  return (
    <Modal title={t('settings.title')} onClose={onClose}>
      <Row label={t('settings.language')} id="set-lang">
        <Segmented
          id="set-lang"
          value={s.lang}
          options={LANG_SETTINGS.map((v) => [v, t(`settings.lang.${v}`)])}
          set={(v) => set({ lang: v })}
        />
      </Row>
      <Row label={t('settings.textSize')} id="set-text">
        <Segmented id="set-text" value={s.textSize} options={TEXT_SIZES.map((v) => [v, t(`settings.textSize.${v}`)])} set={(v) => set({ textSize: v })} />
      </Row>
      <Row label={t('settings.quality')} id="set-q">
        <Segmented<QualitySetting>
          id="set-q"
          value={s.quality}
          options={QUALITY_SETTINGS.map((v) => [v, t(`settings.quality.${v}`)])}
          set={(v) => set({ quality: v })}
        />
      </Row>
      <Row label={t('settings.music')} id="set-music">
        <Slider id="set-music" value={s.music} set={(v) => updateSettings({ music: v })} />
      </Row>
      <Row label={t('settings.sfx')} id="set-sfx">
        <Slider id="set-sfx" value={s.sfx} set={(v) => updateSettings({ sfx: v })} onRelease={() => audio.play('hit')} />
      </Row>
      {voiced && (
        <Row label={t('settings.voice')} id="set-voice">
          <Slider id="set-voice" value={s.voice} set={(v) => updateSettings({ voice: v })} />
        </Row>
      )}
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
      <Row label={t('settings.plans')} id="set-plans">
        <Toggle id="set-plans" on={s.plans} set={(v) => set({ plans: v })} />
      </Row>
      <Row label={t('settings.voices')} id="set-voices">
        <Toggle id="set-voices" on={s.voices} set={(v) => set({ voices: v })} />
      </Row>
      <Row label={t('settings.tapToConfirm')} id="set-tap-confirm">
        <Toggle id="set-tap-confirm" on={s.tapToConfirm} set={(v) => set({ tapToConfirm: v })} />
      </Row>
      <Row label={t('settings.strikeConfirm')} id="set-strike-confirm">
        <Toggle id="set-strike-confirm" on={s.strikeConfirm} set={(v) => set({ strikeConfirm: v })} />
      </Row>
      <div className="mt-3 border-t border-[rgba(200,160,110,0.14)] pt-3">
        <p className="f-kicker mb-2 !text-[0.66rem]">{t('settings.offline')}</p>
        <OfflinePack />
      </div>
      <div className="mt-3 border-t border-[rgba(200,160,110,0.14)] pt-3">
        <p className="f-kicker mb-2 !text-[0.66rem]">{t('settings.saveData')}</p>
        <div className="flex flex-wrap items-center gap-2">
          <button className="f-btn !min-h-11 !px-3 !text-[0.82rem]" onClick={onExport}>
            {t('settings.exportSave')}
          </button>
          <button className="f-btn !min-h-11 !px-3 !text-[0.82rem]" onClick={() => fileRef.current?.click()}>
            {t('settings.importSave')}
          </button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={onImportFile} />
          {saveMsg && <span className="text-[0.85rem] text-[#e8c27a]">{saveMsg}</span>}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[rgba(200,160,110,0.14)] pt-3">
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

/** Keeps everything a quest needs on the device, with its progress. */
function OfflinePack() {
  const [at, setAt] = useState<{ state: 'idle' | 'busy' | 'done' | 'fail'; done: number; total: number }>({ state: 'idle', done: 0, total: 0 });
  const start = async () => {
    setAt({ state: 'busy', done: 0, total: 0 });
    const ok = await downloadOfflinePack((p) => setAt({ state: p.done >= p.total ? (p.failed > 0 ? 'fail' : 'done') : 'busy', done: p.done, total: p.total }));
    if (!ok) setAt((prev) => (prev.state === 'done' ? prev : { ...prev, state: 'fail' }));
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button className="f-btn !min-h-11 !px-3 !text-[0.82rem]" disabled={at.state === 'busy'} onClick={start}>
        {at.state === 'busy' ? t('settings.offlineBusy', { done: at.done, total: at.total }) : t('settings.offlineBtn', { mb: OFFLINE_MB })}
      </button>
      {at.state === 'done' && <span className="text-[0.85rem] text-[#9fd08a]">{t('settings.offlineDone')}</span>}
      {at.state === 'fail' && <span className="text-[0.85rem] text-[#ff9c86]">{t('settings.offlineFail')}</span>}
    </div>
  );
}
