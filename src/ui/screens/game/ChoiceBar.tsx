// The question over the action bar when one order could mean several things.
import type { Action } from '../../../engine/types';
import { t } from '../../../i18n';
import { Icon } from '../../forge/icons';
import { AskBar } from '../../hud/ConfirmBar';
import type { DisambigOption } from './disambiguate';

export function ChoiceBar({ choices, onHover, onPick, onClose }: { choices: DisambigOption[]; onHover(tile: number | null): void; onPick(a: Action): void; onClose(): void }) {
  return (
    <AskBar label={t('hud.chooseTarget')} column>
      <div className="flex items-center justify-between gap-3">
        <span className="f-kicker !text-[0.66rem]">{t('hud.chooseTarget')}</span>
        <button className="f-ghost" aria-label={t('hud.cancel')} onClick={onClose}>
          <Icon name="close" size={15} />
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {choices.map((opt, i) => (
          <button
            key={opt.id}
            autoFocus={i === 0}
            className="f-btn !min-h-11 !px-3 !text-[0.8rem]"
            onMouseEnter={() => onHover(opt.tile)}
            onMouseLeave={() => onHover(null)}
            onClick={() => {
              onClose();
              onPick(opt.action);
            }}
          >
            <span className="text-[#e8c27a]">{opt.dir}</span>
            <span>{opt.label}</span>
          </button>
        ))}
      </div>
    </AskBar>
  );
}
