// A hero's line, or a master's, over their head (ui/barks.ts); it follows them until it fades. Never over
// the count of a boss's announced move: above it, or at the boss's feet where there is no room above.
import { useEffect, useRef, type RefObject } from 'react';
import type { World } from '../../render/scene/world';
import { useVoice } from '../../game/voice';
import { t } from '../../i18n';
import { barkMs, type Bark } from '../barks';

export function Bubble({ bark, world }: { bark: Bark; world: RefObject<World | null> }) {
  const ref = useRef<HTMLDivElement>(null);
  useVoice(bark.key, { through: true, polite: !bark.foe, id: bark.id });
  useEffect(() => {
    let frame = 0;
    const follow = () => {
      frame = requestAnimationFrame(follow);
      const el = ref.current;
      const at = world.current?.speechOf(bark.foe ? `monster:${bark.foe}` : `hero:${bark.hero}`);
      if (!el) return;
      el.style.visibility = at ? 'visible' : 'hidden';
      if (!at) return;
      // within the screen, clear of the edges
      const half = el.offsetWidth / 2 + 8;
      const box = el.offsetParent!.getBoundingClientRect();
      const x = Math.max(half, Math.min(box.width - half, at.x));
      const least = el.offsetHeight + 70;
      const under = Boolean(bark.foe) && at.y < least;
      el.dataset.under = String(under);
      el.style.transform = under ? `translate(${x}px, ${at.under + 12}px) translate(-50%, 0)` : `translate(${x}px, ${Math.max(least, at.y)}px) translate(-50%, -100%)`;
      el.style.setProperty('--tail', `${at.x - x}px`);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [bark, world]);
  return (
    <div ref={ref} className="pointer-events-none absolute top-0 left-0 z-20 w-max max-w-[min(15.625rem,64vw)]" style={{ visibility: 'hidden' }} role="status">
      <div key={bark.id} className="hero-bubble" style={{ animationDuration: `${barkMs(t(bark.key))}ms` }}>
        {t(bark.key)}
      </div>
    </div>
  );
}
