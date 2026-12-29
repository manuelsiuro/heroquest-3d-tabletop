/** A hero's face, as their model shows it (made at /dev/portraits.html). */
export const portraitUrl = (hero: string): string => `${import.meta.env.BASE_URL}portraits/${hero}.webp`;
