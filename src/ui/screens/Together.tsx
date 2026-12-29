// On the website: what playing together at home is, and the program that hosts a table. The site itself
// never looks for one: whoever joins opens the address their host shows.
import { programsFor, programUrl, PROGRAMS, type Program } from '../../lib/programs';
import { t } from '../../i18n';
import { Modal } from '../components/Modal';
import { Icon, type IconName } from '../forge/icons';

const WAYS: ReadonlyArray<{ id: 'classic' | 'tabletop'; icon: IconName }> = [
  { id: 'classic', icon: 'map' },
  { id: 'tabletop', icon: 'hand' },
];

export function Together({ onClose }: { onClose(): void }) {
  const own = programsFor(navigator.userAgent, navigator.maxTouchPoints);
  const link = (p: Program, look: string) => {
    const url = programUrl(p, location);
    return (
      url && (
        <a key={p} className={look} href={url} download>
          <Icon name="install" size={16} />
          {t(`together.get.${p}`)}
        </a>
      )
    );
  };
  const others = PROGRAMS.filter((p) => !own.includes(p));
  const known = programUrl(PROGRAMS[0], location) !== null;
  return (
    <Modal title={t('menu.together')} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p>{t('together.text')}</p>
        <ul className="flex flex-col gap-2">
          {WAYS.map(({ id, icon }) => (
            <li key={id} className="f-socket flex items-center gap-3 px-3 py-2">
              <Icon name={icon} size={22} className="shrink-0 text-[#d9a35a]" />
              <span className="leading-snug">
                <b className="block font-display text-[#f0dcb4]">{t(`together.${id}`)}</b>
                {t(`together.${id}.text`)}
              </span>
            </li>
          ))}
        </ul>
        <section className="flex flex-col gap-2">
          <h3 className="f-kicker">{t('together.get')}</h3>
          <p>{t(own.length ? 'together.how' : 'together.onComputer')}</p>
          {known ? (
            <>
              {own.length > 0 && <div className="flex flex-wrap gap-2">{own.map((p) => link(p, 'f-btn f-btn-ember !min-h-12 gap-2'))}</div>}
              <details open={!own.length} className="text-[0.9rem] text-[#cdbb98]">
                <summary className="flex min-h-11 cursor-pointer items-center underline">{t('together.others')}</summary>
                <div className="flex flex-wrap gap-2">{others.map((p) => link(p, 'f-btn !min-h-11 gap-2 !text-[0.8rem]'))}</div>
              </details>
              <p className="text-[0.86rem] leading-snug text-[#cdbb98]">{t('together.size')}</p>
            </>
          ) : (
            <p className="text-[#cdbb98] italic">{t('together.none')}</p>
          )}
        </section>
      </div>
    </Modal>
  );
}
