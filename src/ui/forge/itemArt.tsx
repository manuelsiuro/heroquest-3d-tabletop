// The items' and valuables' pictures, rendered in Blender (blender/items.py) to public/items/<id>.webp.
import { rem } from './rem';
import { catalogueUrl } from '../../lib/catalogueUrl';
import type { FindId } from '../../content/finds/finds';
import type { Goods, ItemId, TrinketId, ValuableId } from '../../engine/types';

const BASE = import.meta.env.BASE_URL;

export const itemPicture = (id: ItemId | TrinketId | ValuableId) => `${BASE}items/${id}.webp`;

const findPicture = (id: FindId) => catalogueUrl(`relics/${id}.webp`);

/** A find's picture in a socket. */
export function FindArt({ id, size = 56 }: { id: FindId; size?: number }) {
  return (
    <span className="f-socket f-item relative inline-flex shrink-0 items-center justify-center" style={{ width: rem(size), height: rem(size) }}>
      <img src={findPicture(id)} alt="" style={{ width: rem(size - 6), height: rem(size - 6) }} loading="lazy" decoding="async" draggable={false} className="pointer-events-none select-none" />
    </span>
  );
}

/** An item's picture in a socket. Decorative: the item's name is always written next to it. */
export function ItemArt({ id, size = 56, className = '' }: { id: ItemId | TrinketId | ValuableId; size?: number; className?: string }) {
  return (
    <span className={`f-socket f-item relative inline-flex shrink-0 items-center justify-center ${className}`} style={{ width: rem(size), height: rem(size) }}>
      <img src={itemPicture(id)} alt="" style={{ width: rem(size - 6), height: rem(size - 6) }} loading="lazy" decoding="async" draggable={false} className="pointer-events-none select-none" />
    </span>
  );
}

/** The picture of anything a trader deals in. */
export const GoodsArt = ({ goods, size }: { goods: Goods; size: number }) =>
  'find' in goods ? <FindArt id={goods.find} size={size} /> : <ItemArt id={'item' in goods ? goods.item : goods.valuable} size={size} />;
