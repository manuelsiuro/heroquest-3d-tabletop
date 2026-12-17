import { useEffect, useState } from 'react';
import type { HeroClass } from '../../engine/types';
import { HEROES } from '../../content/heroes';
import { getPortrait, onPortraits } from '../../render/portraits';
import { Crest } from './art';

/** A portrait rendered from the 3D model (falls back to the crest until it is ready). */
/** `bare` drops the rounded tile, for portraits set in a frame (forge/parts.tsx). */
export function HeroPortrait({ cls, size = 56, dim, ring, bare }: { cls: HeroClass; size?: number; dim?: boolean; ring?: boolean; bare?: boolean }) {
  const [src, setSrc] = useState(() => getPortrait(cls));
  useEffect(() => onPortraits(() => setSrc(getPortrait(cls))), [cls]);
  const color = HEROES[cls].color;
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden ${bare ? '' : 'rounded-xl'}`}
      style={{
        width: size,
        height: size,
        background: bare ? undefined : `radial-gradient(circle at 50% 30%, ${color}66, #120d0a 75%)`,
        boxShadow: bare ? undefined : ring ? `0 0 0 2px #ffd08a, 0 0 16px ${color}` : `inset 0 0 0 1px rgba(201,166,107,0.35)`,
        filter: dim ? 'grayscale(1) brightness(0.55)' : undefined,
      }}
      aria-hidden="true"
    >
      {src ? <img src={src} alt="" className="h-full w-full object-cover" draggable={false} /> : <Crest cls={cls} size={size * 0.8} />}
    </span>
  );
}
