// Big boards (generated delve floors) are built and drawn by chunk (see boardChunks.ts), with
// their props streamed (stream.ts) and batched (batch.ts), the shadow box following the view.
// Small boards (every written quest) are built and drawn whole, as they always were.

/** Boards wider or deeper than this are big (the biggest written quest is 28 wide). */
const BIG_ABOVE = 32;

export const isBig = (b: { w: number; h: number }) => Math.max(b.w, b.h) > BIG_ABOVE;
