// Words as a search reads them: no accents, no capitals, ligatures apart, any space for one.

export const plainWords = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/[’']/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

/** Whether every word of `query` is in `text`, whole or not, in any order. */
export function inQuery(text: string, query: string): boolean {
  const plain = plainWords(text);
  return plainWords(query)
    .split(' ')
    .every((w) => plain.includes(w));
}
