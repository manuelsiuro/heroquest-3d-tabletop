// The land's map behind the last pages, as the company leaves it: every road open, no cloud, and
// the view on the place that is told of. Where the map cannot be drawn there is an ember-dark ground.
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { PlaceId } from '../../content/world/places';
import type { RegionId } from '../../content/world/region';
import { REGIONS } from '../../content/world/regions';
import { useSettings } from '../../game/settings';
import { createValeMap, type ValeMap } from '../../render/vale/valeMap';

/** How far off the view stands: from a place, and at the end (a tall screen is narrow, so further). */
const FAR = { place: { wide: 8, tall: 13 }, all: { wide: 17, tall: 26 } };

export function ValeBackdrop({ region = 'vale', at, watch, facts, all, panel }: { region?: RegionId; at: PlaceId; watch: number; facts: readonly string[]; /** From as far off as it goes. */ all?: boolean; /** What lies over the map. */ panel: RefObject<HTMLElement | null> }) {
  const { quality, reducedMotion } = useSettings();
  const canvas = useRef<HTMLCanvasElement>(null);
  const map = useRef<ValeMap | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = canvas.current!;
    const lay = () => {
      const p = panel.current;
      const tall = el.clientWidth / Math.max(1, el.clientHeight) < 0.9;
      if (p) map.current?.inset(tall ? 0 : p.offsetWidth, tall ? p.offsetHeight : 0);
      map.current?.resize();
    };
    try {
      map.current = createValeMap(el, {
        region,
        quality: quality === 'auto' ? (matchMedia('(pointer: coarse)').matches ? 'medium' : 'high') : quality,
        auto: quality === 'auto',
        reducedMotion,
        onPick: () => {},
        onLabel: () => {},
      });
      setFailed(false);
    } catch (e) {
      console.warn('vale map', e);
      setFailed(true);
    }
    const ro = new ResizeObserver(lay);
    ro.observe(el);
    if (panel.current) ro.observe(panel.current);
    return () => {
      ro.disconnect();
      map.current?.dispose();
      map.current = null;
    };
    // a fresh map per land and quality only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [region, quality]);
  useEffect(() => map.current?.setReducedMotion(reducedMotion), [reducedMotion]);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const far = FAR[all ? 'all' : 'place'];
    m.show({ at, seen: Object.keys(REGIONS[region].places) as PlaceId[], watch, facts, way: [], bare: true });
    m.focus(at, far[window.innerWidth / window.innerHeight < 0.9 ? 'tall' : 'wide']);
  }, [region, at, watch, facts, all, quality]);

  return (
    <div className="absolute inset-0 bg-ink" aria-hidden="true">
      <canvas key={`${region}${quality}`} ref={canvas} className="pointer-events-none absolute inset-0 h-full w-full" />
      {failed && <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_60%_40%,#3a1c0c_0%,#0b0a09_70%)]" />}
    </div>
  );
}
