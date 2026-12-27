import { useCallback, useRef, useState } from 'react';

/** One short message at a time; a long one stays longer. */
export function useToast() {
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(null), 2400 + 40 * Math.max(0, msg.length - 60));
  }, []);
  return { toast, showToast };
}
