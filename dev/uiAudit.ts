// Finds layout faults on the screen as shown: text cut off or clamped, elements past the
// edge of the viewport, content spilling out of a forged frame, and controls that take no taps
// ("no-taps": a script's click() works on those, a finger's does not). Dev only: load it in
// the running game with `await import('/dev/uiAudit.ts')`, then call `__uiAudit()`.
// Ellipsis cut-offs are reported too ("ellipsis"): some are on purpose, read them.

export type Finding = { kind: string; text: string; where: string };

const FRAMES = '.f-panel,.f-plate,.f-sheet,.f-btn,.f-socket,.f-choice,.f-portrait';

function visible(e: Element): boolean {
  const s = getComputedStyle(e);
  if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) < 0.05) return false;
  const r = e.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

function hasOwnText(e: Element): boolean {
  return [...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim().length > 0);
}

function label(e: Element): string {
  const c = typeof e.className === 'string' ? e.className : '';
  return `${e.tagName.toLowerCase()}${c ? '.' + c.split(/\s+/).slice(0, 4).join('.') : ''}`;
}

const scrolls = (overflow: string) => overflow === 'auto' || overflow === 'scroll';

/** Whether it lies in a row of the frame that slides sideways. */
function slides(e: Element, frame: Element): boolean {
  for (let p = e.parentElement; p && p !== frame; p = p.parentElement) if (scrolls(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth) return true;
  return false;
}

export function uiAudit(): Finding[] {
  const out: Finding[] = [];
  const W = window.innerWidth;
  const H = window.innerHeight;
  for (const e of document.querySelectorAll('body *')) {
    // screen-reader-only text is clipped on purpose
    if (e.closest('svg, canvas, .sr-only') || !visible(e)) continue;
    // skip what sits inside a hidden ancestor (visibility is inherited, display is not)
    if ((e as HTMLElement).offsetParent === null && getComputedStyle(e).position !== 'fixed') continue;
    const s = getComputedStyle(e);
    const r = e.getBoundingClientRect();
    const text = ((e as HTMLElement).innerText ?? '').trim().replace(/\s+/g, ' ').slice(0, 50);
    const where = label(e);
    const clipsX = s.overflowX !== 'visible';
    const clipsY = s.overflowY === 'hidden' || s.overflowY === 'clip';
    if (e.matches('button:enabled, select:enabled, input:enabled, a[href]') && s.pointerEvents === 'none') {
      out.push({ kind: 'no-taps', text: text || (e.getAttribute('aria-label') ?? ''), where });
    }
    if (r.width <= 1) continue; // (for screen readers only at this size)
    // (a layer over the whole window: the map's names slide out of it)
    const layer = e.clientWidth >= W && e.clientHeight >= H && s.pointerEvents === 'none';
    if (clipsX && !scrolls(s.overflowX) && e.scrollWidth > e.clientWidth + 1 && text && !layer) {
      out.push({ kind: s.textOverflow === 'ellipsis' ? 'ellipsis' : 'clipped-x', text, where });
    }
    const clamp = s.getPropertyValue('-webkit-line-clamp');
    const clamps = Boolean(clamp) && clamp !== 'none';
    // (tight lines: a letter's tail may hang out of a box that holds every line)
    if (clipsY && !layer && e.scrollHeight > e.clientHeight + (clamps ? (parseFloat(s.lineHeight) || 16) / 2 : 2) && text) out.push({ kind: clamps ? 'line-clamp' : 'clipped-y', text, where });
    if (hasOwnText(e)) {
      if (r.right > W + 1 || r.left < -1 || r.bottom > H + 1 || r.top < -1) {
        // text inside a scroll box may be scrolled out of view: only report what is past the screen with no scroll box between
        let p = e.parentElement;
        let scrolled = false;
        while (p && p !== document.body) {
          const ps = getComputedStyle(p);
          if (/(auto|scroll)/.test(ps.overflowX + ps.overflowY)) {
            scrolled = true;
            break;
          }
          p = p.parentElement;
        }
        if (!scrolled) out.push({ kind: 'off-screen', text, where });
      }
      // (a count or a mark pinned to a corner stands over the edge on purpose)
      const frame = s.position === 'absolute' ? null : e.parentElement?.closest(FRAMES);
      if (frame && !slides(e, frame)) {
        const f = frame.getBoundingClientRect();
        if (r.left < f.left - 1 || r.right > f.right + 1) out.push({ kind: 'outside-frame', text, where: `${where} in ${label(frame)}` });
      }
    }
  }
  const seen = new Set<string>();
  return out.filter((f) => {
    const k = f.kind + f.text + f.where;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

Object.assign(window, { __uiAudit: uiAudit });
