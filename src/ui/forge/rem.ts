/** A size drawn for the 16px root, in rem: on large windows the root grows (index.css) and the drawing with it. */
export const rem = (px: number) => `${px / 16}rem`;

/** The frame of a picture's socket: a full one would cover a small picture with its corners. */
export const frameOf = (size: number) => rem(Math.min(12, Math.round(size * 0.26)));

/** How much the interface is enlarged now (1 up to about 1536×864). */
export const uiScale = () => parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;
