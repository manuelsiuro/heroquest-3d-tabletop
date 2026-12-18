// The Armory items' (and the Deep Vaults' valuables') pictures, rendered in Blender (blender/items.py) to public/items/<id>.webp.
import type { ItemId, TrinketId, ValuableId } from '../../engine/types';

const BASE = import.meta.env.BASE_URL;

export const itemPicture = (id: ItemId | TrinketId | ValuableId) => `${BASE}items/${id}.webp`;

/** An item's picture in a socket. Decorative: the item's name is always written next to it. */
export function ItemArt({ id, size = 56, className = '' }: { id: ItemId | TrinketId | ValuableId; size?: number; className?: string }) {
  return (
    <span className={`f-socket f-item relative inline-flex shrink-0 items-center justify-center ${className}`} style={{ width: size, height: size }}>
      <img src={itemPicture(id)} alt="" width={size - 6} height={size - 6} loading="lazy" decoding="async" draggable={false} className="pointer-events-none select-none" />
    </span>
  );
}
