// "Look here": the place another player shows, pointed at for a few seconds.
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { World } from '../../../render/scene/world';
import { audio } from '../../../game/audio';
import { Icon } from '../../forge/icons';

const SHOWN = 5000;

export function SharedMark({ mark, world }: { mark: { x: number; y: number; name: string; colour: string }; world: RefObject<World | null> }) {
  const ref = useRef<HTMLDivElement>(null);
  const [up, setUp] = useState(true);
  const { x, y } = mark;
  useEffect(() => {
    audio.play('page');
    world.current?.focus(x, y);
    const end = setTimeout(() => setUp(false), SHOWN);
    let frame = 0;
    const follow = () => {
      frame = requestAnimationFrame(follow);
      const at = world.current?.tileOnScreen(x, y);
      if (!ref.current) return;
      ref.current.style.visibility = at ? 'visible' : 'hidden';
      if (at) ref.current.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -100%)`;
    };
    follow();
    return () => {
      clearTimeout(end);
      cancelAnimationFrame(frame);
    };
  }, [x, y, world]);
  if (!up) return null;
  return (
    <div ref={ref} className="forge-ui pointer-events-none absolute top-0 left-0 z-20 flex flex-col items-center" style={{ visibility: 'hidden' }} role="status">
      <span className="f-plate animate-bounce px-3 py-1 text-[0.85rem] font-bold" style={{ color: mark.colour }}>
        <Icon name="eye" size={14} className="mr-1 inline" />
        {mark.name}
      </span>
      <span className="h-5 w-0.5" style={{ background: mark.colour }} />
      <span className="size-3 rounded-full shadow-[0_0_0_3px_#140d08]" style={{ background: mark.colour }} />
    </div>
  );
}
