// A scenario from a file of the device: read and checked first, shown, and only then kept.
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ScenarioPack } from '../../scenario/pack';
import { keepPack, PACK_FILE_MAX, readPackFile } from '../../scenario/customScenarios';
import { audio } from '../../game/audio';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { Modal } from '../components/Modal';
import { Icon } from '../forge/icons';
import { said } from './words';

export function ImportPack({ has, onKept }: { /** The library has one of this id already. */ has(id: string): boolean; onKept(id: string): void }) {
  useLang();
  const file = useRef<HTMLInputElement>(null);
  const [read, setRead] = useState<ScenarioPack | null>(null);
  const [error, setError] = useState('');
  const refuse = (text: string) => {
    audio.play('error');
    setError(text);
  };
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setError('');
    if (f.size > PACK_FILE_MAX) return refuse(t('scenario.file.size', { mb: PACK_FILE_MAX / 1e6 }));
    const got = readPackFile(await f.text().catch(() => ''));
    if (got.pack) return setRead(got.pack);
    refuse(got.error === 'size' ? t('scenario.file.size', { mb: PACK_FILE_MAX / 1e6 }) : got.error === 'unplayable' ? t('scenario.file.unplayable') : `${t('scenario.file.broken')}${got.detail ? ` (${got.detail.slice(0, 200)})` : ''}`);
  };
  const keep = (pack: ScenarioPack) => {
    setRead(null);
    if (!keepPack(pack)) return refuse(t('scenario.file.full'));
    audio.play('buy');
    onKept(pack.id);
  };
  return (
    <div className="flex flex-col gap-1.5 p-1">
      <button className="f-btn w-full" onClick={() => file.current?.click()}>
        <Icon name="scroll" size={16} />
        {t('scenario.import')}
      </button>
      <input
        ref={file}
        type="file"
        accept="application/json,.json"
        className="hidden"
        aria-label={t('scenario.import')}
        onChange={(e) => {
          void onFile(e.target.files?.[0]);
          // (the same file may be picked again once it is mended)
          e.target.value = '';
        }}
      />
      {error && (
        <p className="px-1 text-[0.82rem] leading-snug break-words text-[#ff9c86]" role="alert">
          {error}
        </p>
      )}
      {read &&
        // out of the panel it stands in, whose frame would hold a fixed box inside it
        createPortal(
          <Modal
            title={said(read.title)}
            kicker={read.author || t('menu.customScenarios')}
            onClose={() => setRead(null)}
            footer={
              <>
                <button className="f-btn" onClick={() => setRead(null)}>
                  {t('menu.cancel')}
                </button>
                <button className="f-btn f-btn-ember" onClick={() => keep(read)} data-autofocus>
                  {t(has(read.id) ? 'scenario.replace' : 'scenario.keep')}
                </button>
              </>
            }
          >
            {said(read.description) && <p className="mb-3 text-[0.95rem] leading-relaxed whitespace-pre-line">{said(read.description)}</p>}
            <h3 className="f-kicker mb-1.5">{t('scenario.chapters', { n: read.chapters.length })}</h3>
            <ol className="flex flex-col gap-1">
              {read.chapters.map((c, i) => (
                <li key={i} className="f-socket flex items-center gap-2.5 px-3 py-1.5 text-[0.9rem]">
                  <span className="f-num text-[#d9a35a]">{i + 1}</span>
                  <span className="min-w-0 break-words">{said(c.i18n.title)}</span>
                </li>
              ))}
            </ol>
            {has(read.id) && <p className="mt-3 text-[0.88rem] text-[#ffb05a]">{t('scenario.replaceText')}</p>}
          </Modal>,
          document.body,
        )}
    </div>
  );
}
