import { rem } from '../forge/rem';
import { useState } from 'react';
import type { HeroClass } from '../../engine/types';
import { portraitUrl } from '../../lib/portraitUrl';
import { Crest } from './art';

/** A hero's face (their crest if it cannot be had), set in a frame (forge/parts.tsx). */
export function HeroPortrait({ cls, size = 56, dim }: { cls: HeroClass; size?: number; dim?: boolean }) {
  const [failed, setFailed] = useState(false);
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center overflow-hidden"
      style={{ width: rem(size), height: rem(size), filter: dim ? 'grayscale(1) brightness(0.55)' : undefined }}
      aria-hidden="true"
    >
      {failed ? <Crest cls={cls} size={size * 0.8} /> : <img src={portraitUrl(cls)} alt="" className="h-full w-full object-cover" draggable={false} onError={() => setFailed(true)} />}
    </span>
  );
}
