// The items' and valuables' pictures, rendered in Blender (blender/items.py) to public/items/<id>.webp.
import type { CSSProperties } from 'react';
import { GRADE_COLOR, gradeOf, isGreat } from '../../content/finds/grades';
import { GradePips } from './grade';
import { Icon } from './icons';
import { frameOf, rem } from './rem';
import { catalogueUrl } from '../../lib/catalogueUrl';
import type { FindId } from '../../content/finds/finds';
import type { Goods, ItemId, TrinketId, ValuableId } from '../../engine/types';

const BASE = import.meta.env.BASE_URL;

export const itemPicture = (id: ItemId | TrinketId | ValuableId) => `${BASE}items/${id}.webp`;

const findPicture = (id: FindId) => catalogueUrl(`relics/${id}.webp`);

/** A find's picture in a socket, framed in its grade's colour with as many pips. `awake`: a relic whose second power has woken; `unknown`: only its outline. */
export function FindArt({ id, size = 56, awake, unknown }: { id: FindId; size?: number; awake?: boolean; unknown?: boolean }) {
  const grade = gradeOf(id);
  return (
    <span className={`f-socket f-item f-graded ${isGreat(id) ? 'is-great' : ''} ${awake ? 'is-awake' : ''} ${unknown ? 'is-unknown' : ''} relative inline-flex shrink-0 items-center justify-center`} style={{ width: rem(size), height: rem(size), '--fw': frameOf(size), '--grade': GRADE_COLOR[grade] } as CSSProperties}>
      <img src={findPicture(id)} alt="" style={{ width: rem(size - 6), height: rem(size - 6) }} loading="lazy" decoding="async" draggable={false} className="pointer-events-none select-none" />
      <span className="f-grade-frame">
        <GradePips grade={grade} size={Math.min(10, Math.max(5, size * 0.13))} />
      </span>
      {awake && <Icon name="spark" size={Math.max(12, size * 0.26)} className="absolute -top-1 -right-1 z-[2] text-[#ffe9a8]" />}
    </span>
  );
}

/** An item's picture in a socket. Decorative: the item's name is always written next to it. */
export function ItemArt({ id, size = 56, className = '' }: { id: ItemId | TrinketId | ValuableId; size?: number; className?: string }) {
  return (
    <span className={`f-socket f-item relative inline-flex shrink-0 items-center justify-center ${className}`} style={{ width: rem(size), height: rem(size), '--fw': frameOf(size) } as CSSProperties}>
      <img src={itemPicture(id)} alt="" style={{ width: rem(size - 6), height: rem(size - 6) }} loading="lazy" decoding="async" draggable={false} className="pointer-events-none select-none" />
    </span>
  );
}

/** The picture of anything a trader deals in. */
export const GoodsArt = ({ goods, size }: { goods: Goods; size: number }) =>
  'find' in goods ? <FindArt id={goods.find} size={size} /> : <ItemArt id={'item' in goods ? goods.item : goods.valuable} size={size} />;
