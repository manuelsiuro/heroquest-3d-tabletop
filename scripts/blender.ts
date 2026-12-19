// What the Blender scripts share: the repo root, and Blender itself ($BLENDER, default: the macOS app).
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export const root = join(import.meta.dirname, '..');

/** Blender's path; exits with a hint when it is not there. */
export function findBlender(): string {
  const blender = process.env.BLENDER ?? '/Applications/Blender.app/Contents/MacOS/Blender';
  if (!existsSync(blender)) {
    console.error(`Blender not found at ${blender}. Set BLENDER to its path.`);
    process.exit(1);
  }
  return blender;
}
