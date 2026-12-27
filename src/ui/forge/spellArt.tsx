// The spells' pictures, rendered in Blender (dev/renderSpells.py) to public/spells/<id>.webp.
import type { CSSProperties } from 'react';
import { frameOf, rem } from './rem';
import type { SpellId } from '../../engine/types';

const BASE = import.meta.env.BASE_URL;

export const spellPicture = (id: SpellId) => `${BASE}spells/${id}.webp`;

/** A spell's picture in a socket. Decorative: the spell's name is always written next to it. */
export function SpellArt({ id, size = 44, className = '' }: { id: SpellId; size?: number; className?: string }) {
  return (
    <span className={`f-socket f-item relative inline-flex shrink-0 items-center justify-center ${className}`} style={{ width: rem(size), height: rem(size), '--fw': frameOf(size) } as CSSProperties}>
      <img src={spellPicture(id)} alt="" style={{ width: rem(size - 6), height: rem(size - 6) }} loading="lazy" decoding="async" draggable={false} className="pointer-events-none select-none" />
    </span>
  );
}
