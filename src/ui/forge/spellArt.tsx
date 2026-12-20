// The spells' pictures, rendered in Blender (dev/renderSpells.py) to public/spells/<id>.webp.
import type { SpellId } from '../../engine/types';

const BASE = import.meta.env.BASE_URL;

export const spellPicture = (id: SpellId) => `${BASE}spells/${id}.webp`;

/** A spell's picture in a socket. Decorative: the spell's name is always written next to it. */
export function SpellArt({ id, size = 44, className = '' }: { id: SpellId; size?: number; className?: string }) {
  return (
    <span className={`f-socket f-item relative inline-flex shrink-0 items-center justify-center ${className}`} style={{ width: size, height: size }}>
      <img src={spellPicture(id)} alt="" width={size - 6} height={size - 6} loading="lazy" decoding="async" draggable={false} className="pointer-events-none select-none" />
    </span>
  );
}
