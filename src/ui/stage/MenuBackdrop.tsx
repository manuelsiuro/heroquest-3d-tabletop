import { useEffect, useRef, useState } from 'react';
import { useSettings } from '../../game/settings';
import { createTitleScene } from '../../render/title';
import { menuStage } from './menuStage';

/**
 * The 3D menu scene behind the title, company, campaign, market and results screens. It
 * stays mounted while the player moves between them, so the camera glides from stage to
 * stage instead of cutting. A fresh canvas per quality, because the old scene releases its
 * WebGL context.
 */
export function MenuBackdrop() {
  const settings = useSettings();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  const scene = useRef<ReturnType<typeof createTitleScene> | null>(null);

  useEffect(() => {
    if (!canvas.current) return;
    try {
      const q = settings.quality === 'auto' ? (matchMedia('(pointer: coarse)').matches ? 'medium' : 'high') : settings.quality;
      const s = createTitleScene(canvas.current, { reducedMotion: settings.reducedMotion, quality: q });
      scene.current = s;
      setFailed(false);
      menuStage.attach(s);
    } catch {
      setFailed(true);
    }
    const ro = new ResizeObserver(() => scene.current?.resize());
    ro.observe(canvas.current);
    return () => {
      ro.disconnect();
      if (scene.current) menuStage.detach(scene.current);
      scene.current?.dispose();
      scene.current = null;
    };
    // the scene is rebuilt only on quality change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.quality]);

  useEffect(() => {
    scene.current?.setReducedMotion(settings.reducedMotion);
  }, [settings.reducedMotion]);

  return (
    <div className="absolute inset-0 bg-ink" aria-hidden="true">
      <canvas key={settings.quality} ref={canvas} className="absolute inset-0 h-full w-full" />
      {failed && <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_60%_40%,#3a1c0c_0%,#0b0a09_70%)]" />}
    </div>
  );
}
