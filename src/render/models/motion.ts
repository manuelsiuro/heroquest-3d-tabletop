// One reduced-motion switch for every model module: set pieces, props, decor, terrain and flames
// calm what moves a lot (shakes, spins, sways, particle storms); states and key moments still read.

let reduced = false;

export function setModelsReducedMotion(v: boolean) {
  reduced = v;
}

export function modelsReducedMotion(): boolean {
  return reduced;
}

/** When a swing's weapon passes at its fastest, as a share of the attack clip (measured on the models): the blow lands here. */
export const STRIKE_AT = 0.6;

/** The swing's drive: a short draw back, a fast drive to full reach as the blow lands, a slow return. */
export function lungeAt(k: number): number {
  if (k <= 0 || k >= 1) return 0;
  const smooth = (x: number, a: number, b: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  if (k < STRIKE_AT) return -0.3 * smooth(k, 0, 0.36) + 1.3 * smooth(k, 0.36, STRIKE_AT);
  return 1 - smooth(k, STRIKE_AT + 0.08, 1);
}
