/** A size drawn for the 16px root, in rem: on large windows the root grows (index.css) and the drawing with it. */
export const rem = (px: number) => `${px / 16}rem`;

/** How much the interface is enlarged now (1 up to about 1536×864). */
export const uiScale = () => parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;
