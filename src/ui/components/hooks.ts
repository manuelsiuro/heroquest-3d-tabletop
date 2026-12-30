// Small React hooks shared by the screens and the HUD.
import { useEffect, useLayoutEffect, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from 'react';
import { onOtherTab, type Shared } from '../../game/tabs';

/**
 * A value that clears itself `ms` after it is set (a toast, a caption, a flash). `ms` may depend on
 * the value; while `hold` is true the clock waits (it starts again when `hold` ends).
 */
export function useTransient<T>(ms: number | ((v: T) => number), hold = false): [T | null, Dispatch<SetStateAction<T | null>>] {
  const [value, setValue] = useState<T | null>(null);
  const msRef = useRef(ms);
  msRef.current = ms;
  useEffect(() => {
    if (value == null || hold) return;
    const d = msRef.current;
    const id = setTimeout(() => setValue(null), typeof d === 'function' ? d(value) : d);
    return () => clearTimeout(id);
  }, [value, hold]);
  return [value, setValue];
}

/** Publishes an element's height (plus `extra` px) as a CSS variable on the page while it is mounted. */
export function useCssVarHeight(ref: RefObject<HTMLElement | null>, name: `--${string}`, extra = 0) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement.style;
    const ro = new ResizeObserver(() => root.setProperty(name, `${el.offsetHeight + extra}px`));
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.removeProperty(name);
    };
  }, [ref, name, extra]);
}

/** A test on the window's size, kept up to date as the window resizes. */
export function useViewport(test: (width: number, height: number) => boolean): boolean {
  const testRef = useRef(test);
  testRef.current = test;
  const get = () => typeof window !== 'undefined' && testRef.current(window.innerWidth, window.innerHeight);
  const [v, setV] = useState(get);
  useEffect(() => {
    const on = () => setV(get());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return v;
}

/** A window keydown listener, subscribed once; it always runs the latest `onKey`. */
export function useWindowKeys(onKey: (e: KeyboardEvent) => void) {
  const ref = useRef(onKey);
  ref.current = onKey;
  useEffect(() => {
    const on = (e: KeyboardEvent) => ref.current(e);
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
}

/** Another tab played on with something this one plays too (game/tabs.ts); it always runs the latest `fn`. */
export function useOtherTab(fn: (what: Shared) => void) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => onOtherTab((what) => ref.current(what)), []);
}

/** A key typed into a field. */
export const inField = (e: KeyboardEvent): boolean => e.target instanceof HTMLElement && e.target.closest('input,textarea,select') !== null;

/** Not the screen's to take: a dialog is open. (A click on its plain text takes the focus out of it: it is not enough to look at where the key was pressed.) */
export const inFieldOrDialog = (e: KeyboardEvent): boolean => inField(e) || document.querySelector('[role="dialog"]') !== null;

/** The same on the board, whose keys stay live under a question to the player (`data-ask`). */
export const inFieldOrModal = (e: KeyboardEvent): boolean => inField(e) || document.querySelector('[role="dialog"]:not([data-ask])') !== null;

/** Which way an arrow key goes along a list: on, back, or 0 for any other key. */
export const arrowStep = (key: string): -1 | 0 | 1 => (key === 'ArrowRight' || key === 'ArrowDown' ? 1 : key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 0);
