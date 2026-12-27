// The space bar held down over the blueprint: the pointer then slides the map.

import { useEffect, useRef, useState, type RefObject } from 'react';

/** The state is for the cursor; the ref, for a press that comes before the next render. */
export function useSpaceHeld(): [boolean, RefObject<boolean>] {
  const [held, setHeld] = useState(false);
  const now = useRef(false);
  useEffect(() => {
    const set = (on: boolean) => {
      now.current = on;
      setHeld(on);
    };
    const down = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || (e.target instanceof Element && e.target.closest('input, textarea, select'))) return;
      // a button with the focus is not pressed
      e.preventDefault();
      set(true);
    };
    const up = (e: KeyboardEvent) => e.code === 'Space' && set(false);
    const lost = () => set(false);
    addEventListener('keydown', down);
    addEventListener('keyup', up);
    addEventListener('blur', lost);
    return () => {
      removeEventListener('keydown', down);
      removeEventListener('keyup', up);
      removeEventListener('blur', lost);
    };
  }, []);
  return [held, now];
}
