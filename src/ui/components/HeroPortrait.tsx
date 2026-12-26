import { rem } from '../forge/rem';
import { useEffect, useState } from 'react';
import type { HeroClass } from '../../engine/types';
import { getPortrait, onPortraits } from '../../render/portraits';
import { Crest } from './art';

/** A portrait rendered from the 3D model (falls back to the crest until it is ready), set in a frame (forge/parts.tsx). */
export function HeroPortrait({ cls, size = 56, dim }: { cls: HeroClass; size?: number; dim?: boolean }) {
  const [src, setSrc] = useState(() => getPortrait(cls));
  useEffect(() => onPortraits(() => setSrc(getPortrait(cls))), [cls]);
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center overflow-hidden"
      style={{ width: rem(size), height: rem(size), filter: dim ? 'grayscale(1) brightness(0.55)' : undefined }}
      aria-hidden="true"
    >
      {src ? <img src={src} alt="" className="h-full w-full object-cover" draggable={false} /> : <Crest cls={cls} size={size * 0.8} />}
    </span>
  );
}
