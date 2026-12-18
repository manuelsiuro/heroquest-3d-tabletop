// One reduced-motion switch for every model module: set pieces, props, decor, terrain and flames
// calm what moves a lot (shakes, spins, sways, particle storms); states and key moments still read.

let reduced = false;

export function setModelsReducedMotion(v: boolean) {
  reduced = v;
}

export function modelsReducedMotion(): boolean {
  return reduced;
}
