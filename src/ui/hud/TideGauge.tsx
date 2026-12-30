import { uiScale } from '../forge/rem';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DREAD, dreadLevelOf } from '../../content/dread';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { tr } from '../text';
import { useTransient } from '../components/hooks';
import { TIDE_COLORS, TIDE_EFFECTS, TIDE_FALLS, tideBands, tideChange, tideRises } from '../tide';

const SIZE = 40;
const R = 14;
const GAP = 0.022;

/** An arc of the ring from fraction a to b (clockwise from the top). */
function arc(a: number, b: number): string {
  const p = (f: number) => {
    const th = f * Math.PI * 2 - Math.PI / 2;
    return `${(SIZE / 2 + R * Math.cos(th)).toFixed(2)} ${(SIZE / 2 + R * Math.sin(th)).toFixed(2)}`;
  };
  return `M ${p(a)} A ${R} ${R} 0 ${b - a > 0.5 ? 1 : 0} 1 ${p(b)}`;
}

/** The ring: one band per level, split at the thresholds, burning as far as the tide has risen. */
function Ring({ value }: { value: number }) {
  const level = dreadLevelOf(value);
  return (
    <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} className="absolute inset-0" aria-hidden="true">
      {tideBands(value).map((b) => {
        const a = b.from + GAP / 2;
        const z = b.to - GAP / 2;
        return (
          <g key={b.level}>
            <path d={arc(a, z)} fill="none" stroke="#0b0908" strokeWidth={5} strokeLinecap="butt" />
            <path d={arc(a, z)} fill="none" stroke="#3a3029" strokeWidth={3} strokeLinecap="butt" />
            {b.fill > 0 && (
              <path
                d={arc(a, a + (z - a) * b.fill)}
                fill="none"
                stroke={TIDE_COLORS[b.level]}
                strokeWidth={3.4}
                strokeLinecap="butt"
                style={{ filter: `drop-shadow(0 0 ${level >= 2 ? 3 : 2}px ${TIDE_COLORS[b.level]})` }}
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** Each level's sign, beside its name. */
const TIDE_MARK = ['○', '◔', '◑', '▲'] as const;

/**
 * The Ash Tide meter for the top bar: a forged ring with the level in its centre (and, on desktops,
 * the level's name). Tap or hover for what the level does and what pushes the tide back.
 */
export function TideGauge({ value, onOpen }: { value: number; onOpen?(): void }) {
  useLang();
  const level = dreadLevelOf(value);
  const [open, setOpen] = useState<null | 'hover' | 'pinned'>(null);
  const [anim, setAnim] = useTransient<{ kind: 'pulse' | 'flare'; id: number }>((a) => (a.kind === 'flare' ? 1700 : 700));
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const prev = useRef(value);

  // a pulse when the tide moves, a red flare when it reaches a new level
  useEffect(() => {
    const kind = tideChange(prev.current, value);
    prev.current = value;
    if (kind !== 'none') setAnim({ kind, id: Date.now() });
  }, [value, setAnim]);

  // the popover hangs under the ring, kept on screen
  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const place = () => {
      const r = btn.current!.getBoundingClientRect();
      const width = Math.min(320 * uiScale(), window.innerWidth - 16);
      const left = Math.max(8, Math.min(window.innerWidth - width - 8, r.left + r.width / 2 - width / 2));
      setPos({ top: r.bottom + 10, left, width });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [open]);

  // a pinned popover closes on a tap elsewhere or on Escape
  useEffect(() => {
    if (open !== 'pinned') return;
    const down = (e: PointerEvent) => {
      const n = e.target as Node;
      if (btn.current?.contains(n) || pop.current?.contains(n)) return;
      setOpen(null);
    };
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Escape') setOpen(null);
    };
    document.addEventListener('pointerdown', down);
    window.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', down);
      window.removeEventListener('keydown', key);
    };
  }, [open]);

  const name = t(`dread.level${level}`);
  const label = t('hud.tide', { value, max: DREAD.max, level: name });
  const color = TIDE_COLORS[level];

  return (
    <>
      <button
        ref={btn}
        className="pointer-events-auto flex min-h-11 min-w-11 shrink-0 items-center gap-2 rounded-full text-left max-lg:justify-center outline-none focus-visible:drop-shadow-[0_0_6px_rgba(255,140,50,0.9)]"
        aria-label={label}
        aria-expanded={open != null}
        aria-haspopup="dialog"
        onClick={() => {
          setOpen((o) => (o === 'pinned' ? null : 'pinned'));
          onOpen?.();
        }}
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') setOpen((o) => o ?? 'hover');
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') setOpen((o) => (o === 'hover' ? null : o));
        }}
      >
        <span
          key={anim?.id ?? 0}
          className={`f-medal relative !h-10 !w-10 ${anim?.kind === 'flare' ? 'f-tide-flare' : anim?.kind === 'pulse' ? 'f-tide-pulse' : ''}`}
          style={level >= 3 ? { filter: `drop-shadow(0 0 6px ${color})` } : undefined}
        >
          <Ring value={value} />
          <span className="f-num relative text-[0.95rem] leading-none" style={{ color, textShadow: `0 0 8px ${color}` }}>
            {level}
          </span>
        </span>
        {/* desktops: the level’s name beside the ring */}
        <span className="hidden min-w-0 flex-col leading-tight lg:flex">
          <span className="f-kicker !text-[0.66rem] !tracking-[0.2em]">{t('dread.name')}</span>
          <span className="f-title text-[0.82rem]" style={{ color }}>
            <span aria-hidden="true" className="mr-1">{TIDE_MARK[level]}</span>
            {name}{' '}
            <span className="f-num text-[0.72rem] text-[#a9987a]">
              {value}/{DREAD.max}
            </span>
          </span>
        </span>
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={pop}
            role={open === 'pinned' ? 'dialog' : 'tooltip'}
            aria-label={t('dread.name')}
            className={`forge-ui f-plate anim-fade fixed z-40 px-4 py-3 text-[0.86rem] leading-snug text-[#e6d6b8] ${open === 'hover' ? 'pointer-events-none' : ''}`}
            style={{ top: pos.top, left: pos.left, width: pos.width }}
          >
            <p className="flex items-baseline gap-2">
              <span className="f-title flex-1 text-[0.95rem]">{t('dread.name')}</span>
              <span className="f-num text-[0.9rem]" style={{ color }}>
                {value}/{DREAD.max}
              </span>
            </p>
            <p className="f-title mb-2 text-[0.82rem]" style={{ color }}>
              {t('hud.tide.level', { n: level })} · {name}
            </p>
            <ul className="mb-2 flex flex-col gap-1">
              {TIDE_EFFECTS.map((e) => {
                const on = level >= e.level;
                return (
                  <li key={e.effect} className={`flex items-start gap-2 ${on ? '' : 'opacity-75'}`}>
                    <span className="f-num w-7 shrink-0 text-right text-[0.78rem]" style={{ color: on ? TIDE_COLORS[e.level] : '#8f8068' }}>
                      {e.from}+
                    </span>
                    <span className={on ? 'text-[#f0dcb4]' : ''}>{tr(e.text)}</span>
                  </li>
                );
              })}
            </ul>
            <p className="f-kicker !text-[0.66rem] !tracking-[0.2em]">{t('hud.tide.rises')}</p>
            <p className="mb-2 text-[0.82rem] text-[#cdbb98]">{tr(tideRises())}</p>
            <p className="f-kicker !text-[0.66rem] !tracking-[0.2em]">{t('hud.tide.falls')}</p>
            <ul className="grid grid-cols-[auto_1fr] gap-x-2 text-[0.82rem] text-[#cdbb98]">
              {TIDE_FALLS.map((f) => (
                <li key={f.key} className="contents">
                  <span className="f-num text-right text-[#9fd0ff]">−{f.n}</span>
                  <span>{t(f.key)}</span>
                </li>
              ))}
            </ul>
          </div>,
          document.body,
        )}
    </>
  );
}
