// What this device is at the table: the whole game, a phone's worth of it beside a shared screen, or that screen.
import { audio } from '../../game/audio';
import { t } from '../../i18n';
import type { Role } from '../../table/protocol';
import { Icon, type IconName } from '../forge/icons';
import { Page } from './parts';

const ICON: Record<Role, IconName> = { classic: 'swords', pad: 'hand', display: 'eye' };

export function RolePage({ now, onPick, onBack }: { now: Role | null; onPick(role: Role): void; onBack?(): void }) {
  // (on a phone the shared screen is the least likely)
  const roles: Role[] = matchMedia('(pointer: coarse)').matches ? ['classic', 'pad', 'display'] : ['classic', 'display', 'pad'];
  return (
    <Page kicker={t('lan.kicker')} title={t('lan.role.title')} onBack={onBack}>
      <ul className="flex flex-col gap-2.5">
        {roles.map((role) => (
          <li key={role}>
            <button
              className={`f-choice flex min-h-[4.75rem] w-full items-center gap-4 px-4 py-3 text-left ${role === now ? 'is-on' : ''}`}
              onClick={() => {
                audio.play('select');
                onPick(role);
              }}
            >
              <Icon name={ICON[role]} size={28} className="shrink-0 text-[#e8b264]" />
              <span className="min-w-0">
                <span className="block font-display text-[1.05rem] leading-tight font-bold text-[#f0dcb4]">{t(`lan.role.${role}`)}</span>
                <span className="mt-1 block text-[0.9rem] leading-snug text-[#cdbb98]">{t(`lan.role.${role}.text`)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Page>
  );
}
