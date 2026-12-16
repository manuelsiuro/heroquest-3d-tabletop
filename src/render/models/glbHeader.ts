// Reads the JSON part of a .glb file (no Three.js): used by the tests and the scripts.

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface Glb {
  json: any;
  bin: Uint8Array | null;
}

export function readGlb(data: Uint8Array): Glb {
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a .glb file');
  let off = 12;
  let json: unknown = null;
  let bin: Uint8Array | null = null;
  while (off < data.byteLength) {
    const len = dv.getUint32(off, true);
    const type = dv.getUint32(off + 4, true);
    const chunk = data.subarray(off + 8, off + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(chunk));
    else if (type === 0x004e4942) bin = chunk;
    off += 8 + len;
  }
  if (!json) throw new Error('.glb has no JSON chunk');
  return { json, bin };
}
