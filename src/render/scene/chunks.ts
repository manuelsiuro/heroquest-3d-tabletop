// Big boards (generated delve floors) are built and drawn by chunk (see boardChunks.ts), with
// their props streamed (stream.ts) and batched (batch.ts), the shadow box following the view.
// Small boards (every written quest) are built and drawn whole, as they always were.

/** Boards wider or deeper than this are big (the longest written quest, the rope works, is 38). */
const BIG_ABOVE = 40;

export const isBig = (b: { w: number; h: number }) => Math.max(b.w, b.h) > BIG_ABOVE;
