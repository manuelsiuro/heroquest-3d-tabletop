// One line of a find's card that opens on what is behind it.
import { useState, type ReactNode } from 'react';
import { audio } from '../../game/audio';
import { Icon, type IconName } from '../forge/icons';

export function Fold({ icon, head, children }: { icon: IconName; head: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-1 w-full max-w-md text-left">
      <button
        className="f-choice flex min-h-11 w-full items-center gap-2 px-2.5 py-1 text-left text-[0.8rem] leading-tight text-[#e3d3b4]"
        aria-expanded={open}
        onClick={() => {
          audio.play('click');
          setOpen(!open);
        }}
      >
        <Icon name={icon} size={15} className="shrink-0 text-[#e8c27a]" />
        <span className="min-w-0 flex-1">{head}</span>
        <Icon name="chevron" size={13} className={`shrink-0 text-[#a8977a] ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="flex flex-col gap-1 px-2.5 pt-1.5 pb-1 text-[0.8rem] leading-snug text-[#cdbb98]">{children}</div>}
    </div>
  );
}
