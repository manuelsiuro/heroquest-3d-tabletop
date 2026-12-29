// Whether what came through the network is what it should be. A check gives the value back with only the
// fields it knows, or WRONG: whatever else was sent never reaches the rules.

export const WRONG = Symbol('wrong');
export type Check<T> = (v: unknown) => T | typeof WRONG;
type Of<C> = C extends Check<infer T> ? T : never;

export const text =
  (most = 80): Check<string> =>
  (v) =>
    typeof v === 'string' && v.length <= most ? v : WRONG;

export const whole =
  (least = 0, most = Number.MAX_SAFE_INTEGER): Check<number> =>
  (v) =>
    typeof v === 'number' && Number.isInteger(v) && v >= least && v <= most ? v : WRONG;

export const yes: Check<boolean> = (v) => (typeof v === 'boolean' ? v : WRONG);

export const oneOf =
  <T extends string>(list: readonly T[]): Check<T> =>
  (v) =>
    list.includes(v as T) ? (v as T) : WRONG;

/** A name in a table of the game's own. */
export const keyOf =
  <K extends string>(table: Record<K, unknown>): Check<K> =>
  (v) =>
    typeof v === 'string' && Object.hasOwn(table, v) ? (v as K) : WRONG;

export const orNull =
  <T>(check: Check<T>): Check<T | null> =>
  (v) =>
    v === null ? null : check(v);

export const list =
  <T>(check: Check<T>, most: number): Check<T[]> =>
  (v) => {
    if (!Array.isArray(v) || v.length > most) return WRONG;
    const out = v.map(check);
    return out.includes(WRONG) ? WRONG : (out as T[]);
  };

export const either =
  <A, B>(a: Check<A>, b: Check<B>): Check<A | B> =>
  (v) => {
    const x = a(v);
    return x === WRONG ? b(v) : x;
  };

const OPTIONAL = Symbol('optional');
type Maybe<T> = Check<T> & { [OPTIONAL]: true };
/** A field that may be left out. */
export const maybe = <T>(check: Check<T>): Maybe<T> => Object.assign((v: unknown) => check(v), { [OPTIONAL]: true as const });

type Fields = Record<string, Check<unknown>>;
type Shape<F extends Fields> = { [K in keyof F as F[K] extends Maybe<unknown> ? never : K]: Of<F[K]> } & { [K in keyof F as F[K] extends Maybe<unknown> ? K : never]?: Of<F[K]> };

export const shape =
  <F extends Fields>(fields: F): Check<Shape<F>> =>
  (v) => {
    if (v === null || typeof v !== 'object' || Array.isArray(v)) return WRONG;
    const out: Record<string, unknown> = {};
    for (const [k, check] of Object.entries(fields)) {
      const x = Object.hasOwn(v, k) ? (v as Record<string, unknown>)[k] : undefined;
      if (x === undefined) {
        if (OPTIONAL in check) continue;
        return WRONG;
      }
      const seen = check(x);
      if (seen === WRONG) return WRONG;
      out[k] = seen;
    }
    return out as Shape<F>;
  };

/** One of several shapes, told apart by the field `tag`: every kind there is must be described. */
export const oneShape =
  <T, Tag extends keyof T & string>(tag: Tag, shapes: Record<T[Tag] & string, Fields>): Check<T> =>
  (v) => {
    const kind = v !== null && typeof v === 'object' ? (v as Record<string, unknown>)[tag] : undefined;
    if (typeof kind !== 'string' || !Object.hasOwn(shapes, kind)) return WRONG;
    const out = shape(shapes[kind as T[Tag] & string])(v);
    return out === WRONG ? WRONG : ({ [tag]: kind, ...(out as object) } as T);
  };
